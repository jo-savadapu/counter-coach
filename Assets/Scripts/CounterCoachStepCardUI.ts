/**
 * CounterCoachStepCardUI.ts — passive step card on StepCardRoot (26 x 18 cm outer).
 * Renders what Main pushes (setStep / showStepCard / hideStepCard) and reports intent
 * (onNextPressed when the whole card is pinched). Holds no domain state beyond the last
 * pushed values, which it caches so Main may call setters before onAwake.
 *
 * Hierarchy (built at runtime under the scene-authored root):
 *   StepCardRoot (Canvas 26x18)
 *     Content (collider + Interactable 26x18, VisibilityGroup fade; show/hide = enabled)
 *       Frame (Flex column 26x18): TopDots row | MidRow[LeftDots, InnerCard, RightDots] | BottomDots row
 *         InnerCard (25x17 panelFill + white 0.15 outline)
 *           CardCol (z +0.1, Flex column SpaceBetween, padding 0.3 x / 0.5 y): TopRow[egg + "STEP n OF t", TIMED slot] | StepText (24.4 x 10.3) | HintBox
 *
 * Step text is displayed through a balanced line breaker (<=3 lines, minimal longest line);
 * getStepText() still returns the original pushed string.
 *       LeadLine (orange dotted vertical line hanging below the card; one absolute local Y)
 *
 * Exclusive slot: implements SlotCard — showStepCard() claims the shared card slot (instantly
 * hiding RecipeComplete); hideStepCard()/forceHideInstant() release it.
 */
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {colorOr, numOr} from "./UIKitHelpers"
import {Interactable} from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {RoundedRectangle} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {FlexAlign, FlexDirection, FlexJustify} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {VisibilityGroup} from "UIKit.lspkg/Scripts/Utility/VisibilityGroup"
import {
  CC_COLORS,
  CC_FONT_PATHS,
  SlotCard,
  Z_CONTENT,
  Z_INNER,
  claimCardSlot,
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
  releaseCardSlot,
  tryRequireAsset,
  withAlpha
} from "./UIKitHelpers"

// ---- Geometry (cm) ----
const OUTER_W = 26
const OUTER_H = 13.2 // shrunk to content: inner card 12.2 + 0.5 dotted band top/bottom (same for every step)
const CARD_W = 25
const CARD_H = 12.2 // pad 1.0 + top row 1.7 + gap 1.0 + text 4.4 (2 lines) + gap 1.0 + pill 2.1 + pad 1.0
const CARD_PAD_X = 1.5 // 1.5 cm side padding inside the card; text box 22 cm wide
const CARD_PAD_Y = 1.0
const CARD_GAP = 0.6 // minimum gap; column uses SpaceBetween so the hint pill sits on the bottom padding
const OUTLINE = 0.15
const DOT = 0.22
const DOT_GAP = 0.4
const CORNER = 0.4
const INNER_W = CARD_W - CARD_PAD_X * 2 // 22
const TOP_ROW_H = 1.7
const STEP_LINES = 2 // every step balances to 2 lines at size 60 in 23 cm (~31 chars/line)
const LINE_EM = 1.25
const EM_CM_PER_SIZE = 0.025
const LETTER_SPACING_FACTOR = 1.05 // +5% letter spacing
const STEP_LETTER_SPACING = 0.02 // Text.letterSpacing: measured ~1.75 cm per unit at size 60 -> 0.02 = +0.035 cm (~5% of the 0.69 cm advance)
const STEP_LINE_SPACING = 1.1 // Text.lineSpacing multiple -> ~1.3x the glyph height
const PIXELIFY_ADV = 0.0117 // cm per char per size unit (Pixelify SemiBold, mixed text incl. spaces)
// Vertical budget (17): pad 0.5 + top 1.7 + text 10.3 + pill 2.1 + pad 0.5 = 15.1, leaving 1.9 for the two gaps (>= 0.6 each)
const HINT_W = 22 // "PINCH > NEXT STEP": 17 x 1.24 cm = 21 cm + padding (= text box width)
const HINT_H = 2.1
const HINT_BORDER = 0.12
const TAG_W = 5.8 // "TIMED" at 48: 5 x 0.93 cm = 4.6 cm + padding
const TAG_H = 1.6
const TAG_BORDER = 0.12
const EGG_CELL = 0.1625 // 8 rows -> 1.3 cm
const EGG_ROWS = ["..OOO..", ".OOOOO.", "OOOOOOO", "OOOOOOO", "OOOOOOO", "OOOOOOO", ".OOOOO.", "..OOO.."]

