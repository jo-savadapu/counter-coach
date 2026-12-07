/**
 * CounterCoachStoveTimerUI — passive stove-timer panel (8.5 x 17 cm) built under StoveTimerRoot.
 * Vertical centred column: "STOVE"/"TIMER" (explicit line break) / pixel tomato dial (makePixelGlyph)
 * whose interior cells show the remaining-time wedge (orange = remaining, tomato = elapsed, measured
 * clockwise from 12 o'clock) / readout row (big digits + small "s" suffix, bottom-aligned; "DONE" in
 * done mode) / status (one word per line, "PINCH >" kept together).
 * Done mode: lime dial + gentle pulse (the glyph is unmanaged inside a fixed FlexItem cell).
 * Passive: renders what Main pushes through setTimer (called every frame; only changed values are
 * written). Holds no countdown/domain state. Starts hidden (root stays enabled, Content hidden).
 */
import {colorOr, numOr, strOr} from "./UIKitHelpers"
import {
  hex,
  CC_COLORS,
  Z_BACKING,
  Z_CONTENT,
  CC_FONT_PATHS,
  tryRequireAsset,
  makeChild,
  ensureCanvas,
  makeRect,
  makeText,
  makeFlex,
  makeItem,
  makePixelGlyph,
  PixelRun
} from "./UIKitHelpers"
import {RoundedRectangle, RoundedRectBlendMode} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {FlexLayout} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexItem} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexAlign, FlexDirection, FlexJustify} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {VisibilityGroup} from "UIKit.lspkg/Scripts/Utility/VisibilityGroup"

type TimerMode = "running" | "almost" | "done"

const PANEL_W = 8.5
const PANEL_H = 13.2 // matches the step card height (tops at +9, bottoms at -4.2)
const PAD = 0.5
const BORDER = 0.15
const INNER_W = PANEL_W - 2 * PAD // 7.5 cm text boxes
const INNER_H = PANEL_H - 2 * PAD // 12.2 cm column
const TITLE_H = 1.4 // one line of Silkscreen Bold 34
const READOUT_H = 3.3 // Press Start 2P 127: cap ~2.5 cm
const STATUS_H = 1.4 // one line of Silkscreen Bold 32
const PS2P_ADV = 0.022 // Press Start 2P advance, cm per char per size unit (live-measured)
const GRID = 15
const GRID_CX = 7
const GRID_CY = 8
const TWO_PI = Math.PI * 2

// Text sizes are code-authoritative (resize pass 2): font units, not cm.
const TITLE_SIZE = 34 // Silkscreen Bold cap ~0.53 cm; "STOVE TIMER" one line = 11 x 0.66 = 7.2 cm <= 7.5
const DIGITS_SIZE = 127 // Press Start 2P cap ~2.5 cm; "60" = 2 x 2.79 = 5.6 cm
const SUFFIX_SIZE = 61 // Press Start 2P cap ~1.2 cm; "s" = 1.34 cm (digits + suffix ~6.95 cm)
const DONE_SIZE = 85 // "DONE" = 4 x 1.87 = 7.48 cm
const STATUS_SIZE = 32 // Silkscreen Bold cap ~0.5 cm; "EGGS SETTING" / "PINCH > NEXT" one line = 12 x 0.62 = 7.4 cm <= 7.5

const DEF_FADE = 0.3
const DEF_PULSE_SCALE = 1.06
const DEF_PULSE_PERIOD = 1.2
const DEF_CELL = 0.25 // 15 x 0.25 = 3.75 cm dial (column: 1.4 + 3.75 + 3.3 + 1.4 = 9.85 + 3 gaps of ~0.78 = 12.2)

type WedgeCell = {rect: RoundedRectangle; ang: number}

@component
export class CounterCoachStoveTimerUI extends BaseScriptComponent {
  @input
  @widget(new ColorWidget())
  @hint("Remaining-time wedge + running readout (orange)")
  wedgeColor: vec4 = hex("#FF9F1C")

