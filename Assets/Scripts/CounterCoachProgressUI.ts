// CounterCoachProgressUI.ts — recipe progress panel (passive view).
// Stacked 8.5 x 12 cm card (design pass 2): red pixel heart, recipe title on two lines,
// one row of tall step blocks (done = lime, current = orange, todo = dim outline),
// then "STEP" / "n/t" (two explicit lines, orange) and "d DONE" (one line, dim).
// Renders only what is pushed via setProgress / setAllDone; holds no domain state.

import {FlexAlign, FlexDirection, FlexJustify} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {colorOr, numOr, strOr} from "./UIKitHelpers"
import {FlexLayout} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {RoundedRectangle} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {VisibilityGroup} from "UIKit.lspkg/Scripts/Utility/VisibilityGroup"
import {
  CC_COLORS,
  CC_FONT_PATHS,
  Z_BACKING,
  Z_CONTENT,
  ensureCanvas,
  makeChild,
  makeFlex,
  makeItem,
  makePixelGlyph,
  makeRect,
  makeText,
  tryRequireAsset
} from "./UIKitHelpers"

const PANEL_W = 8.5
const PANEL_H = 13.2 // matches the step card height (all three tops at +9, bottoms at -4.2)
const OUTLINE_W = 0.15
const DEFAULT_PADDING = 0.55
const DEFAULT_BLOCK_H = 1.2
const DEFAULT_BLOCK_GAP = 0.2
// Silkscreen Bold 40: cap 0.0155*40 = 0.62 cm, advance 0.0193*40 = 0.77 cm/char ->
// "SCRAMBLED" (9 chars) = ~6.95 cm < 7.4 cm box. 40 is the max that fits.
const TITLE_SIZE = 40
// Press Start 2P 46: cap 0.0197*46 = ~0.9 cm, advance 0.022*46 = ~1.0 cm/char ->
// "STEP" / "2/5" (4 chars max per line) = ~4.0 cm; "1 DONE" (6 chars) = ~6.1 cm < 7.4 cm.
const NUMBER_SIZE = 38 // Press Start 2P, cap ~0.75 cm; "STEP 2/5" on one line = 4 + 3 chars x 0.84 cm + 0.8 gap = 6.7 cm < 7.4
const TODO_FILL = new vec4(0.98, 0.98, 0.98, 0.02) // effectively invisible; non-zero so the state reads as "faint white"
const TODO_OUTLINE = new vec4(0.98, 0.98, 0.98, 1) // #FAFAFA full opacity
const TODO_BORDER = 0.2 // todo blocks: thick full-opacity outline (reads on bright backgrounds)
const DEFAULT_POP_SCALE = 1.15
const POP_SEC = 0.25
const FADE_SEC = 0.3
const MAX_STEPS = 8
const DEFAULT_STEPS = 5
const EM_CM_PER_SIZE = 0.025
const LINE_EM = 1.25
const TITLE_BOX_H = 2.5 // two title lines at size 40 (2 x 40 x 0.025 x 1.25)

type BlockState = "done" | "current" | "todo"
type Block = {slot: SceneObject; vis: SceneObject; rect: RoundedRectangle; outline: SceneObject; popT: number}

const HEART_ROWS = [".RR.RR.", "RRRRRRR", "RRRRRRR", ".RRRRR.", "..RRR..", "...R..."]
const HEART_CELL = 0.13 // 7 x 6 cells -> 0.91 x 0.78 cm

@component
export class CounterCoachProgressUI extends BaseScriptComponent {
  @input
  @hint("Recipe title (wraps to two lines under the heart)")
  title: string = "SCRAMBLED EGGS"

  @input
  @hint("Show the panel when the lens starts")
  startVisible: boolean = true

  @input
  @widget(new ColorWidget())
  @hint("Fill of completed step blocks")
  doneColor: vec4 = new vec4(0.773, 0.878, 0.388, 1)

  @input
  @widget(new ColorWidget())
  @hint("Fill of the current step block and the STEP label")
  currentColor: vec4 = new vec4(1.0, 0.624, 0.11, 1)

