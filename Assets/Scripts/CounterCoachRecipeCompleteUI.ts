// CounterCoachRecipeCompleteUI.ts — "RECIPE COMPLETE!" end card (Flow 9).
// Passive view: renders what is pushed, reports the close pinch as intent. No domain state.
// Built at runtime under the scene-authored RecipeCompleteRoot (starts DISABLED in the scene).

import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {SlotCard, claimCardSlot, colorOr, numOr, releaseCardSlot, strOr} from "./UIKitHelpers"
import {Interactable} from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {RoundedRectangle} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {FlexAlign, FlexDirection, FlexJustify} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {VisibilityGroup} from "UIKit.lspkg/Scripts/Utility/VisibilityGroup"
import {
  CC_COLORS,
  CC_FONT_PATHS,
  Z_BACKING,
  Z_CONTENT,
  Z_INNER,
  ensureCanvas,
  hex,
  lerp,
  makeChild,
  makeDots,
  makeFlex,
  makeHitArea,
  makeItem,
  makePixelGlyph,
  makeRect,
  makeText,
  tryRequireAsset,
  withAlpha
} from "./UIKitHelpers"

// ---------- Geometry (cm) ----------
// Same slot as the step card: 26 x 18 outer (lime dotted border included), inner card 25 x 17.
const OUTER_W = 26
const OUTER_H = 18
const CARD_W = 25
const CARD_H = 17
const CARD_OUTLINE = 0.15
const DOT = 0.22
const DOT_GAP = 0.4
const H_DOTS = 40 // 40*0.62-0.4 = 24.4 cm (frame column: 0.22 + 17 + 0.22 = 17.44 <= 18)
const V_DOTS = 27 // 27*0.62-0.4 = 16.34 cm (mid row: 0.22 + 25 + 0.22 = 25.44 <= 26)
const LEAD_DOTS = 12 // 12*0.62-0.4 = 7.04 cm, starts below the 18 cm bottom edge
const LEAD_TOP_GAP = 0.5
const STAR_SIZE = 2.2
const STAR_CELL = STAR_SIZE / 9
const STAR_ROWS = [
  "....X....",
  "....X....",
  "...XXX...",
  "XXXXXXXXX",
  ".XXXXXXX.",
  "..XXXXX..",
  "..XX.XX..",
  ".XX...XX.",
  "XX.....XX"
]
const STAR_GAP = 0.7
const COLUMN_GAP = 1.0 // column: 2.2 + 2.2 + 2.1 + 0.9 + 2.0 + 4*1.0 = 13.4 cm, centred in 17
const INNER_W = 23.5 // usable text width inside the 25 cm card
const TITLE_H = 2.2 // Silkscreen 70: line ~1.25 em = 2.19 cm
const SUBTITLE_H = 2.1 // Pixelify 66: line ~2.06 cm
const STATS_H = 0.9 // Press Start 2P 28: line ~0.875 cm
const HINT_W = 23.4
const HINT_H = 2.0
const TRIGGER_DEBOUNCE = 0.35

// ---------- Defaults ----------
const DEF_TITLE = "RECIPE COMPLETE!"
const DEF_SUBTITLE = "Scrambled eggs, done. Enjoy!"
const DEF_STATS = "5 STEPS . 2 TIMERS . 0 PHONE TAPS"
const DEF_HINT = "PINCH > CLOSE COACH"
const DEF_FADE = 0.3
// Calibrated (1 em = 0.025 cm/size): title Silkscreen Bold 70 -> cap ~1.1 cm, 16 ch x 1.26 = 20.2 cm;
// subtitle Pixelify 66 -> cap ~1.15 cm, 28 ch x 0.76 = 21.3 cm; stats Press Start 2P 28 -> 33 ch x 0.7 = 23.1 cm
// (<= 23.5 usable); hint Silkscreen Bold 62 -> cap ~1.0 cm, 19 ch x 1.12 = 21.2 cm inside the 22.8 cm pill.
const DEF_TITLE_SIZE = 70
const DEF_SUBTITLE_SIZE = 66
const DEF_STATS_SIZE = 28
const DEF_HINT_SIZE = 58 // Silkscreen Bold cap ~0.9 cm; 19 chars x 0.0193 x 58 = 21.3 cm < 23.4 pill

@component
export class CounterCoachRecipeCompleteUI extends BaseScriptComponent implements SlotCard {
  @input
  @hint("Title line (Silkscreen Bold, orange)")
  title: string = DEF_TITLE

  @input
  @hint("Subtitle line (Pixelify Sans, white)")
  subtitle: string = DEF_SUBTITLE

  @input
  @hint("Stats line (Press Start 2P, dim white)")
  statsLine: string = DEF_STATS