  @input
  @widget(new ColorWidget())
  @hint("Urgency color: outline, readout, status in 'almost' (chili red)")
  almostColor: vec4 = hex("#FF4F5A")

  @input
  @widget(new ColorWidget())
  @hint("Done color: dial, outline, readout, status in 'done' (lime)")
  doneColor: vec4 = hex("#C5E063")

  @input
  @widget(new ColorWidget())
  @hint("Elapsed part of the tomato interior")
  tomatoColor: vec4 = hex("#F2603F")

  @input
  @widget(new ColorWidget())
  @hint("Tomato ring (inner)")
  ringColor: vec4 = hex("#D9432C")

  @input
  @widget(new ColorWidget())
  @hint("Tomato ring (outer, dark)")
  ringDarkColor: vec4 = hex("#8E2418")

  @input
  @widget(new ColorWidget())
  @hint("Tomato stem / leaves")
  stemColor: vec4 = hex("#9CCB4A")

  @input
  @hint("Fade in/out duration, seconds")
  fadeSec: number = DEF_FADE

  @input
  @hint("Done-mode pulse peak scale (1 = no pulse)")
  pulseScale: number = DEF_PULSE_SCALE

  @input
  @hint("Done-mode pulse period, seconds")
  pulsePeriodSec: number = DEF_PULSE_PERIOD

  @input
  @hint("Dial pixel cell size, cm (15x15 grid; 0.3 = 4.5 cm dial)")
  dialCell: number = DEF_CELL

  @input
  @hint("Header label (spaces become line breaks: 'STOVE' / 'TIMER')")
  titleText: string = "STOVE TIMER"

  @input
  @allowUndefined
  @hint("Optional font override for the header (default Silkscreen Bold)")
  fontTitle: Font

  @input
  @allowUndefined
  @hint("Optional font override for the readout digits + suffix (default Press Start 2P)")
  fontReadout: Font

  @input
  @allowUndefined
  @hint("Optional font override for the status line (default Silkscreen Bold)")
  fontStatus: Font

  // ---- pushed state (valid before build) ----
  private remaining = 0
  private total = 1
  private mode: TimerMode = "running"
  private status = ""
  private visible = false

  // ---- built scene ----
  private built = false
  private content: SceneObject | null = null
  private panel: RoundedRectangle | null = null
  private dialRoot: SceneObject | null = null // unmanaged glyph inside the DialCell FlexItem (pulse target)
  private wedgeCells: WedgeCell[] = []
  private wedgeAngles: number[] = []
  private readoutRow: FlexLayout | null = null
  private digitsItem: FlexItem | null = null
  private digitsText: Text | null = null
  private suffixSo: SceneObject | null = null
  private suffixText: Text | null = null
  private statusText: Text | null = null
  private vg: VisibilityGroup | null = null

  // ---- paint caches (only write on change) ----
  private paintedMode = ""
  private paintedDigits = ""
  private paintedDigitsW = -1
  private paintedStatus = ""
  private paintedK = -1
  private paintedDialMode = ""

  // ---- animation ----
  private opacity = 0
  private fading = false
  private pulseT = 0
  private pulsing = false

  /** Serialized-unset @inputs arrive as 0 / (0,0,0,0) / "": restore the authored defaults. */
  private sanitizeInputs(): void {
    this.wedgeColor = colorOr(this.wedgeColor, hex("#FF9F1C"))
    this.almostColor = colorOr(this.almostColor, hex("#FF4F5A"))
    this.doneColor = colorOr(this.doneColor, hex("#C5E063"))
    this.tomatoColor = colorOr(this.tomatoColor, hex("#F2603F"))
    this.ringColor = colorOr(this.ringColor, hex("#D9432C"))
    this.ringDarkColor = colorOr(this.ringDarkColor, hex("#8E2418"))
    this.stemColor = colorOr(this.stemColor, hex("#9CCB4A"))
    this.fadeSec = numOr(this.fadeSec, DEF_FADE)
    this.pulseScale = numOr(this.pulseScale, DEF_PULSE_SCALE)
    this.pulsePeriodSec = numOr(this.pulsePeriodSec, DEF_PULSE_PERIOD)
    this.dialCell = numOr(this.dialCell, DEF_CELL)
    this.titleText = strOr(this.titleText, "STOVE TIMER")
  }