  @input
  @widget(new ColorWidget())
  @hint("Border of not-yet-reached step blocks")
  outlineColor: vec4 = new vec4(1, 1, 1, 1)

  @input
  @widget(new ColorWidget())
  @hint("Secondary text color (the DONE counter)")
  dimTextColor: vec4 = new vec4(1, 1, 1, 0.85)

  @input
  @widget(new ColorWidget())
  @hint("Heart glyph color")
  heartColor: vec4 = new vec4(1.0, 0.31, 0.353, 1)

  @input
  @hint("Peak scale of the pop when a block becomes done")
  popScale: number = DEFAULT_POP_SCALE

  @input
  @hint("Block height in cm")
  blockHeight: number = DEFAULT_BLOCK_H

  @input
  @hint("Gap between blocks in cm")
  blockGap: number = DEFAULT_BLOCK_GAP

  @input
  @hint("Inner padding in cm")
  padding: number = DEFAULT_PADDING

  @input
  @allowUndefined
  @hint("Override for the title font (default Silkscreen Bold)")
  fontTitle: Font

  @input
  @allowUndefined
  @hint("Override for the number font (default Press Start 2P)")
  fontNumber: Font

  // ---- code-authoritative text sizes (font size units, not cm) ----
  private titleTextSize: number = TITLE_SIZE
  private numberTextSize: number = NUMBER_SIZE

  // ---- logical state (works before build) ----
  private currentStep = 1
  private totalSteps = DEFAULT_STEPS
  private doneCount = 0
  private allDone = false
  private visible = true
  private visibleInit = false

  // ---- built scene ----
  private built = false
  private content: SceneObject = null
  private blockRow: SceneObject = null
  private blockRowFlex: FlexLayout = null
  private blocks: Block[] = []
  private prevStates: BlockState[] = null
  private leftLabel: Text = null // line 2: "n/t" (or "t/t" when all done)
  private stepWord: Text = null // line 1: "STEP" (blank when all done)
  private rightLabel: Text = null
  private titleText: Text = null
  private vg: VisibilityGroup = null
  private opacity = 1
  private innerW = PANEL_W - 2 * DEFAULT_PADDING

  /** Title split at word boundaries, one word per line ("SCRAMBLED" / "EGGS"). */
  private titleLines(): string {
    return (this.title || "").trim().split(/\s+/).join("\n")
  }

  /** Serialized-unset @inputs arrive as 0 / (0,0,0,0) / "": restore the authored defaults. */
  private sanitizeInputs(): void {
    this.title = strOr(this.title, "SCRAMBLED EGGS")
    this.doneColor = colorOr(this.doneColor, new vec4(0.773, 0.878, 0.388, 1))
    this.currentColor = colorOr(this.currentColor, new vec4(1.0, 0.624, 0.11, 1))
    this.outlineColor = colorOr(this.outlineColor, new vec4(1, 1, 1, 1))
    this.dimTextColor = colorOr(this.dimTextColor, new vec4(1, 1, 1, 0.85))
    this.heartColor = colorOr(this.heartColor, new vec4(1.0, 0.31, 0.353, 1))
    this.popScale = numOr(this.popScale, DEFAULT_POP_SCALE)
    this.blockHeight = numOr(this.blockHeight, DEFAULT_BLOCK_H)
    this.blockGap = numOr(this.blockGap, DEFAULT_BLOCK_GAP)
    this.padding = numOr(this.padding, DEFAULT_PADDING)
  }

  onAwake(): void {
    this.sanitizeInputs()
    this.ensureBuilt()
    this.createEvent("UpdateEvent").bind(() => this.onUpdate())
  }

  // ================= public API =================

  public setProgress(currentStep: number, totalSteps: number, doneCount: number): void {
    this.totalSteps = this.clampSteps(totalSteps)
    this.currentStep = Math.max(0, Math.min(this.totalSteps, Math.round(currentStep || 0)))
    this.doneCount = Math.max(0, Math.min(this.totalSteps, Math.round(doneCount || 0)))
    this.allDone = false
    if (this.built) this.applyState()
  }