// ---- Text sizes (font numbers; calibration: 1 em = 0.025 cm per size unit) ----
const DEF_STEP_SIZE = 60 // Pixelify SemiBold, cap ~0.9 cm (same as the ghost sub-prompt)
const DEF_NUMBER_SIZE = 51 // Press Start 2P "STEP 2 OF 5", cap ~1.0 cm; 11 x 1.12 = 12.3 cm
const DEF_LABEL_SIZE = 64 // Silkscreen Bold hint, cap ~1.0 cm; 17 x 1.24 = 21 cm
const DEF_TAG_SIZE = 48 // Silkscreen Bold "TIMED", cap ~0.75 cm
const STEP_TEXT_H = 4.4 // 2 lines x 1.25 em x 0.025 x 60 x lineSpacing 1.1 = 4.1 cm + margin

const DEF_FADE = 0.3
const DEF_LEAD_LEN = 7
const DEF_LEAD_GAP = 0.6
const DEF_HOVER_SCALE = 1.02
const DEF_HOVER_BRIGHTEN = 0.45
const HOVER_SPEED = 8 // 1/s -> ~0.12 s ramp
const DEBOUNCE_SEC = 0.35

function pos(v: number, d: number): number {
  return v !== undefined && v !== null && v > 0 ? v : d
}

@component
export class CounterCoachStepCardUI extends BaseScriptComponent implements SlotCard {
  // ---------- Settings ----------
  @input
  @widget(new ColorWidget())
  @hint("Orange: dotted border, step label, egg glyph, lead line")
  orangeColor: vec4 = hex("#FF9F1C")

  @input
  @widget(new ColorWidget())
  @hint("Lime: hint box outline/fill/text")
  limeColor: vec4 = hex("#C5E063")

  @input
  @widget(new ColorWidget())
  @hint("Red: TIMED tag outline + text")
  redColor: vec4 = hex("#FF4F5A")

  @input
  @widget(new ColorWidget())
  @hint("Step body text color")
  textColor: vec4 = hex("#FFFFFF")

  @input
  @widget(new ColorWidget())
  @hint("Inner card fill (additive display: keep translucent, never opaque black)")
  panelFill: vec4 = hex("#3A3A44", 0.6)

  @input
  @widget(new ColorWidget())
  @hint("Inner card outline color")
  outlineColor: vec4 = hex("#FFFFFF")

  // Fixed by the user spec (not an @input: serialized scene values must not override it)
  private stepTextSize: number = DEF_STEP_SIZE

  // Fixed by the user spec (not an @input: serialized scene values must not override it)
  private numberSize: number = DEF_NUMBER_SIZE

  // Fixed by the user spec (not an @input: serialized scene values must not override it)
  private labelSize: number = DEF_LABEL_SIZE

  // Fixed by the user spec (not an @input: serialized scene values must not override it)
  private tagTextSize: number = DEF_TAG_SIZE

  @input
  @hint("Fade duration for show/hide (s)")
  fadeSec: number = DEF_FADE

  @input
  @hint("Length of the dotted lead line below the card (cm)")
  leadLineLength: number = DEF_LEAD_LEN

  @input
  @hint("Gap between card bottom and lead line top (cm)")
  leadLineGap: number = DEF_LEAD_GAP