  onAwake(): void {
    this.sanitizeInputs()
    this.ensureBuilt()
    this.createEvent("UpdateEvent").bind(() => this.onUpdate())
  }

  // ================= Public API =================

  public showTimer(): void {
    this.visible = true
    if (!this.built || !this.content) return
    this.content.enabled = true
    this.beginFade()
  }

  public hideTimer(): void {
    this.visible = false
    if (!this.built || !this.content) return
    if (!this.content.enabled) {
      this.opacity = 0
      return
    }
    this.beginFade()
  }

  public setTimer(remainingSec: number, totalSec: number, mode: "running" | "almost" | "done", status: string): void {
    this.remaining = remainingSec > 0 ? remainingSec : 0
    this.total = totalSec > 0 ? totalSec : 1
    this.mode = mode === "almost" || mode === "done" ? mode : "running"
    this.status = status ? status : ""
    if (this.built) this.applyState()
  }

  public isTimerVisible(): boolean {
    return this.visible
  }

  /** Added getter: last pushed mode. */
  public getMode(): string {
    return this.mode
  }

  /** Added getter: readout string for the pushed state ("45s" / "DONE"). */
  public getReadout(): string {
    return this.formatReadout()
  }

  // ================= Build =================

  private ensureBuilt(): void {
    if (this.built) return
    this.built = true
    const root = this.getSceneObject()
    ensureCanvas(root, PANEL_W, PANEL_H)

    const titleFont = this.fontTitle ? this.fontTitle : tryRequireAsset<Font>(CC_FONT_PATHS.silkscreenBold)
    const readoutFont = this.fontReadout ? this.fontReadout : tryRequireAsset<Font>(CC_FONT_PATHS.pressStart)
    const statusFont = this.fontStatus ? this.fontStatus : tryRequireAsset<Font>(CC_FONT_PATHS.silkscreenBold)

    const content = makeChild("Content", root)
    this.content = content

    // Backing surface: translucent fill + bright outline (outline recolours by mode).
    const backing = makeChild("Backing", content, Z_BACKING)
    this.panel = makeRect(backing, PANEL_W, PANEL_H, {
      fill: CC_COLORS.panelFill,
      border: CC_COLORS.white,
      borderSize: BORDER
    })
    this.panel.blendMode = RoundedRectBlendMode.Normal

    // Content layer: centred Column[title, dial cell, readout row, status].
    const cell = DEF_CELL // code-authoritative: a stale serialized dialCell (0.3) would overflow the 13.2 cm panel
    const dialSize = GRID * cell
    const used = TITLE_H + dialSize + READOUT_H + STATUS_H
    const gap = Math.max(0, (INNER_H - used) / 3)

    const colSo = makeChild("Column", content, Z_CONTENT)
    const col = makeFlex(colSo, {
      direction: FlexDirection.Column,
      width: PANEL_W,
      height: PANEL_H,
      justify: FlexJustify.Center,
      align: FlexAlign.Center,
      gap: gap,
      padding: PAD
    })

    const titleSo = makeChild("Title", colSo)
    makeItem(titleSo, {w: INNER_W, h: TITLE_H})
    makeText(titleSo, (this.titleText ? this.titleText : "STOVE TIMER"), {
      size: TITLE_SIZE,
      color: CC_COLORS.white,
      font: titleFont,
      align: HorizontalAlignment.Center,
      valign: VerticalAlignment.Center,
      wrap: false
    })

    // Fixed FlexItem cell; the glyph inside is unmanaged so the done pulse can scale it freely.
    const dialCellSo = makeChild("DialCell", colSo)
    makeItem(dialCellSo, {w: dialSize, h: dialSize})
    const runs: PixelRun[] = []
    const interior = this.wedgeColor
    const dial = makePixelGlyph(
      dialCellSo,
      "TomatoDial",
      this.buildDialRows(),
      cell,
      {
        a: interior,
        b: interior,
        R: this.ringColor,
        D: this.ringDarkColor,
        g: this.stemColor,
        w: CC_COLORS.white
      },
      runs
    )
    this.dialRoot = dial
    for (let i = 0; i < runs.length; i++) {
      const run = runs[i]
      run.rect.blendMode = RoundedRectBlendMode.Normal
      if (run.char === "a" || run.char === "b") {
        // Interior cells alternate a/b, so every run is exactly one cell.
        const dx = run.col - GRID_CX
        const dy = run.row - GRID_CY
        let ang = Math.atan2(dx, -dy) // 0 at 12 o'clock, increasing clockwise
        if (ang < 0) ang += TWO_PI
        this.wedgeCells.push({rect: run.rect, ang: ang})
      }
    }
    this.wedgeCells.sort((p, q) => p.ang - q.ang)
    for (let i = 0; i < this.wedgeCells.length; i++) this.wedgeAngles.push(this.wedgeCells[i].ang)

    // Readout row: centred Row[digits, "s" suffix]. Both items share the row height and both
    // Texts are bottom-aligned, so the two Press Start baselines line up.
    const readoutSo = makeChild("Readout", colSo)
    makeItem(readoutSo, {w: INNER_W, h: READOUT_H})
    const row = makeFlex(readoutSo, {
      direction: FlexDirection.Row,
      width: INNER_W,
      height: READOUT_H,
      justify: FlexJustify.Center,
      align: FlexAlign.End
    })
    this.readoutRow = row

    const digitsSo = makeChild("Digits", readoutSo)
    this.paintedDigitsW = this.digitsWidth(2)
    this.digitsItem = makeItem(digitsSo, {w: this.paintedDigitsW, h: READOUT_H})
    this.digitsText = makeText(digitsSo, "", {
      size: DIGITS_SIZE,
      color: this.wedgeColor,
      font: readoutFont,
      align: HorizontalAlignment.Center,
      valign: VerticalAlignment.Bottom,
      wrap: false
    })

    const suffixSo = makeChild("Suffix", readoutSo)
    this.suffixSo = suffixSo
    makeItem(suffixSo, {w: SUFFIX_SIZE * PS2P_ADV + 0.05, h: READOUT_H})
    this.suffixText = makeText(suffixSo, "s", {
      size: SUFFIX_SIZE,
      color: this.wedgeColor,
      font: readoutFont,
      align: HorizontalAlignment.Left,
      valign: VerticalAlignment.Bottom,
      wrap: false
    })
    row.refreshChildren()

    const statusSo = makeChild("Status", colSo)
    makeItem(statusSo, {w: INNER_W, h: STATUS_H})
    this.statusText = makeText(statusSo, "", {
      size: STATUS_SIZE,
      color: CC_COLORS.dimWhite,
      font: statusFont,
      align: HorizontalAlignment.Center,
      valign: VerticalAlignment.Center,
      wrap: false
    })

    col.refreshChildren()

    this.applyState()

    try {
      this.vg = new VisibilityGroup(content)
      this.vg.refresh()
    } catch (e) {
      this.vg = null
      print("[CounterCoachStoveTimerUI] VisibilityGroup unavailable, using instant show/hide")
    }

    // Starts hidden unless showTimer() was called before build.
    this.opacity = this.visible ? 1 : 0
    this.setGroupOpacity(this.opacity)
    content.enabled = this.visible
    print("[CounterCoachStoveTimerUI] built")
  }

