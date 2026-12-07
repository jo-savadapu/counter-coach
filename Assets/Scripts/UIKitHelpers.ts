// UIKitHelpers.ts — project-local composition helpers for the Counter Coach UI modules.
// Authored for UIKit 4.0.1 / InteractionKit (installed) / Lens Studio 5.25.1 from
// references/uikit-4.0.md + the installed declarations (the checked-in snapshot targets
// UIKit 4.0.0 and was NOT copied). Non-component module: no @component here.

import {RoundedRectangle, RoundedRectBlendMode} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {FlexLayout} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexItem} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexAlign, FlexDirection, FlexJustify} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {CanvasController} from "UIKit.lspkg/Scripts/Utility/CanvasController"
import {createChildSceneObjectWithParentLayer} from "UIKit.lspkg/Scripts/Utility/SceneUtilities"
import {Interactable} from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"

// ---------- Palette (additive display: no dark fills, light text) ----------
export function hex(h: string, a: number = 1): vec4 {
  const s = h.replace("#", "")
  const r = parseInt(s.substring(0, 2), 16) / 255
  const g = parseInt(s.substring(2, 4), 16) / 255
  const b = parseInt(s.substring(4, 6), 16) / 255
  return new vec4(r, g, b, a)
}

export const CC_COLORS = {
  panelFill: hex("#3A3A44", 0.6),
  white: hex("#FFFFFF"),
  dimWhite: hex("#FFFFFF", 0.85),
  lightGrey: hex("#D8D8DE"),
  orange: hex("#FF9F1C"),
  lime: hex("#C5E063"),
  red: hex("#FF4F5A"),
  green: hex("#6CCB5F"),
  clear: new vec4(0, 0, 0, 0)
}

// ---------- Depth (rule 2): one absolute +Z per stacked coplanar layer ----------
export const Z_BACKING = 0
export const Z_CONTENT = 0.1
export const Z_INNER = 0.2
export const Z_TOP = 0.3

// ---------- Typography (Text.size is a font number, not cm; rule 5) ----------
// Starting values for ~70 cm viewing; modules expose them as @input settings.
export const CC_TEXT = {
  stepBody: 46, // Pixelify Sans, target ~1.8 cm glyphs
  label: 26, // Silkscreen, target ~1 cm
  number: 26, // Press Start 2P small numbers ("STEP 2/5")
  readout: 52 // Press Start 2P timer readout, target ~2.5 cm
}

export const CC_FONT_PATHS = {
  pixelify: "../fonts/Pixelify_Sans,Press_Start_2P,Silkscreen/Pixelify_Sans/static/PixelifySans-SemiBold.ttf",
  pixelifyBold: "../fonts/Pixelify_Sans,Press_Start_2P,Silkscreen/Pixelify_Sans/static/PixelifySans-SemiBold.ttf",
  silkscreenBold: "../fonts/Pixelify_Sans,Press_Start_2P,Silkscreen/Silkscreen/Silkscreen-Bold.ttf",
  silkscreen: "../fonts/Pixelify_Sans,Press_Start_2P,Silkscreen/Silkscreen/Silkscreen-Regular.ttf",
  pressStart: "../fonts/Pixelify_Sans,Press_Start_2P,Silkscreen/Press_Start_2P/PressStart2P-Regular.ttf"
}

/** Safe asset load — call ONLY from a lifecycle method, never at module top level. */
export function tryRequireAsset<T>(path: string): T | null {
  try {
    const a = requireAsset(path) as T
    return a ? a : null
  } catch (e) {
    print("[UIKitHelpers] asset not found: " + path)
    return null
  }
}

// ---------- Scene composition ----------
export function makeChild(name: string, parent: SceneObject, z: number = 0): SceneObject {
  const so = createChildSceneObjectWithParentLayer(name, parent)
  if (z !== 0) {
    so.getTransform().setLocalPosition(new vec3(0, 0, z))
  }
  return so
}

/** Canvas on a screen root (rule 2). Size = the root's outer extent in cm. */
export function ensureCanvas(root: SceneObject, w: number, h: number): CanvasController {
  const cc = new CanvasController(root)
  cc.ensure(new vec2(w, h))
  return cc
}

export type RectOpts = {
  fill?: vec4
  border?: vec4
  borderSize?: number
  cornerRadius?: number
  texture?: Texture
}