  @input
  @hint("Card scale while hovered")
  hoverScale: number = DEF_HOVER_SCALE

  @input
  @hint("How far hovered dots lerp toward white (0..1)")
  hoverBrighten: number = DEF_HOVER_BRIGHTEN

  @input
  @allowUndefined
  @hint("Override font for step text (default Pixelify Sans)")
  fontStepText!: Font

  @input
  @allowUndefined
  @hint("Override font for the step number label (default Press Start 2P)")
  fontNumber!: Font

  @input
  @allowUndefined
  @hint("Override font for the hint text (default Silkscreen Bold)")
  fontHint!: Font

  @input
  @allowUndefined
  @hint("Override font for the TIMED tag (default Silkscreen)")
  fontTag!: Font

  // ---------- Events ----------
  private nextEvt = new Event<void>()
  public readonly onNextPressed: PublicApi<void> = this.nextEvt.publicApi()

  // ---------- Pushed state (cached; valid before build) ----------
  private stepNumber = 1
  private totalSteps = 1
  private stepText = ""
  private timed = false
  private isLast = false
  private visible = false

  // ---------- Built scene refs ----------
  private built = false
  private bound = false
  private content: SceneObject | null = null
  private frame: SceneObject | null = null
  private vis: VisibilityGroup | null = null
  private interactable: Interactable | null = null
  private borderDots: RoundedRectangle[] = []
  private labelText: Text | null = null
  private bodyText: Text | null = null
  private hintText: Text | null = null
  private timedTag: SceneObject | null = null

  // ---------- Animation ----------
  private opacity = 0
  private hovered = false
  private hoverT = 0
  private appliedHoverT = 0
  private lastTrigger = -100

  /** Serialized-unset @inputs arrive as 0 / (0,0,0,0) / "": restore the authored defaults. */
  private sanitizeInputs(): void {
    this.orangeColor = colorOr(this.orangeColor, hex("#FF9F1C"))
    this.limeColor = colorOr(this.limeColor, hex("#C5E063"))
    this.redColor = colorOr(this.redColor, hex("#FF4F5A"))
    this.textColor = colorOr(this.textColor, hex("#FFFFFF"))
    this.panelFill = colorOr(this.panelFill, hex("#3A3A44", 0.6))
    this.outlineColor = colorOr(this.outlineColor, hex("#FFFFFF"))
    this.stepTextSize = numOr(this.stepTextSize, DEF_STEP_SIZE)
    this.numberSize = numOr(this.numberSize, DEF_NUMBER_SIZE)
    this.labelSize = numOr(this.labelSize, DEF_LABEL_SIZE)
    this.tagTextSize = numOr(this.tagTextSize, DEF_TAG_SIZE)
    this.fadeSec = numOr(this.fadeSec, DEF_FADE)
    this.leadLineLength = numOr(this.leadLineLength, DEF_LEAD_LEN)
    this.leadLineGap = numOr(this.leadLineGap, DEF_LEAD_GAP)
    this.hoverScale = numOr(this.hoverScale, DEF_HOVER_SCALE)
    this.hoverBrighten = numOr(this.hoverBrighten, DEF_HOVER_BRIGHTEN)
  }

  onAwake(): void {
    this.sanitizeInputs()
    this.ensureBuilt()
    this.createEvent("OnStartEvent").bind(() => this.bindInteractions())
    this.createEvent("UpdateEvent").bind(() => this.onUpdate())
  }

  // ---------- Public API ----------
  public setStep(stepNumber: number, totalSteps: number, text: string, timed: boolean, isLast: boolean): void {
    this.stepNumber = stepNumber
    this.totalSteps = totalSteps
    this.stepText = text !== undefined && text !== null ? text : ""
    this.timed = !!timed
    this.isLast = !!isLast
    if (this.built) this.applyState()
  }

  public showStepCard(): void {
    claimCardSlot(this)
    this.visible = true
    if (this.built && this.content) this.content.enabled = true
  }