  /** 15x15 tomato: stem rows 0-1, ring + dark rim, interior cells alternating a/b, white ticks + center. */
  private buildDialRows(): string[] {
    const rows: string[] = []
    for (let r = 0; r < GRID; r++) {
      let line = ""
      for (let c = 0; c < GRID; c++) {
        let ch = "."
        if ((r === 0 && (c === 5 || c === 9)) || (r === 1 && c >= 6 && c <= 8)) {
          ch = "g"
        } else {
          const dx = c - GRID_CX
          const dy = r - GRID_CY
          const d = Math.sqrt(dx * dx + dy * dy)
          if (d <= 5.4) {
            const tick =
              (dx === 0 && (dy === -5 || dy === 5 || dy === 0)) || (dy === 0 && (dx === -5 || dx === 5))
            ch = tick ? "w" : (r + c) % 2 === 0 ? "a" : "b"
          } else if (d <= 6.1) {
            ch = "R"
          } else if (d <= 6.6) {
            ch = "D"
          }
        }
        line += ch
      }
      rows.push(line)
    }
    return rows
  }

  // ================= Paint (change-gated) =================

  /** One word per line; a symbol-only token (e.g. ">") stays on the previous word's line. */
  private breakWords(str: string): string {
    const parts = str.split(" ")
    const lines: string[] = []
    for (let i = 0; i < parts.length; i++) {
      const w = parts[i]
      if (w.length === 0) continue
      const symbolOnly = !/[A-Za-z0-9]/.test(w)
      if (symbolOnly && lines.length > 0) lines[lines.length - 1] += " " + w
      else lines.push(w)
    }
    return lines.join("\n")
  }