  @input
  @hint("Close hint text inside the lime hint box")
  closeHint: string = DEF_HINT

  @input
  @widget(new ColorWidget())
  @hint("Dotted border color (lime)")
  borderColor: vec4 = hex("#C5E063")

  @input
  @hint("Fade duration for show/hide, seconds")
  fadeSec: number = DEF_FADE

  @input
  @hint("Title font size (Text.size, not cm)")
  titleSize: number = DEF_TITLE_SIZE

  @input
  @hint("Subtitle font size (Text.size, not cm)")
  subtitleSize: number = DEF_SUBTITLE_SIZE

  @input
  @hint("Stats line font size (Text.size, not cm)")
  statsSize: number = DEF_STATS_SIZE

  @input
  @hint("Close hint font size (Text.size, not cm)")
  hintSize: number = DEF_HINT_SIZE

  @input
  @allowUndefined
  @hint("Override: title font (default Silkscreen Bold)")
  fontTitle: Font

  @input
  @allowUndefined
  @hint("Override: subtitle font (default Pixelify Sans)")
  fontBody: Font

  @input
  @allowUndefined
  @hint("Override: stats font (default Press Start 2P)")
  fontNumbers: Font

  @input
  @allowUndefined
  @hint("Override: hint font (default Silkscreen Bold)")
  fontHint: Font

  // ---------- Events (exist before onAwake) ----------
  private closeEvt = new Event<void>()
  public readonly onCloseRecipeComplete: PublicApi<void> = this.closeEvt.publicApi()

  // ---------- State ----------
  private built = false
  private bound = false
  private startPassed = false
  private visible = false
  private opacity = 0
  private hovered = false
  private lastTriggerTime = -100

  private content: SceneObject | null = null
  private visGroup: VisibilityGroup | null = null
  private interactable: Interactable | null = null
  private borderDots: RoundedRectangle[] = []

  // ---------- Public API ----------
  public showRecipeComplete(): void {
    claimCardSlot(this)
    this.visible = true
    if (this.built) this.applyState()
  }

  public hideRecipeComplete(): void {
    this.visible = false
    this.hovered = false
    releaseCardSlot(this)
    if (this.built) this.applyState()
  }

  /** Exclusive card slot: hide immediately (no fade). Safe before build. */
  public forceHideInstant(): void {
    this.visible = false
    this.hovered = false
    this.opacity = 0
    releaseCardSlot(this)
    if (this.visGroup) this.visGroup.setOpacity(0)
    if (this.content) this.content.enabled = false
    if (this.built) this.applyDotColor()
  }

  public isRecipeCompleteVisible(): boolean {
    return this.visible
  }

  // ---------- Lifecycle ----------
  /** Serialized-unset @inputs arrive as 0 / (0,0,0,0) / "": restore the authored defaults. */
  private sanitizeInputs(): void {
    this.title = strOr(this.title, DEF_TITLE)
    this.subtitle = strOr(this.subtitle, DEF_SUBTITLE)
    this.statsLine = strOr(this.statsLine, DEF_STATS)
    this.closeHint = strOr(this.closeHint, DEF_HINT)
    this.borderColor = colorOr(this.borderColor, hex("#C5E063"))
    this.fadeSec = numOr(this.fadeSec, DEF_FADE)
    this.titleSize = numOr(this.titleSize, DEF_TITLE_SIZE)
    this.subtitleSize = numOr(this.subtitleSize, DEF_SUBTITLE_SIZE)
    this.statsSize = numOr(this.statsSize, DEF_STATS_SIZE)
    this.hintSize = numOr(this.hintSize, DEF_HINT_SIZE)
  }

  onAwake(): void {
    this.sanitizeInputs()
    this.ensureBuilt()
    this.createEvent("OnStartEvent").bind(() => {
      this.startPassed = true
      this.bindInteractions()
    })
    this.createEvent("UpdateEvent").bind(() => this.onUpdate())
  }

  private ensureBuilt(): void {
    if (this.built) return
    this.built = true
    this.build()
    this.applyState()
    if (this.startPassed) this.bindInteractions()
  }

  private num(v: number, def: number): number {
    return v !== undefined && v !== null && v > 0 ? v : def
  }

  private str(v: string, def: string): string {
    return v !== undefined && v !== null && v.length > 0 ? v : def
  }