  public hideStepCard(): void {
    releaseCardSlot(this)
    this.visible = false
    this.hovered = false
    this.hoverT = 0
  }

  public isStepCardVisible(): boolean {
    return this.visible
  }

  /** SlotCard: hide immediately (no fade, opacity 0, Content disabled). Safe before build. */
  public forceHideInstant(): void {
    releaseCardSlot(this)
    this.visible = false
    this.hovered = false
    this.hoverT = 0
    this.opacity = 0
    if (!this.built) return
    if (this.vis) this.vis.setOpacity(0)
    this.resetHoverVisuals()
    if (this.content) this.content.enabled = false
  }

  // ---------- Test getters ----------
  public getStepLabel(): string {
    return this.labelFor()
  }

  public getStepText(): string {
    return this.stepText
  }

  public getHintText(): string {
    return this.hintFor()
  }

  public isTimedTagShown(): boolean {
    return this.timed
  }

  // ---------- Build ----------
  private ensureBuilt(): void {
    if (this.built) return
    this.built = true

    const fStep = this.fontStepText ? this.fontStepText : tryRequireAsset<Font>(CC_FONT_PATHS.pixelify)
    const fNum = this.fontNumber ? this.fontNumber : tryRequireAsset<Font>(CC_FONT_PATHS.pressStart)
    const fHint = this.fontHint ? this.fontHint : tryRequireAsset<Font>(CC_FONT_PATHS.silkscreenBold)
    const fTag = this.fontTag ? this.fontTag : tryRequireAsset<Font>(CC_FONT_PATHS.silkscreenBold)
    const orange = this.orangeColor ? this.orangeColor : CC_COLORS.orange
    const lime = this.limeColor ? this.limeColor : CC_COLORS.lime
    const red = this.redColor ? this.redColor : CC_COLORS.red
    const txt = this.textColor ? this.textColor : CC_COLORS.white
    const fill = this.panelFill ? this.panelFill : CC_COLORS.panelFill
    const outline = this.outlineColor ? this.outlineColor : CC_COLORS.white

    const root = this.getSceneObject()
    ensureCanvas(root, OUTER_W, OUTER_H)

    const content = makeChild("Content", root)
    this.content = content
    this.interactable = makeHitArea(content, OUTER_W, OUTER_H, 1.5)

    // ---- Frame: dotted orange border around the inner card ----
    const frame = makeChild("Frame", content)
    this.frame = frame
    const frameFlex = makeFlex(frame, {
      direction: FlexDirection.Column,
      width: OUTER_W,
      height: OUTER_H,
      justify: FlexJustify.SpaceBetween,
      align: FlexAlign.Center,
      gap: 0
    })

    const hCount = Math.floor((OUTER_W - CORNER * 2 - 0.4 + DOT_GAP) / (DOT + DOT_GAP)) // 40 -> 24.4 cm
    const midH = OUTER_H - CORNER * 2 // 17.2 (card 17 fits)
    const vCount = Math.floor((CARD_H - 0.4 + DOT_GAP) / (DOT + DOT_GAP)) // 27 -> 16.34 cm
    const midW = OUTER_W - (CORNER - DOT) // side dots centered under the corner squares

    this.buildDotRow(frame, "TopDots", hCount, orange)
    const midRow = makeChild("MidRow", frame)
    makeItem(midRow, {w: midW, h: midH})
    const midFlex = makeFlex(midRow, {
      direction: FlexDirection.Row,
      width: midW,
      height: midH,
      justify: FlexJustify.SpaceBetween,
      align: FlexAlign.Center,
      gap: 0
    })
    const left = makeDots(midRow, "LeftDots", vCount, DOT, DOT_GAP, orange, true)
    makeItem(left.root, {w: DOT, h: left.length})
    this.borderDots = this.borderDots.concat(left.dots)

    const card = makeChild("InnerCard", midRow)
    makeItem(card, {w: CARD_W, h: CARD_H})
    // Fill lives on its own unmanaged child: a Shape on the Flex-managed InnerCard node did not render.
    makeRect(makeChild("CardFill", card), CARD_W, CARD_H, {fill: fill, border: outline, borderSize: OUTLINE})

    const right = makeDots(midRow, "RightDots", vCount, DOT, DOT_GAP, orange, true)
    makeItem(right.root, {w: DOT, h: right.length})
    this.borderDots = this.borderDots.concat(right.dots)
    midFlex.refreshChildren()
    this.buildDotRow(frame, "BottomDots", hCount, orange)

    // ---- Card content column (one content layer above the card surface) ----
    // Heights: 1.7 top row + 10.3 step text + 2.1 hint = 14.1 of 16 available -> SpaceBetween spreads the rest.
    const col = makeChild("CardCol", card, Z_CONTENT)
    const colFlex = makeFlex(col, {
      direction: FlexDirection.Column,
      width: CARD_W,
      height: CARD_H,
      justify: FlexJustify.SpaceBetween,
      align: FlexAlign.Start,
      gap: CARD_GAP,
      padding: CARD_PAD_Y
    })
    colFlex.paddingLeft = CARD_PAD_X
    colFlex.paddingRight = CARD_PAD_X
    colFlex.paddingBottom = 1.0 // >= 0.9 cm clear between the hint pill and the card border

    // Top row: egg + label (left), TIMED slot (right)
    const top = makeChild("TopRow", col)
    makeItem(top, {w: INNER_W, h: TOP_ROW_H})
    const topFlex = makeFlex(top, {
      direction: FlexDirection.Row,
      width: INNER_W,
      height: TOP_ROW_H,
      justify: FlexJustify.SpaceBetween,
      align: FlexAlign.Center,
      gap: 0
    })
    const labelW = INNER_W - TAG_W - 0.6 // 18
    const labelGroup = makeChild("LabelGroup", top)
    makeItem(labelGroup, {w: labelW, h: TOP_ROW_H})
    const lgFlex = makeFlex(labelGroup, {
      direction: FlexDirection.Row,
      width: labelW,
      height: TOP_ROW_H,
      justify: FlexJustify.Start,
      align: FlexAlign.Center,
      gap: 0.45
    })
    const eggW = 7 * EGG_CELL
    const eggH = EGG_ROWS.length * EGG_CELL
    const egg = makePixelGlyph(labelGroup, "EggGlyph", EGG_ROWS, EGG_CELL, {O: orange})
    makeItem(egg, {w: eggW, h: eggH})
    const labelSo = makeChild("StepLabel", labelGroup)
    // ~16.1 cm; "STEP 10 OF 10" = 13 x 1.12 cm = 14.6 cm at size 51
    makeItem(labelSo, {w: labelW - eggW - 0.45, h: TOP_ROW_H})
    this.labelText = makeText(labelSo, this.labelFor(), {
      size: pos(this.numberSize, DEF_NUMBER_SIZE),
      color: orange,
      font: fNum,
      align: HorizontalAlignment.Left,
      valign: VerticalAlignment.Center
    })
    lgFlex.refreshChildren()

    // TIMED slot keeps its extent even when the tag is hidden (layout never jumps)
    const slot = makeChild("TimedSlot", top)
    makeItem(slot, {w: TAG_W, h: TAG_H})
    const tag = makeChild("TimedTag", slot)
    this.timedTag = tag
    makeRect(tag, TAG_W, TAG_H, {fill: CC_COLORS.clear, border: red, borderSize: TAG_BORDER})
    const tagFlex = makeFlex(tag, {
      direction: FlexDirection.Row,
      width: TAG_W,
      height: TAG_H,
      justify: FlexJustify.Center,
      align: FlexAlign.Center,
      gap: 0
    })
    const tagTextSo = makeChild("TimedText", tag, Z_INNER - Z_CONTENT)
    makeItem(tagTextSo, {w: TAG_W - 0.3, h: TAG_H - 0.2})
    makeText(tagTextSo, "TIMED", {
      size: pos(this.tagTextSize, DEF_TAG_SIZE),
      color: red,
      font: fTag,
      align: HorizontalAlignment.Center,
      valign: VerticalAlignment.Center
    })
    tagFlex.refreshChildren()
    topFlex.refreshChildren()

    // Step body text: fixed 24.4 x 10.3 cm, balanced explicit breaks (wrap kept as a safety), top-aligned
    const bodySo = makeChild("StepText", col)
    makeItem(bodySo, {w: INNER_W, h: STEP_TEXT_H})
    this.bodyText = makeText(bodySo, this.displayStepText(), {
      size: pos(this.stepTextSize, DEF_STEP_SIZE),
      color: txt,
      font: fStep,
      align: HorizontalAlignment.Left,
      valign: VerticalAlignment.Top,
      wrap: true
    })
    // Clean flat type: #FAFAFA, +5% letter spacing, ~1.3x line height, no outline/shadow/background.
    this.bodyText.textFill.color = new vec4(0.98, 0.98, 0.98, 1)
    this.bodyText.letterSpacing = STEP_LETTER_SPACING
    this.bodyText.lineSpacing = STEP_LINE_SPACING
    if (this.bodyText.outlineSettings) this.bodyText.outlineSettings.enabled = false
    if (this.bodyText.dropshadowSettings) this.bodyText.dropshadowSettings.enabled = false
    if (this.bodyText.backgroundSettings) this.bodyText.backgroundSettings.enabled = false

    // Hint "button" (lime outline + ~18% lime fill); sized for "PINCH > NEXT STEP" (also fits "PINCH > FINISH")
    const hint = makeChild("HintBox", col)
    makeItem(hint, {w: HINT_W, h: HINT_H})
    makeRect(hint, HINT_W, HINT_H, {fill: withAlpha(lime, 0.18), border: lime, borderSize: HINT_BORDER})
    const hintFlex = makeFlex(hint, {
      direction: FlexDirection.Row,
      width: HINT_W,
      height: HINT_H,
      justify: FlexJustify.Center,
      align: FlexAlign.Center,
      gap: 0
    })
    const hintTextSo = makeChild("HintText", hint, Z_INNER - Z_CONTENT)
    makeItem(hintTextSo, {w: HINT_W - 0.4, h: HINT_H - 0.2})
    this.hintText = makeText(hintTextSo, this.hintFor(), {
      size: pos(this.labelSize, DEF_LABEL_SIZE),
      color: lime,
      font: fHint,
      align: HorizontalAlignment.Center,
      valign: VerticalAlignment.Center
    })
    hintFlex.refreshChildren()
    colFlex.refreshChildren()
    frameFlex.refreshChildren()

    // ---- Lead line hanging toward the pan (outside the flex box; starts below the 18 cm bottom) ----
    const leadLen = pos(this.leadLineLength, DEF_LEAD_LEN)
    const leadGap = pos(this.leadLineGap, DEF_LEAD_GAP)
    const leadCount = Math.max(2, Math.round((leadLen + DOT_GAP) / (DOT + DOT_GAP)))
    const lead = makeDots(content, "LeadLine", leadCount, DOT, DOT_GAP, orange, true)
    lead.root.getTransform().setLocalPosition(new vec3(0, -OUTER_H * 0.5 - leadGap - lead.length * 0.5, 0))

    // ---- Fade group: discover everything while enabled, then apply the cached state ----
    try {
      this.vis = new VisibilityGroup(content)
      this.vis.refresh()
      this.vis.setOpacity(0)
    } catch (e) {
      this.vis = null
      print("[CounterCoachStepCardUI] VisibilityGroup unavailable, instant show/hide: " + e)
    }
    this.opacity = 0
    content.enabled = this.visible
    if (!this.vis && this.visible) this.opacity = 1

    this.applyState()
    print("[CounterCoachStepCardUI] built")
  }