  /** Digits box width (cm) for n Press Start chars at DIGITS_SIZE, plus a hair of slack. */
  private digitsWidth(n: number): number {
    return Math.max(1, n) * DIGITS_SIZE * PS2P_ADV + 0.05
  }

  private formatReadout(): string {
    if (this.mode === "done") return "DONE"
    return Math.ceil(this.remaining) + "s"
  }

  private modeColor(): vec4 {
    if (this.mode === "almost") return this.almostColor
    if (this.mode === "done") return this.doneColor
    return this.wedgeColor
  }

  private applyState(): void {
    if (!this.built) return
    const done = this.mode === "done"

    if (this.paintedMode !== this.mode) {
      this.paintedMode = this.mode
      const c = this.modeColor()
      if (this.panel) {
        this.panel.borderColor = this.mode === "running" ? CC_COLORS.white : c
      }
      if (this.digitsText) {
        this.digitsText.textFill.color = c
        // "DONE" (4 chars) uses a smaller size to fit the 7.5 cm box; the suffix hides.
        this.digitsText.size = done ? DONE_SIZE : DIGITS_SIZE
      }
      if (this.suffixText) this.suffixText.textFill.color = c
      if (this.suffixSo && this.suffixSo.enabled === done) {
        // Disabled children are skipped by FlexLayout discovery -> "DONE" centres alone.
        this.suffixSo.enabled = !done
        if (this.readoutRow) this.readoutRow.refreshChildren()
      }
      if (this.statusText) {
        this.statusText.textFill.color = this.mode === "running" ? CC_COLORS.dimWhite : c
      }
      this.pulsing = done
      if (!this.pulsing) {
        this.pulseT = 0
        this.setDialScale(1)
      }
    }

    const digits = done ? "DONE" : "" + Math.ceil(this.remaining)
    if (digits !== this.paintedDigits && this.digitsText) {
      this.paintedDigits = digits
      this.digitsText.text = digits
      // Digits box tracks the char count (changes only at the 100/10 s boundaries and on done).
      const w = done ? INNER_W : this.digitsWidth(digits.length)
      if (w !== this.paintedDigitsW && this.digitsItem) {
        this.paintedDigitsW = w
        this.digitsItem.overrideWidth = w
      }
    }

    if (this.status !== this.paintedStatus && this.statusText) {
      this.paintedStatus = this.status
      this.statusText.text = this.status
    }

    this.paintWedge()
  }