  private build(): void {
    const root = this.getSceneObject()
    ensureCanvas(root, OUTER_W, OUTER_H)

    const fTitle = this.fontTitle ? this.fontTitle : tryRequireAsset<Font>(CC_FONT_PATHS.silkscreenBold)
    const fBody = this.fontBody ? this.fontBody : tryRequireAsset<Font>(CC_FONT_PATHS.pixelify)
    const fNum = this.fontNumbers ? this.fontNumbers : tryRequireAsset<Font>(CC_FONT_PATHS.pressStart)
    const fHint = this.fontHint ? this.fontHint : tryRequireAsset<Font>(CC_FONT_PATHS.silkscreenBold)

    const content = makeChild("Content", root)
    this.content = content

    // ---- Frame: Column[topDots, Row[leftDots, Card, rightDots], bottomDots] ----
    const frame = makeChild("Frame", content, Z_BACKING)
    const frameFlex = makeFlex(frame, {
      direction: FlexDirection.Column,
      width: OUTER_W,
      height: OUTER_H,
      justify: FlexJustify.SpaceBetween,
      align: FlexAlign.Center,
      gap: 0
    })

    const top = makeDots(frame, "TopDots", H_DOTS, DOT, DOT_GAP, this.borderColor, false)
    makeItem(top.root, {w: top.length, h: DOT})

    const mid = makeChild("MidRow", frame)
    makeItem(mid, {w: OUTER_W, h: CARD_H})
    const midFlex = makeFlex(mid, {
      direction: FlexDirection.Row,
      width: OUTER_W,
      height: CARD_H,
      justify: FlexJustify.SpaceBetween,
      align: FlexAlign.Center,
      gap: 0
    })
    const left = makeDots(mid, "LeftDots", V_DOTS, DOT, DOT_GAP, this.borderColor, true)
    makeItem(left.root, {w: DOT, h: left.length})

    // Inner card: panel fill + white outline (backing), content column above it.
    const card = makeChild("Card", mid)
    makeItem(card, {w: CARD_W, h: CARD_H})
    // Fill lives on its own unmanaged child: a Shape on the Flex-managed card node did not render.
    makeRect(makeChild("CardFill", card, Z_BACKING), CARD_W, CARD_H, {fill: CC_COLORS.panelFill, border: CC_COLORS.white, borderSize: CARD_OUTLINE})
    this.buildCardColumn(card, fTitle, fBody, fNum, fHint)

    const right = makeDots(mid, "RightDots", V_DOTS, DOT, DOT_GAP, this.borderColor, true)
    makeItem(right.root, {w: DOT, h: right.length})
    midFlex.refreshChildren()

    const bottom = makeDots(frame, "BottomDots", H_DOTS, DOT, DOT_GAP, this.borderColor, false)
    makeItem(bottom.root, {w: bottom.length, h: DOT})
    frameFlex.refreshChildren()

    this.borderDots = top.dots.concat(left.dots, right.dots, bottom.dots)

    // ---- Lead line: free-standing orange dotted vertical below the card (absolute local Y allowed) ----
    const lead = makeDots(content, "LeadLine", LEAD_DOTS, DOT, DOT_GAP, CC_COLORS.orange, true)
    lead.root.getTransform().setLocalPosition(new vec3(0, -(OUTER_H / 2 + LEAD_TOP_GAP + lead.length / 2), 0))

    // ---- Whole-card pinch target on Content (hiding Content disables it) ----
    this.interactable = makeHitArea(content, OUTER_W, OUTER_H, 1.5)

    // ---- Fade group ----
    try {
      this.visGroup = new VisibilityGroup(content)
      this.visGroup.refresh()
    } catch (e) {
      this.visGroup = null
      print("[CounterCoachRecipeCompleteUI] VisibilityGroup unavailable, fades are instant")
    }

    print("[CounterCoachRecipeCompleteUI] built")
  }