  private buildDotRow(parent: SceneObject, name: string, count: number, color: vec4): SceneObject {
    const row = makeChild(name + "Row", parent)
    makeItem(row, {w: OUTER_W, h: CORNER})
    const f = makeFlex(row, {
      direction: FlexDirection.Row,
      width: OUTER_W,
      height: CORNER,
      justify: FlexJustify.SpaceBetween,
      align: FlexAlign.Center,
      gap: 0
    })
    const c1 = makeChild(name + "_CornerL", row)
    makeItem(c1, {w: CORNER, h: CORNER})
    this.borderDots.push(makeRect(c1, CORNER, CORNER, {fill: color}))
    const dots = makeDots(row, name, count, DOT, DOT_GAP, color, false)
    makeItem(dots.root, {w: dots.length, h: DOT})
    this.borderDots = this.borderDots.concat(dots.dots)
    const c2 = makeChild(name + "_CornerR", row)
    makeItem(c2, {w: CORNER, h: CORNER})
    this.borderDots.push(makeRect(c2, CORNER, CORNER, {fill: color}))
    f.refreshChildren()
    return row
  }

  // ---------- State -> visuals ----------
  private labelFor(): string {
    return "STEP " + this.stepNumber + " OF " + this.totalSteps
  }

  private hintFor(): string {
    return this.isLast ? "PINCH > FINISH" : "PINCH > NEXT STEP"
  }