/** UIKit RoundedRectangle surface (pixel-art: cornerRadius 0 by default). */
export function makeRect(so: SceneObject, w: number, h: number, o: RectOpts = {}): RoundedRectangle {
  const r = so.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
  r.blendMode = RoundedRectBlendMode.Normal // alpha-aware: panelFill translucency + VisibilityGroup fades
  r.size = new vec2(w, h)
  r.cornerRadius = o.cornerRadius !== undefined ? o.cornerRadius : 0
  r.backgroundColor = o.fill ? o.fill : CC_COLORS.clear
  if (o.texture) {
    r.useTexture = true
    r.texture = o.texture
  }
  if (o.border) {
    r.border = true
    r.borderSize = o.borderSize !== undefined ? o.borderSize : 0.35
    r.borderColor = o.border
  }
  r.initialize()
  return r
}

export type TextOpts = {
  size: number
  color?: vec4
  font?: Font | null
  align?: HorizontalAlignment
  valign?: VerticalAlignment
  wrap?: boolean
}

export function makeText(so: SceneObject, content: string, o: TextOpts): Text {
  const t = so.createComponent("Component.Text") as Text
  if (o.font) {
    t.font = o.font
  }
  t.size = o.size
  t.text = content
  t.textFill.color = o.color ? o.color : CC_COLORS.white
  t.horizontalAlignment = o.align !== undefined ? o.align : HorizontalAlignment.Left
  t.verticalAlignment = o.valign !== undefined ? o.valign : VerticalAlignment.Center
  t.horizontalOverflow = o.wrap ? HorizontalOverflow.Wrap : HorizontalOverflow.Overflow
  t.verticalOverflow = VerticalOverflow.Overflow
  return t
}

export type FlexOpts = {
  direction: FlexDirection
  width?: number
  height?: number
  justify?: FlexJustify
  align?: FlexAlign
  gap?: number
  padding?: number
}

/** FlexLayout container (rule 1). Call layout.refreshChildren() after adding children. */
export function makeFlex(so: SceneObject, o: FlexOpts): FlexLayout {
  const f = so.createComponent(FlexLayout.getTypeName()) as FlexLayout
  f.direction = o.direction
  if (o.width !== undefined) f.width = o.width
  if (o.height !== undefined) f.height = o.height
  f.justifyContent = o.justify !== undefined ? o.justify : FlexJustify.Start
  f.alignItems = o.align !== undefined ? o.align : FlexAlign.Stretch
  if (o.gap !== undefined) f.gap = o.gap
  if (o.padding !== undefined) {
    f.paddingTop = o.padding
    f.paddingRight = o.padding
    f.paddingBottom = o.padding
    f.paddingLeft = o.padding
  }
  return f
}

export type ItemOpts = {
  w?: number
  h?: number
  grow?: number
  shrink?: number
}

/** FlexItem on a managed child. */
export function makeItem(so: SceneObject, o: ItemOpts = {}): FlexItem {
  const it = so.createComponent(FlexItem.getTypeName()) as FlexItem
  if (o.w !== undefined) it.overrideWidth = o.w
  if (o.h !== undefined) it.overrideHeight = o.h
  if (o.grow !== undefined) it.flexGrow = o.grow
  it.flexShrink = o.shrink !== undefined ? o.shrink : 0
  return it
}

