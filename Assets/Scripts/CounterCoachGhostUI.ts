/**
 * CounterCoachGhostUI — passive placement ghost on GhostOutlineRoot.
 *
 * Renders a 44.5 x 19 cm dashed outline with a faint fill, a centered prompt card
 * (pixel hand + "PINCH TO PLACE YOUR COACH" + sub prompt) and an orange dotted
 * lead line ending in a pixel crosshair below the outline. The whole outline is a
 * pinch target that reports intent through `onPlaceRequested`. Holds no domain
 * state: Main decides what a pinch means and calls showGhost / hideGhost.
 *
 * Public API: showGhost(), hideGhost(), isGhostVisible(), onPlaceRequested.
 * Starts VISIBLE.
 */
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {colorOr, numOr, strOr} from "./UIKitHelpers"
import {Interactable} from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {RoundedRectangle, RoundedRectBlendMode} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {VisibilityGroup} from "UIKit.lspkg/Scripts/Utility/VisibilityGroup"
import {FlexAlign, FlexDirection, FlexJustify} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {
  CC_COLORS,
  CC_FONT_PATHS,
  PixelRun,
  Z_BACKING,
  Z_CONTENT,
  Z_INNER,
  ensureCanvas,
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

// ---------- Fixed geometry (cm) ----------
const OUTER_W = 45.4 // design pass 2: 8.5 + 1.2 + 26 + 1.2 + 8.5
const OUTER_H = 19
const CARD_W = 26
const CARD_H = 10
const CARD_BORDER = 0.15
const HIT_DEPTH = 1.5
const LEAD_TOP_GAP = 0.4 // gap between outline bottom and first lead dot
const LEAD_DOT = 0.16
const LEAD_GAP = 0.33
const HAND_CELL = 0.24 // 9 rows x 0.24 = 2.16 cm tall glyph
const CROSS_CELL = 0.18
const DEBOUNCE_SEC = 0.35

const DEF_DASH_LEN = 0.7
const DEF_DASH_GAP = 0.45
const DEF_DASH_THICK = 0.14
const DEF_FADE = 0.3
const DEF_TITLE_SIZE = 50 // Silkscreen Bold: cap ~0.8 cm; 25 chars x 0.9 cm = 22.5 cm <= 24 cm usable
const DEF_SUB_SIZE = 60 // Pixelify SemiBold: cap ~0.9 cm; 33 chars x 0.0117 x 60 = 23.2 cm <= 24 cm usable
const CARD_PAD_X = 1 // per side -> usable text width CARD_W - 2 = 24 cm
const TITLE_BOX_H = 1.7 // ~1.25 em line at size 50
const SUB_BOX_H = 2.1 // ~1.25 em line at size 63
const CARD_GAP = 0.5
const DEF_LEAD_LEN = 8

const HAND_ROWS = [
  "...oo....",
  "...oo....",
  "...oooo..",
  "...oooooo",
  "o.ooooooo",
  "ooooooooo",
  ".oooooooo",
  "..oooooo.",
  "...ooooo."
]

const CROSS_ROWS = [
  "...o...",
  "...o...",
  ".......",
  "oo...oo",
  ".......",
  "...o...",
  "...o..."
]

@component
export class CounterCoachGhostUI extends BaseScriptComponent {
  @input
  @hint("Main prompt (orange Silkscreen Bold)")
  prompt: string = "PINCH TO PLACE YOUR COACH"

  @input
  @hint("Sub prompt (white Pixelify)")
  subPrompt: string = "Look at your counter, then pinch."

  @input
  @widget(new ColorWidget())
  @hint("Dashed outline color (light grey ~70%)")
  outlineColor: vec4 = new vec4(0.847, 0.847, 0.871, 0.7)

  @input
  @widget(new ColorWidget())
  @hint("Dash color while hovered")
  hoverColor: vec4 = new vec4(1, 1, 1, 1)

  @input
  @widget(new ColorWidget())
  @hint("Accent (hand glyph, title, lead line, crosshair)")
  accentColor: vec4 = new vec4(1, 0.624, 0.11, 1)

  @input
  @widget(new ColorWidget())
  @hint("Sub prompt text color")
  textColor: vec4 = new vec4(1, 1, 1, 1)

  @input
  @hint("Dash length (cm)")
  dashLengthCm: number = DEF_DASH_LEN

  @input
  @hint("Gap between dashes (cm)")
  dashGapCm: number = DEF_DASH_GAP

  @input
  @hint("Dash stroke thickness (cm)")
  dashThicknessCm: number = DEF_DASH_THICK

  @input
  @hint("Fade duration for show/hide (s)")
  fadeSec: number = DEF_FADE

  @input
  @hint("Title font size (Text.size units, not cm)")
  titleSize: number = DEF_TITLE_SIZE

  @input
  @hint("Sub prompt font size (Text.size units, not cm)")
  subSize: number = DEF_SUB_SIZE

  @input
  @hint("Dotted lead line length below the outline (cm)")
  leadLineCm: number = DEF_LEAD_LEN

  @input
  @allowUndefined
  @hint("Optional title font override (default Silkscreen Bold)")
  fontTitle: Font

  @input
  @allowUndefined
  @hint("Optional sub prompt font override (default Pixelify Sans)")
  fontSub: Font

  // ---------- Events ----------
  private placeEvt = new Event<void>()
  public readonly onPlaceRequested: PublicApi<void> = this.placeEvt.publicApi()

  // ---------- State ----------
  private built = false
  private bound = false
  private visible = true
  private opacity = 1
  private hovered = false
  private dashesHot = false
  private lastTriggerTime = -100

  // ---------- Scene refs ----------
  private content: SceneObject | null = null
  private group: VisibilityGroup | null = null
  private interactable: Interactable | null = null
  private dashRects: RoundedRectangle[] = []

  // ---------- Public API ----------
  public showGhost(): void {
    this.visible = true
    if (this.built) this.applyState()
  }

  public hideGhost(): void {
    this.visible = false
    if (this.built) this.applyState()
  }

  public isGhostVisible(): boolean {
    return this.visible
  }

  // ---------- Lifecycle ----------
  /** Serialized-unset @inputs arrive as 0 / (0,0,0,0) / "": restore the authored defaults. */
  private sanitizeInputs(): void {
    this.prompt = strOr(this.prompt, "PINCH TO PLACE YOUR COACH")
    this.subPrompt = strOr(this.subPrompt, "Look at your counter, then pinch.")
    this.outlineColor = colorOr(this.outlineColor, new vec4(0.847, 0.847, 0.871, 0.7))
    this.hoverColor = colorOr(this.hoverColor, new vec4(1, 1, 1, 1))
    this.accentColor = colorOr(this.accentColor, new vec4(1, 0.624, 0.11, 1))
    this.textColor = colorOr(this.textColor, new vec4(1, 1, 1, 1))
    this.dashLengthCm = numOr(this.dashLengthCm, DEF_DASH_LEN)
    this.dashGapCm = numOr(this.dashGapCm, DEF_DASH_GAP)
    this.dashThicknessCm = numOr(this.dashThicknessCm, DEF_DASH_THICK)
    this.fadeSec = numOr(this.fadeSec, DEF_FADE)
    this.titleSize = numOr(this.titleSize, DEF_TITLE_SIZE)
    this.subSize = numOr(this.subSize, DEF_SUB_SIZE)
    this.leadLineCm = numOr(this.leadLineCm, DEF_LEAD_LEN)
  }

  onAwake(): void {
    this.sanitizeInputs()
    this.ensureBuilt()
    this.createEvent("OnStartEvent").bind(() => this.bindInteractions())
    this.createEvent("UpdateEvent").bind(() => this.tick())
  }

  private ensureBuilt(): void {
    if (this.built) return
    this.built = true
    this.build()
    this.applyState()
  }

  private num(v: number, def: number): number {
    return v !== undefined && v !== null && v > 0 ? v : def
  }

  private build(): void {
    const root = this.getSceneObject()
    ensureCanvas(root, OUTER_W, OUTER_H)

    const content = makeChild("Content", root)
    this.content = content

    // Backing: faint fill over the whole placement footprint.
    const fillSo = makeChild("GhostFill", content, Z_BACKING)
    this.normal(makeRect(fillSo, OUTER_W, OUTER_H, {fill: withAlpha(CC_COLORS.panelFill, 0.5)}))

    // Content layer: dashed frame + centered prompt card (non-overlapping).
    this.buildDashFrame(makeChild("DashFrame", content, Z_CONTENT))
    this.buildCard(makeChild("CardLayer", content, Z_CONTENT))

    // Free-standing lead line + crosshair hanging below the outline.
    this.buildLead(content)

    // Whole 44.5 x 19 outline is the pinch target (on Content so hiding disables it).
    this.interactable = makeHitArea(content, OUTER_W, OUTER_H, HIT_DEPTH)

    this.group = new VisibilityGroup(content)
    this.group.refresh()
    this.group.setOpacity(this.opacity)
    print("[CounterCoachGhostUI] built")
  }

  private buildDashFrame(frameSo: SceneObject): void {
    const dash = this.num(this.dashLengthCm, DEF_DASH_LEN)
    const gap = this.num(this.dashGapCm, DEF_DASH_GAP)
    const t = this.num(this.dashThicknessCm, DEF_DASH_THICK)
    const color = this.outlineColor

    const frame = makeFlex(frameSo, {
      direction: FlexDirection.Column,
      width: OUTER_W,
      height: OUTER_H,
      justify: FlexJustify.SpaceBetween,
      align: FlexAlign.Center,
      gap: 0
    })

    const top = this.makeDashLine(frameSo, "DashTop", OUTER_W, dash, gap, t, color, false)
    makeItem(top.so, {w: OUTER_W, h: t})

    const midH = OUTER_H - 2 * t
    const midSo = makeChild("DashMid", frameSo)
    makeItem(midSo, {w: OUTER_W, h: midH})
    const mid = makeFlex(midSo, {
      direction: FlexDirection.Row,
      width: OUTER_W,
      height: midH,
      justify: FlexJustify.SpaceBetween,
      align: FlexAlign.Center,
      gap: 0
    })
    const left = this.makeDashLine(midSo, "DashLeft", midH, dash, gap, t, color, true)
    makeItem(left.so, {w: t, h: midH})
    const right = this.makeDashLine(midSo, "DashRight", midH, dash, gap, t, color, true)
    makeItem(right.so, {w: t, h: midH})
    mid.refreshChildren()

    const bottom = this.makeDashLine(frameSo, "DashBottom", OUTER_W, dash, gap, t, color, false)
    makeItem(bottom.so, {w: OUTER_W, h: t})

    frame.refreshChildren()
  }

  /** A centered row/column of dash rectangles filling `span` cm. */
  private makeDashLine(
    parent: SceneObject,
    name: string,
    span: number,
    dash: number,
    gap: number,
    t: number,
    color: vec4,
    vertical: boolean
  ): {so: SceneObject} {
    const so = makeChild(name, parent)
    const count = Math.max(1, Math.floor((span + gap) / (dash + gap)))
    const line = makeFlex(so, {
      direction: vertical ? FlexDirection.Column : FlexDirection.Row,
      width: vertical ? t : span,
      height: vertical ? span : t,
      justify: FlexJustify.Center,
      align: FlexAlign.Center,
      gap: gap
    })
    for (let i = 0; i < count; i++) {
      const d = makeChild(name + "_" + i, so)
      const w = vertical ? t : dash
      const h = vertical ? dash : t
      makeItem(d, {w: w, h: h})
      const r = makeRect(d, w, h, {fill: color})
      this.normal(r)
      this.dashRects.push(r)
    }
    line.refreshChildren()
    return {so: so}
  }

  private buildCard(layerSo: SceneObject): void {
    const layer = makeFlex(layerSo, {
      direction: FlexDirection.Column,
      width: OUTER_W,
      height: OUTER_H,
      justify: FlexJustify.Center,
      align: FlexAlign.Center,
      gap: 0
    })

    const cardSo = makeChild("PromptCard", layerSo)
    makeItem(cardSo, {w: CARD_W, h: CARD_H})
    this.normal(makeRect(cardSo, CARD_W, CARD_H, {fill: CC_COLORS.panelFill, border: CC_COLORS.white, borderSize: CARD_BORDER}))

    // Card contents sit one layer above the card surface (absolute Z_INNER).
    const innerSo = makeChild("CardInner", cardSo, Z_INNER - Z_CONTENT)
    const inner = makeFlex(innerSo, {
      direction: FlexDirection.Column,
      width: CARD_W,
      height: CARD_H,
      justify: FlexJustify.Center,
      align: FlexAlign.Center,
      gap: CARD_GAP
    })

    const handRuns: PixelRun[] = []
    const hand = makePixelGlyph(innerSo, "HandGlyph", HAND_ROWS, HAND_CELL, {o: this.accentColor}, handRuns)
    handRuns.forEach((r) => this.normal(r.rect))
    makeItem(hand, {w: HAND_ROWS[0].length * HAND_CELL, h: HAND_ROWS.length * HAND_CELL})

    const titleFont = this.fontTitle ? this.fontTitle : tryRequireAsset<Font>(CC_FONT_PATHS.silkscreenBold)
    const subFont = this.fontSub ? this.fontSub : tryRequireAsset<Font>(CC_FONT_PATHS.pixelify)

    const titleSo = makeChild("Title", innerSo)
    makeItem(titleSo, {w: CARD_W - 2 * CARD_PAD_X, h: TITLE_BOX_H})
    makeText(titleSo, this.prompt, {
      size: this.num(this.titleSize, DEF_TITLE_SIZE),
      color: this.accentColor,
      font: titleFont,
      align: HorizontalAlignment.Center,
      valign: VerticalAlignment.Center,
      wrap: false
    })

    const subSo = makeChild("SubPrompt", innerSo)
    makeItem(subSo, {w: CARD_W - 2 * CARD_PAD_X, h: SUB_BOX_H})
    makeText(subSo, this.subPrompt, {
      size: this.num(this.subSize, DEF_SUB_SIZE),
      color: this.textColor,
      font: subFont,
      align: HorizontalAlignment.Center,
      valign: VerticalAlignment.Center,
      wrap: false
    })

    inner.refreshChildren()
    layer.refreshChildren()
  }

  private buildLead(content: SceneObject): void {
    const leadLen = this.num(this.leadLineCm, DEF_LEAD_LEN)
    const count = Math.max(2, Math.floor((leadLen + LEAD_GAP) / (LEAD_DOT + LEAD_GAP)))
    const crossW = CROSS_ROWS[0].length * CROSS_CELL
    const crossH = CROSS_ROWS.length * CROSS_CELL
    const dotsLen = count * (LEAD_DOT + LEAD_GAP) - LEAD_GAP
    const colH = dotsLen + LEAD_GAP + crossH

    // One local Y offset: top of the column sits LEAD_TOP_GAP below the outline.
    const leadSo = makeChild("LeadLine", content)
    leadSo.getTransform().setLocalPosition(new vec3(0, -OUTER_H / 2 - LEAD_TOP_GAP - colH / 2, Z_CONTENT))
    const col = makeFlex(leadSo, {
      direction: FlexDirection.Column,
      width: crossW,
      height: colH,
      justify: FlexJustify.Start,
      align: FlexAlign.Center,
      gap: LEAD_GAP
    })

    const dots = makeDots(leadSo, "LeadDots", count, LEAD_DOT, LEAD_GAP, this.accentColor, true)
    dots.dots.forEach((d) => this.normal(d))
    makeItem(dots.root, {w: LEAD_DOT, h: dots.length})

    const crossRuns: PixelRun[] = []
    const cross = makePixelGlyph(leadSo, "Crosshair", CROSS_ROWS, CROSS_CELL, {o: this.accentColor}, crossRuns)
    crossRuns.forEach((r) => this.normal(r.rect))
    makeItem(cross, {w: crossW, h: crossH})

    col.refreshChildren()
  }

  /** Translucent blending so panel alpha is honored and VisibilityGroup can fade it. */
  private normal(r: RoundedRectangle): void {
    if (r) r.blendMode = RoundedRectBlendMode.Normal
  }

  // ---------- Interaction ----------
  private bindInteractions(): void {
    if (this.bound) return
    if (!this.interactable || !this.interactable.onTriggerEnd) return
    this.bound = true
    this.interactable.onTriggerEnd.add(() => this.onTrigger())
    if (this.interactable.onHoverEnter) {
      this.interactable.onHoverEnter.add(() => {
        this.hovered = true
        this.updateDashTint()
      })
    }
    if (this.interactable.onHoverExit) {
      this.interactable.onHoverExit.add(() => {
        this.hovered = false
        this.updateDashTint()
      })
    }
  }

  private onTrigger(): void {
    if (!this.visible) return
    const now = getTime()
    if (now - this.lastTriggerTime < DEBOUNCE_SEC) return
    this.lastTriggerTime = now
    this.placeEvt.invoke()
  }

  /**
   * Dash tint changes only while fully opaque (the VisibilityGroup replays the
   * RGB captured at discovery, so we rebaseline with refresh() after a recolor).
   */
  private updateDashTint(): void {
    const wantHot = this.hovered && this.visible
    if (wantHot === this.dashesHot) return
    if (this.opacity < 1) return
    this.dashesHot = wantHot
    const c = wantHot ? this.hoverColor : this.outlineColor
    for (let i = 0; i < this.dashRects.length; i++) {
      this.dashRects[i].backgroundColor = c
    }
    if (this.group) this.group.refresh()
  }

  // ---------- State application / animation ----------
  private applyState(): void {
    if (!this.content) return
    if (this.visible) {
      this.content.enabled = true
    } else {
      this.hovered = false
      this.updateDashTint() // restore resting dash color before fading
      if (this.opacity <= 0) this.content.enabled = false
    }
  }

  private tick(): void {
    if (!this.built || !this.content) return
    const target = this.visible ? 1 : 0
    if (this.opacity === target) return
    const fade = this.num(this.fadeSec, DEF_FADE)
    const step = getDeltaTime() / fade
    this.opacity = target > this.opacity ? Math.min(1, this.opacity + step) : Math.max(0, this.opacity - step)
    if (this.group) this.group.setOpacity(this.opacity)
    if (this.opacity <= 0 && !this.visible) {
      this.content.enabled = false
    } else if (this.opacity >= 1 && this.visible) {
      this.updateDashTint() // apply a hover that started mid fade-in
    }
  }
}