  /** Display-only: the pushed step text with balanced "\n" breaks. Never stored back into stepText. */
  private displayStepText(): string {
    const size = pos(this.stepTextSize, DEF_STEP_SIZE)
    const maxChars = Math.max(1, Math.floor(INNER_W / (PIXELIFY_ADV * LETTER_SPACING_FACTOR * size))) // 19 at size 110
    return CounterCoachStepCardUI.balanceLines(this.stepText, maxChars, STEP_LINES)
  }

  /**
   * Splits text at spaces into the fewest lines (<= maxLines) whose longest line fits maxChars
   * (or maxLines lines if none fits), choosing the split that minimises the longest line's char
   * count. Ties: avoid ending a line on a 1-char word ("a"), then smaller sum of squared lengths,
   * then longer earlier lines. Returns the lines joined with "\n".
   */
  private static balanceLines(text: string, maxChars: number, maxLines: number): string {
    if (!text) return ""
    const words = text
      .trim()
      .split(/\s+/)
      .filter((w) => w.length > 0)
    const n = words.length
    if (n <= 1) return text
    const lineLen = (a: number, b: number): number => {
      let s = b - a - 1
      for (let i = a; i < b; i++) s += words[i].length
      return s
    }
    type Cand = {mx: number; orphans: number; sq: number; lens: number[]; ends: number[]}
    const better = (c: Cand, b: Cand | null): boolean => {
      if (!b) return true
      if (c.mx !== b.mx) return c.mx < b.mx
      if (c.orphans !== b.orphans) return c.orphans < b.orphans
      if (c.sq !== b.sq) return c.sq < b.sq
      for (let i = 0; i < c.lens.length; i++) if (c.lens[i] !== b.lens[i]) return c.lens[i] > b.lens[i]
      return false
    }
    const st: {best: Cand | null} = {best: null}
    const lines = Math.min(maxLines, n)
    for (let k = 1; k <= lines; k++) {
      st.best = null
      const rec = (start: number, left: number, ends: number[]): void => {
        if (left === 1) {
          const all = ends.concat([n])
          let prev = 0
          let mx = 0
          let sq = 0
          let orphans = 0
          const lens: number[] = []
          for (let i = 0; i < all.length; i++) {
            const l = lineLen(prev, all[i])
            lens.push(l)
            mx = Math.max(mx, l)
            sq += l * l
            if (i < all.length - 1 && words[all[i] - 1].length === 1) orphans++
            prev = all[i]
          }
          const c: Cand = {mx: mx, orphans: orphans, sq: sq, lens: lens, ends: all}
          if (better(c, st.best)) st.best = c
          return
        }
        for (let e = start + 1; e <= n - (left - 1); e++) rec(e, left - 1, ends.concat([e]))
      }
      rec(0, k, [])
      if (st.best && st.best.mx <= maxChars) break
    }
    const best = st.best
    if (!best) return text
    const out: string[] = []
    let prev = 0
    for (let i = 0; i < best.ends.length; i++) {
      out.push(words.slice(prev, best.ends[i]).join(" "))
      prev = best.ends[i]
    }
    return out.join("\n")
  }