/** Whole-surface pinch target: box collider + IK Interactable on `so`. */
export function makeHitArea(so: SceneObject, w: number, h: number, d: number = 1): Interactable {
  const col = so.createComponent("Physics.ColliderComponent") as ColliderComponent
  const box = Shape.createBoxShape()
  box.size = new vec3(w, h, d)
  col.shape = box
  col.fitVisual = false
  return so.createComponent(Interactable.getTypeName()) as Interactable
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function withAlpha(c: vec4, a: number): vec4 {
  return new vec4(c.x, c.y, c.z, c.w * a)
}

// ---------- Pixel art ----------
/**
 * Builds a pixel glyph from ASCII rows (Flex column of Flex rows; each horizontal run of the
 * same char becomes ONE RoundedRectangle, '.' / ' ' = transparent spacer). `palette` maps
 * chars to colors. Returns the glyph root (size cols*cell x rows*cell) — give it a FlexItem
 * with that size in the parent layout. `cells` (optional out-param) collects every colored
 * run as {char, rect} so callers can recolor runs later (e.g. a dial wedge).
 */
export type PixelRun = {char: string; rect: RoundedRectangle; row: number; col: number; len: number}
export function makePixelGlyph(
  parent: SceneObject,
  name: string,
  rows: string[],
  cell: number,
  palette: {[ch: string]: vec4},
  cells?: PixelRun[]
): SceneObject {
  const cols = rows.reduce((m, r) => Math.max(m, r.length), 0)
  const root = makeChild(name, parent)
  const col = makeFlex(root, {
    direction: FlexDirection.Column,
    width: cols * cell,
    height: rows.length * cell,
    justify: FlexJustify.Start,
    align: FlexAlign.Start,
    gap: 0
  })
  for (let r = 0; r < rows.length; r++) {
    const rowSo = makeChild(name + "_r" + r, root)
    makeItem(rowSo, {w: cols * cell, h: cell})
    const row = makeFlex(rowSo, {
      direction: FlexDirection.Row,
      width: cols * cell,
      height: cell,
      justify: FlexJustify.Start,
      align: FlexAlign.Stretch,
      gap: 0
    })
    const line = rows[r]
    let c = 0
    while (c < cols) {
      const ch = c < line.length ? line.charAt(c) : "."
      let len = 1
      while (c + len < cols && (c + len < line.length ? line.charAt(c + len) : ".") === ch) len++
      const runSo = makeChild(name + "_r" + r + "c" + c, rowSo)
      makeItem(runSo, {w: len * cell, h: cell})
      const color = palette[ch]
      if (color && ch !== "." && ch !== " ") {
        const rect = makeRect(runSo, len * cell, cell, {fill: color})
        if (cells) cells.push({char: ch, rect: rect, row: r, col: c, len: len})
      }
      c += len
    }
    row.refreshChildren()
  }
  col.refreshChildren()
  return root
}

/** A dotted line (Flex row/column of small squares). Returns its root; size along = count*(dot+gap)-gap. */
export function makeDots(
  parent: SceneObject,
  name: string,
  count: number,
  dot: number,
  gap: number,
  color: vec4,
  vertical: boolean
): {root: SceneObject; dots: RoundedRectangle[]; length: number} {
  const length = count * (dot + gap) - gap
  const root = makeChild(name, parent)
  const f = makeFlex(root, {
    direction: vertical ? FlexDirection.Column : FlexDirection.Row,
    width: vertical ? dot : length,
    height: vertical ? length : dot,
    justify: FlexJustify.Start,
    align: FlexAlign.Start,
    gap: gap
  })
  const dots: RoundedRectangle[] = []
  for (let i = 0; i < count; i++) {
    const d = makeChild(name + "_" + i, root)
    makeItem(d, {w: dot, h: dot})
    dots.push(makeRect(d, dot, dot, {fill: color}))
  }
  f.refreshChildren()
  return {root: root, dots: dots, length: length}
}

// ---------- @input fallbacks (serialized-unset inputs arrive as zero, not the TS initializer) ----------
/** Returns `def` when `v` is missing or all-zero (an unset serialized vec4 color). */
export function colorOr(v: vec4 | undefined | null, def: vec4): vec4 {
  if (!v || v.x + v.y + v.z + v.w === 0) return def
  return v
}
/** Returns `def` when `v` is missing, NaN or <= 0 (an unset serialized number). */
export function numOr(v: number | undefined | null, def: number): number {
  return v === undefined || v === null || isNaN(v) || v <= 0 ? def : v
}
/** Returns `def` when `v` is missing or empty. */
export function strOr(v: string | undefined | null, def: string): string {
  return v ? v : def
}

// ---------- Exclusive card slot (step card <-> recipe complete never co-visible) ----------
/** A card that can be forced off instantly (no fade) when another card claims the shared slot. */
export interface SlotCard {
  forceHideInstant(): void
}
let slotOwner: SlotCard | null = null
/** Call at the start of a card's show(): instantly hides whichever other card held the slot. */
export function claimCardSlot(card: SlotCard): void {
  if (slotOwner && slotOwner !== card) {
    const prev = slotOwner
    slotOwner = card
    prev.forceHideInstant()
    return
  }
  slotOwner = card
}
/** Call from a card's hide()/forceHideInstant(): frees the slot if this card holds it. */
export function releaseCardSlot(card: SlotCard): void {
  if (slotOwner === card) slotOwner = null
}

// ---------- Text-size calibration (measured in the Headless Preview, Dec 2026) ----------
// World-space Text: 1 em ~= 0.025 cm per Text.size unit. Cap heights: Pixelify Sans ~0.70 em,
// Silkscreen ~0.64 em, Press Start 2P ~0.875 em. Advance per char: Pixelify ~0.0115 cm/size,
// Silkscreen Bold ~0.018 cm/size, Press Start 2P = 1 em = 0.025 cm/size.
export const CC_EM_CM_PER_SIZE = 0.025
export function sizeForCap(capCm: number, capRatio: number): number {
  return Math.round(capCm / (CC_EM_CM_PER_SIZE * capRatio))
}