  /** Number of interior cells (sorted by angle) inside the remaining wedge. */
  private remainingCellCount(): number {
    const n = this.wedgeAngles.length
    const f = this.total > 0 ? this.remaining / this.total : 0
    if (f >= 1) return n
    if (f <= 0) return 0
    const threshold = f * TWO_PI
    let lo = 0
    let hi = n
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (this.wedgeAngles[mid] < threshold) lo = mid + 1
      else hi = mid
    }
    return lo
  }

  private paintWedge(): void {
    const n = this.wedgeCells.length
    if (n === 0) return
    const dialMode = this.mode === "done" ? "done" : "wedge"
    if (dialMode === "done") {
      if (this.paintedDialMode === "done") return
      for (let i = 0; i < n; i++) this.wedgeCells[i].rect.backgroundColor = this.doneColor
      this.paintedDialMode = "done"
      this.paintedK = -1
      return
    }
    const k = this.remainingCellCount()
    if (this.paintedDialMode !== "wedge" || this.paintedK < 0) {
      for (let i = 0; i < n; i++) {
        this.wedgeCells[i].rect.backgroundColor = i < k ? this.wedgeColor : this.tomatoColor
      }
    } else if (k !== this.paintedK) {
      const from = Math.min(k, this.paintedK)
      const to = Math.max(k, this.paintedK)
      for (let i = from; i < to; i++) {
        this.wedgeCells[i].rect.backgroundColor = i < k ? this.wedgeColor : this.tomatoColor
      }
    } else {
      return
    }
    this.paintedDialMode = "wedge"
    this.paintedK = k
  }

  /** Clears paint caches so the next applyState rewrites every color/text. */
  private repaintAll(): void {
    this.paintedMode = ""
    this.paintedDigits = ""
    this.paintedStatus = ""
    this.paintedK = -1
    this.paintedDialMode = ""
    this.applyState()
  }

  // ================= Animation =================

  private beginFade(): void {
    if (!this.vg) {
      // Instant fallback.
      this.opacity = this.visible ? 1 : 0
      if (this.content) this.content.enabled = this.visible
      this.fading = false
      return
    }
    // Rebaseline tints written since the last discovery so the fade replays current colors.
    this.vg.refresh()
    this.setGroupOpacity(this.opacity)
    this.fading = true
  }

  private onUpdate(): void {
    if (!this.built) return
    const dt = getDeltaTime()

    if (this.fading) {
      const dur = this.fadeSec > 0 ? this.fadeSec : DEF_FADE
      const step = dt / dur
      if (this.visible) {
        this.opacity = Math.min(1, this.opacity + step)
      } else {
        this.opacity = Math.max(0, this.opacity - step)
      }
      this.setGroupOpacity(this.opacity)
      if (this.visible && this.opacity >= 1) {
        this.fading = false
        // Group writes during the fade replay stale RGB; repaint at full opacity, then rebaseline.
        this.repaintAll()
        if (this.vg) this.vg.refresh()
      } else if (!this.visible && this.opacity <= 0) {
        this.fading = false
        if (this.content) this.content.enabled = false
      }
    }

    if (this.pulsing && this.content && this.content.enabled) {
      const period = this.pulsePeriodSec > 0 ? this.pulsePeriodSec : DEF_PULSE_PERIOD
      const peak = this.pulseScale > 0 ? this.pulseScale : DEF_PULSE_SCALE
      this.pulseT = (this.pulseT + dt) % period
      const s = 1 + (peak - 1) * 0.5 * (1 - Math.cos((TWO_PI * this.pulseT) / period))
      this.setDialScale(s)
    }
  }

  private setGroupOpacity(v: number): void {
    if (this.vg) this.vg.setOpacity(v)
  }

  private setDialScale(s: number): void {
    if (!this.dialRoot) return
    this.dialRoot.getTransform().setLocalScale(new vec3(s, s, 1))
  }
}