  private applyState(): void {
    if (this.labelText) this.labelText.text = this.labelFor()
    if (this.bodyText) this.bodyText.text = this.displayStepText()
    if (this.hintText) this.hintText.text = this.hintFor()
    if (this.timedTag) this.timedTag.enabled = this.timed
    if (this.content && this.visible) this.content.enabled = true
  }

  /** Restore un-hovered border color + frame scale so a later show never starts brightened. */
  private resetHoverVisuals(): void {
    this.appliedHoverT = 0
    const orange = this.orangeColor ? this.orangeColor : CC_COLORS.orange
    for (let i = 0; i < this.borderDots.length; i++) this.borderDots[i].backgroundColor = orange
    if (this.frame) this.frame.getTransform().setLocalScale(vec3.one())
  }

  // ---------- Interaction ----------
  private bindInteractions(): void {
    if (this.bound) return
    if (!this.interactable || !this.interactable.onTriggerEnd) return
    this.bound = true
    this.interactable.onTriggerEnd.add(() => this.onPinched())
    if (this.interactable.onHoverEnter) this.interactable.onHoverEnter.add(() => (this.hovered = true))
    if (this.interactable.onHoverExit) this.interactable.onHoverExit.add(() => (this.hovered = false))
  }

  private onPinched(): void {
    if (!this.visible) return
    const now = getTime()
    if (now - this.lastTrigger < DEBOUNCE_SEC) return
    this.lastTrigger = now
    this.nextEvt.invoke()
  }