  private buildCardColumn(
    card: SceneObject,
    fTitle: Font | null,
    fBody: Font | null,
    fNum: Font | null,
    fHint: Font | null
  ): void {
    const col = makeChild("CardColumn", card, Z_CONTENT)
    const colFlex = makeFlex(col, {
      direction: FlexDirection.Column,
      width: CARD_W,
      height: CARD_H,
      justify: FlexJustify.Center,
      align: FlexAlign.Center,
      gap: COLUMN_GAP
    })
    const innerW = INNER_W

    // Stars: orange, lime, orange pixel glyphs (~2.2 cm each).
    const starSize = STAR_CELL * STAR_ROWS.length
    const starGap = STAR_GAP
    const stars = makeChild("Stars", col)
    makeItem(stars, {w: starSize * 3 + starGap * 2, h: starSize})
    const starsFlex = makeFlex(stars, {
      direction: FlexDirection.Row,
      width: starSize * 3 + starGap * 2,
      height: starSize,
      justify: FlexJustify.Center,
      align: FlexAlign.Center,
      gap: starGap
    })
    const starColors = [CC_COLORS.orange, CC_COLORS.lime, CC_COLORS.orange]
    for (let i = 0; i < starColors.length; i++) {
      const g = makePixelGlyph(stars, "Star" + i, STAR_ROWS, STAR_CELL, {X: starColors[i]})
      makeItem(g, {w: starSize, h: starSize})
    }
    starsFlex.refreshChildren()

    // Title
    const titleSo = makeChild("Title", col)
    makeItem(titleSo, {w: innerW, h: TITLE_H})
    makeText(titleSo, this.str(this.title, DEF_TITLE), {
      size: this.num(this.titleSize, DEF_TITLE_SIZE),
      color: CC_COLORS.orange,
      font: fTitle,
      align: HorizontalAlignment.Center,
      valign: VerticalAlignment.Center
    })

    // Subtitle
    const subSo = makeChild("Subtitle", col)
    makeItem(subSo, {w: innerW, h: SUBTITLE_H})
    makeText(subSo, this.str(this.subtitle, DEF_SUBTITLE), {
      size: this.num(this.subtitleSize, DEF_SUBTITLE_SIZE),
      color: CC_COLORS.white,
      font: fBody,
      align: HorizontalAlignment.Center,
      valign: VerticalAlignment.Center
    })

    // Stats
    const statsSo = makeChild("Stats", col)
    makeItem(statsSo, {w: innerW, h: STATS_H})
    makeText(statsSo, this.str(this.statsLine, DEF_STATS), {
      size: this.num(this.statsSize, DEF_STATS_SIZE),
      color: CC_COLORS.dimWhite,
      font: fNum,
      align: HorizontalAlignment.Center,
      valign: VerticalAlignment.Center
    })

    // Hint box: lime outline + lime fill ~18%, lime Silkscreen Bold text stacked above it.
    const hintSo = makeChild("HintBox", col)
    makeItem(hintSo, {w: HINT_W, h: HINT_H})
    makeRect(hintSo, HINT_W, HINT_H, {
      fill: withAlpha(CC_COLORS.lime, 0.18),
      border: CC_COLORS.lime,
      borderSize: CARD_OUTLINE
    })
    const hintText = makeChild("HintText", hintSo, Z_INNER - Z_CONTENT)
    makeText(hintText, this.str(this.closeHint, DEF_HINT), {
      size: this.num(this.hintSize, DEF_HINT_SIZE),
      color: CC_COLORS.lime,
      font: fHint,
      align: HorizontalAlignment.Center,
      valign: VerticalAlignment.Center
    })

    colFlex.refreshChildren()
  }

  private bindInteractions(): void {
    if (this.bound) return
    const it = this.interactable
    if (!it || !it.onTriggerEnd) return
    this.bound = true
    it.onTriggerEnd.add(() => {
      if (!this.visible) return
      const now = getTime()
      if (now - this.lastTriggerTime < TRIGGER_DEBOUNCE) return
      this.lastTriggerTime = now
      this.closeEvt.invoke()
    })
    if (it.onHoverEnter) {
      it.onHoverEnter.add(() => {
        this.hovered = this.visible
        this.applyDotColor()
      })
    }
    if (it.onHoverExit) {
      it.onHoverExit.add(() => {
        this.hovered = false
        this.applyDotColor()
      })
    }
  }

  // ---------- Rendering ----------
  private applyState(): void {
    if (!this.content) return
    if (this.visible) {
      this.content.enabled = true
    } else if (this.opacity <= 0) {
      this.content.enabled = false
    }
    if (!this.visGroup) {
      // Instant fallback.
      this.opacity = this.visible ? 1 : 0
      this.content.enabled = this.visible
    } else {
      this.visGroup.setOpacity(this.opacity)
    }
    this.applyDotColor()
  }

  private applyDotColor(): void {
    const base = this.borderColor
    const c = this.hovered
      ? new vec4(lerp(base.x, 1, 0.5), lerp(base.y, 1, 0.5), lerp(base.z, 1, 0.5), base.w)
      : base
    for (let i = 0; i < this.borderDots.length; i++) {
      this.borderDots[i].backgroundColor = c
    }
  }

  private onUpdate(): void {
    if (!this.built || !this.content || !this.visGroup) return
    const target = this.visible ? 1 : 0
    if (this.opacity === target) return
    const step = getDeltaTime() / this.num(this.fadeSec, DEF_FADE)
    this.opacity = target > this.opacity ? Math.min(1, this.opacity + step) : Math.max(0, this.opacity - step)
    this.visGroup.setOpacity(this.opacity)
    if (this.opacity <= 0 && !this.visible) {
      this.content.enabled = false
    }
  }
}