  public setAllDone(totalSteps: number): void {
    this.totalSteps = this.clampSteps(totalSteps)
    this.currentStep = this.totalSteps
    this.doneCount = this.totalSteps
    this.allDone = true
    if (this.built) this.applyState()
  }

  public getBlockStates(): string[] {
    return this.computeStates()
  }

  public showProgress(): void {
    this.visibleInit = true
    this.visible = true
    if (this.built && this.content) this.content.enabled = true
  }

  public hideProgress(): void {
    this.visibleInit = true
    this.visible = false
  }

  public isProgressVisible(): boolean {
    return this.visibleInit ? this.visible : this.startVisible !== false
  }

  // ================= build =================

  private ensureBuilt(): void {
    if (this.built) return
    this.built = true

    const pad = this.padding > 0 ? this.padding : DEFAULT_PADDING
    this.innerW = PANEL_W - 2 * pad
    const titleSize = this.titleTextSize > 0 ? this.titleTextSize : TITLE_SIZE
    const numSize = this.numberTextSize > 0 ? this.numberTextSize : NUMBER_SIZE
    const blockH = this.blockHeight > 0 ? this.blockHeight : DEFAULT_BLOCK_H

    const titleFont = this.fontTitle ? this.fontTitle : tryRequireAsset<Font>(CC_FONT_PATHS.silkscreenBold)
    const numFont = this.fontNumber ? this.fontNumber : tryRequireAsset<Font>(CC_FONT_PATHS.pressStart)

    const root = this.getSceneObject()
    ensureCanvas(root, PANEL_W, PANEL_H)

    this.content = makeChild("Content", root)

    // Backing surface (translucent panel fill + bright outline)
    const backing = makeChild("Backing", this.content, Z_BACKING)
    makeRect(backing, PANEL_W, PANEL_H, {fill: CC_COLORS.panelFill, border: CC_COLORS.white, borderSize: OUTLINE_W})

    // Content layer: stacked column (heart / title / blocks / step / done)
    const body = makeChild("Body", this.content, Z_CONTENT)
    const col = makeFlex(body, {
      direction: FlexDirection.Column,
      width: PANEL_W,
      height: PANEL_H,
      justify: FlexJustify.SpaceBetween,
      align: FlexAlign.Start,
      padding: pad
    })

    // Row 1: red pixel heart (left-aligned)
    const hw = HEART_ROWS[0].length * HEART_CELL
    const hh = HEART_ROWS.length * HEART_CELL
    const heart = makePixelGlyph(body, "Heart", HEART_ROWS, HEART_CELL, {R: this.heartColor})
    makeItem(heart, {w: hw, h: hh})

    // Row 2: title wrapped inside a fixed-width box (two lines)
    const titleH = Math.max(TITLE_BOX_H, 2 * titleSize * EM_CM_PER_SIZE * LINE_EM)
    const titleSo = makeChild("Title", body)
    makeItem(titleSo, {w: this.innerW, h: titleH})
    this.titleText = makeText(titleSo, this.titleLines(), {
      size: titleSize,
      color: CC_COLORS.white,
      font: titleFont,
      align: HorizontalAlignment.Left,
      valign: VerticalAlignment.Center,
      wrap: false // explicit word-per-line breaks: never split a word
    })

    // Row 3: step blocks (one row)
    this.blockRow = makeChild("BlockRow", body)
    makeItem(this.blockRow, {w: this.innerW, h: blockH})
    this.blockRowFlex = makeFlex(this.blockRow, {
      direction: FlexDirection.Row,
      width: this.innerW,
      height: blockH,
      justify: FlexJustify.Start,
      align: FlexAlign.Center,
      gap: this.gap()
    })
    this.rebuildBlocks(this.totalSteps)

    // Row 4a/4b: "STEP" and "n/t" as two separate Texts, each in its own FlexItem
    // (one Text with a newline overlapped: Press Start 2P's line advance is shorter than its glyph box).
    const capCm = numSize * 0.0197 // live-measured Press Start 2P cap height per size unit
    const numLineH = Math.max(1.2, capCm * 1.35)
    // One visual line "STEP 2/5": StepWord and StepLabel side by side in a row (tests read StepLabel = "n/t").
    const advCm = numSize * 0.022 // live-measured Press Start 2P advance per char
    const rowGap = advCm
    const wordW = 4 * advCm + 0.1
    const stepRow = makeChild("StepRow", body)
    makeItem(stepRow, {w: this.innerW, h: numLineH})
    const stepRowFlex = makeFlex(stepRow, {
      direction: FlexDirection.Row,
      width: this.innerW,
      height: numLineH,
      justify: FlexJustify.Start,
      align: FlexAlign.Center,
      gap: rowGap
    })
    const wordSo = makeChild("StepWord", stepRow)
    makeItem(wordSo, {w: wordW, h: numLineH})
    this.stepWord = makeText(wordSo, "STEP", {
      size: numSize,
      color: this.currentColor,
      font: numFont,
      align: HorizontalAlignment.Left,
      valign: VerticalAlignment.Center,
      wrap: false
    })
    const leftSo = makeChild("StepLabel", stepRow)
    makeItem(leftSo, {w: this.innerW - wordW - rowGap, h: numLineH})
    this.leftLabel = makeText(leftSo, "", {
      size: numSize,
      color: this.currentColor,
      font: numFont,
      align: HorizontalAlignment.Left,
      valign: VerticalAlignment.Center,
      wrap: false
    })
    stepRowFlex.refreshChildren()
    // Row 5: "d DONE" (dim white, one line)
    const doneH = numLineH
    const rightSo = makeChild("DoneLabel", body)
    makeItem(rightSo, {w: this.innerW, h: doneH})
    this.rightLabel = makeText(rightSo, "", {
      size: numSize,
      color: this.dimTextColor,
      font: numFont,
      align: HorizontalAlignment.Left,
      valign: VerticalAlignment.Center,
      wrap: false
    })

    col.refreshChildren()

    // Visibility / fade
    const vis = this.isProgressVisible()
    this.visible = vis
    this.visibleInit = true
    this.opacity = vis ? 1 : 0
    try {
      this.vg = new VisibilityGroup(this.content)
      this.vg.refresh()
    } catch (e) {
      this.vg = null
    }

    this.applyState()
    this.applyOpacity()
    this.content.enabled = vis
    print("[CounterCoachProgressUI] built")
  }