  // ---------- Animation ----------
  private onUpdate(): void {
    if (!this.built || !this.content) return
    const dt = getDeltaTime()

    // Fade
    const target = this.visible ? 1 : 0
    if (this.opacity !== target) {
      if (!this.vis) {
        this.opacity = target
      } else {
        const step = dt / pos(this.fadeSec, DEF_FADE)
        this.opacity = target > this.opacity ? Math.min(1, this.opacity + step) : Math.max(0, this.opacity - step)
        this.vis.setOpacity(this.opacity)
      }
      if (this.opacity <= 0 && !this.visible) {
        this.content.enabled = false
        this.resetHoverVisuals()
      }
    }

    // Hover (only while fully shown, so recolors never fight the fade)
    if (!this.visible || this.opacity < 1) return
    const hTarget = this.hovered ? 1 : 0
    if (this.hoverT !== hTarget) {
      const s = dt * HOVER_SPEED
      this.hoverT = hTarget > this.hoverT ? Math.min(1, this.hoverT + s) : Math.max(0, this.hoverT - s)
    }
    if (this.hoverT !== this.appliedHoverT) {
      this.appliedHoverT = this.hoverT
      const orange = this.orangeColor ? this.orangeColor : CC_COLORS.orange
      const k = Math.min(1, Math.max(0, this.hoverBrighten)) * this.hoverT
      const c = new vec4(lerp(orange.x, 1, k), lerp(orange.y, 1, k), lerp(orange.z, 1, k), orange.w)
      for (let i = 0; i < this.borderDots.length; i++) this.borderDots[i].backgroundColor = c
      const sc = lerp(1, pos(this.hoverScale, DEF_HOVER_SCALE), this.hoverT)
      if (this.frame) this.frame.getTransform().setLocalScale(new vec3(sc, sc, 1))
    }
  }
}