  private gap(): number {
    return this.blockGap >= 0 ? this.blockGap : DEFAULT_BLOCK_GAP
  }

  private rebuildBlocks(n: number): void {
    for (const b of this.blocks) {
      if (b.slot && !isNull(b.slot)) b.slot.destroy()
    }
    this.blocks = []
    this.prevStates = null
    const blockH = this.blockHeight > 0 ? this.blockHeight : DEFAULT_BLOCK_H
    const g = this.gap()
    const w = Math.max(0.1, (this.innerW - (n - 1) * g) / n)
    for (let i = 0; i < n; i++) {
      const slot = makeChild("Block" + i, this.blockRow)
      makeItem(slot, {w: w, h: blockH})
      const vis = makeChild("Block" + i + "_vis", slot)
      // State rect on BlockN_vis (LEAF cc2 reads it: done/current = solid fill, border off;
      // todo = border on, outline colour, near-zero fill).
      const rect = makeRect(vis, w, blockH, {fill: TODO_FILL, border: TODO_OUTLINE, borderSize: TODO_BORDER})
      // Todo outline: 4 opaque bars. A RoundedRectangle with a transparent fill drops its border
      // (fill alpha also scales the border via the material / VisibilityGroup baseline), so the
      // outline is drawn as solid geometry instead.
      const outline = makeChild("Outline", vis, 0.05)
      this.makeOutlineBars(outline, w, blockH, TODO_BORDER, TODO_OUTLINE)
      this.blocks.push({slot: slot, vis: vis, rect: rect, outline: outline, popT: -1})
    }
    this.blockRowFlex.refreshChildren()
    if (this.vg) {
      this.vg.refresh()
      this.applyOpacity()
    }
  }

  /** Four opaque bars forming a w x h outline of thickness t, centred on `parent`. */
  private makeOutlineBars(parent: SceneObject, w: number, h: number, t: number, color: vec4): void {
    const bars: [string, number, number, number, number][] = [
      ["Top", 0, h / 2 - t / 2, w, t],
      ["Bottom", 0, -h / 2 + t / 2, w, t],
      ["Left", -w / 2 + t / 2, 0, t, h - 2 * t],
      ["Right", w / 2 - t / 2, 0, t, h - 2 * t]
    ]
    for (const [name, x, y, bw, bh] of bars) {
      const so = makeChild(name, parent)
      so.getTransform().setLocalPosition(new vec3(x, y, 0))
      makeRect(so, bw, bh, {fill: color})
    }
  }

  // ================= render =================

  private clampSteps(t: number): number {
    const n = Math.round(t || 0)
    if (n <= 0) return this.totalSteps > 0 ? this.totalSteps : DEFAULT_STEPS
    return Math.min(MAX_STEPS, n)
  }

  private computeStates(): BlockState[] {
    const out: BlockState[] = []
    for (let i = 0; i < this.totalSteps; i++) {
      if (this.allDone || i < this.doneCount) out.push("done")
      else if (i === this.currentStep - 1) out.push("current")
      else out.push("todo")
    }
    return out
  }

  private applyState(): void {
    if (!this.built) return
    if (this.blocks.length !== this.totalSteps) this.rebuildBlocks(this.totalSteps)

    if (this.titleText) this.titleText.text = this.titleLines()

    const states = this.computeStates()
    for (let i = 0; i < this.blocks.length; i++) {
      const b = this.blocks[i]
      const s = states[i]
      if (s === "done") {
        b.rect.backgroundColor = this.doneColor
        b.rect.border = false
        b.outline.enabled = false
      } else if (s === "current") {
        b.rect.backgroundColor = this.currentColor
        b.rect.border = false
        b.outline.enabled = false
      } else {
        b.rect.backgroundColor = TODO_FILL
        b.rect.border = true
        b.rect.borderSize = TODO_BORDER
        b.rect.borderColor = TODO_OUTLINE
        b.outline.enabled = true
      }
      if (this.prevStates && s === "done" && this.prevStates[i] !== "done") {
        b.popT = 0
      }
    }
    this.prevStates = states

    if (this.leftLabel) {
      this.leftLabel.text = this.allDone
        ? this.totalSteps + "/" + this.totalSteps
        : this.currentStep + "/" + this.totalSteps
      this.leftLabel.textFill.color = this.currentColor
    }
    if (this.stepWord) {
      this.stepWord.text = this.allDone ? "" : "STEP"
      this.stepWord.textFill.color = this.currentColor
    }
    if (this.rightLabel) {
      this.rightLabel.text = (this.allDone ? this.totalSteps : this.doneCount) + " DONE"
      this.rightLabel.textFill.color = this.dimTextColor
    }
    if (this.opacity < 1) this.applyOpacity()
  }

  private applyOpacity(): void {
    if (this.vg) this.vg.setOpacity(this.opacity)
  }

  private onUpdate(): void {
    if (!this.built) return
    const dt = getDeltaTime()

    // Fade
    const target = this.visible ? 1 : 0
    if (this.opacity !== target) {
      if (!this.vg) {
        this.opacity = target
      } else {
        const step = dt / FADE_SEC
        this.opacity = target > this.opacity ? Math.min(1, this.opacity + step) : Math.max(0, this.opacity - step)
        this.applyOpacity()
      }
      if (this.opacity <= 0 && !this.visible) this.content.enabled = false
    }

    // Pops
    const peak = this.popScale > 0 ? this.popScale : DEFAULT_POP_SCALE
    for (const b of this.blocks) {
      if (b.popT < 0) continue
      b.popT += dt
      let s = 1
      if (b.popT >= POP_SEC) {
        b.popT = -1
      } else {
        s = 1 + (peak - 1) * Math.sin((Math.PI * b.popT) / POP_SEC)
      }
      b.vis.getTransform().setLocalScale(new vec3(s, s, 1))
    }
  }
}
