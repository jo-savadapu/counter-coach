# Counter Coach UI doctrine (shared by all 5 module agents) — READ FULLY FIRST

## Versions / gate
- Lens Studio 5.25.1.26112106, UIKit 4.0.1 (package "UIKit", imports `UIKit.lspkg/Scripts/...`), InteractionKit installed (`InteractionKit.lspkg/...`), Motion 4.0.0.
- The skill's checked-in UIKitHelpers snapshot targets UIKit 4.0.0 -> NOT copied. Instead a project-local,
  compile-verified helper exists: `Assets/Scripts/UIKitHelpers.ts` (owned by the parent; READ it, never edit it).
  Use its exports: `hex, CC_COLORS, Z_BACKING/Z_CONTENT/Z_INNER/Z_TOP, CC_TEXT, CC_FONT_PATHS, tryRequireAsset,
  makeChild, ensureCanvas, makeRect, makeText, makeFlex, makeItem, makeHitArea, makePixelGlyph, makeDots, lerp, withAlpha`.
- Contract: skill `ls-clad:specs-build-ui` -> `references/uikit-4.0.md` (path:
  C:/Users/vaish/.claude/plugins/cache/ls-extensions/ls-clad/1.1.0/skills/specs-build-ui/references/uikit-4.0.md).
  Installed declarations (read-only): `Cache/TypeScript/Src/Packages/UIKit.lspkg/Scripts/...`, `Support/StudioLib.d.ts`.
  Do NOT load the skill again; this doc + helper carry what you need.
- Do NOT call RecompileTypeScriptTool / any MCP tool. The parent compiles the whole set. Self-check by reading.

## Visual source of truth
Reference PNGs (read the ones for your module): `Assets/Refrence design/Counter Coach - AR Reference View/`
"Flow 1  PLACE.png" (ghost), "Flow 2  STEP 1_ PREP.png", "Flow 3  STEP 2_ TIMER STARTS.png", "Flow 4  STEP 2_ TIMER DONE.png",
"Flow 5  STEP 3_ TIMER RUNNING.png", "Flow 6  STEP 3_ LAST 10 SECONDS.png", "Flow 7  STEP 4_ STIR.png", "Flow 8  STEP 5_ SERVE.png",
"Flow 9  RECIPE COMPLETE.png". (Note the double spaces in the filenames.) Scale in the PNGs: ~41.8 display px per cm.
Follow the reference for layout/colors/glyphs EXCEPT fills: additive display -> panel fill is `CC_COLORS.panelFill`
(#3A3A44 @ 40%), never opaque black. Outlines bright #FAFAFA, text light.

Palette: white #FAFAFA, orange #FF9F1C (current/highlight), lime #C5E063 (done/actions), chili red #FF4F5A (urgency),
dim white (#FAFAFA @55%) for secondary text. Hint "buttons" (e.g. "PINCH > NEXT STEP") = lime outline + lime fill @ ~18% + lime Silkscreen Bold text.

Fonts (load in onAwake with `tryRequireAsset<Font>(CC_FONT_PATHS.x)`, but prefer an `@input @allowUndefined` Font override if set):
- Pixelify Sans (body/step text) `pixelify` / `pixelifyBold`
- Silkscreen (word labels: "SCRAMBLED EGGS", "STOVE TIMER", "PAN HEATING", "PINCH > ...", "TIMED") `silkscreen` / `silkscreenBold`
- Press Start 2P (anything with numbers: "STEP 2 OF 5", "STEP 2/5", "1 DONE", "45s", "5 STEPS . 2 TIMERS . 0 PHONE TAPS") `pressStart`
If a font is null, keep the default font (do not fail).

Icons: `.clad/steps/icon.json` imported egg/favorite/timer (white) at Assets/Icons/<name>.png; "star" FAILED.
Decision: the reference glyphs (orange egg, red heart, stars, pixel hand, tomato dial) are colored pixel art -> build them
with `makePixelGlyph` (colored RoundedRectangle runs). Do NOT requireAsset any icon. (Text/pixel-glyph fallback is allowed.)

## Root sizes (outer extents, cm) — the root SceneObject is scene-authored by bootstrap; you build inside it
| Module | Root | Outer W x H |
|---|---|---|
| Ghost | GhostOutlineRoot | 44 x 9 (dashed outline) + inner prompt card 18.5 x 6.6 centered + dotted lead line + crosshair below |
| StepCard | StepCardRoot | 22 x 10 (orange dotted border incl.); inner white-outlined card 21 x 9 |
| Progress | ProgressBarRoot | 10 x 4.2 |
| StoveTimer | StoveTimerRoot | 10.5 x 6.2 |
| RecipeComplete | RecipeCompleteRoot | 22 x 12.4 (lime dotted border incl.); inner card 21 x 11.4 |
Root pivot = its center. Build so the visuals are centered on the root.

## Structure every module MUST follow
1. `@component export class <ClassName> extends BaseScriptComponent` at the exact path given. File name == class name.
2. Settings as `@input` with initializers + `@hint` (colors as `@input @widget(new ColorWidget()) x: vec4 = ...`, sizes, strings).
   Guard numeric inputs: if a serialized value arrives 0 where it must be >0, fall back to the default constant.
   Font overrides: `@input @allowUndefined fontX: Font`.
3. Events: `import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"`;
   `private placeEvt = new Event<void>(); public readonly onPlaceRequested: PublicApi<void> = this.placeEvt.publicApi()`
   (field initializers -> the event exists even before onAwake; Main may subscribe early). Invoke with `this.placeEvt.invoke()`.
4. Lifecycle / laziness (IMPORTANT): some roots start DISABLED (CoachCluster children, RecipeCompleteRoot), so onAwake may
   run late, and Main may call setters BEFORE onAwake. Therefore:
   - `private built = false`; `private ensureBuilt(): void { if (this.built) return; this.built = true; ...build... ; this.applyState() }`
   - `onAwake() { this.ensureBuilt(); this.createEvent("OnStartEvent").bind(() => this.bindInteractions()) ; UpdateEvent for animations }`
   - every public setter stores into private state fields, then `if (this.built) this.applyState()`.
   - show/hide methods store the desired visibility; `is*Visible()` returns the stored logical visibility (true during fade-in, false once hide was requested) — never throws, works before build.
   - Build in onAwake only (do NOT build from setters: the root may be disabled).
5. Hierarchy built at runtime UNDER the scene root (pipeline: bootstrap authors only the root):
   - `ensureCanvas(root, W, H)` on the root (rule 2).
   - ONE child `Content` (makeChild) that carries backing + all content; show/hide = `content.enabled` (rule 7) — the root and
     script stay enabled. Fades: animate opacity with UIKit `VisibilityGroup` (`UIKit.lspkg/Scripts/Utility/VisibilityGroup`,
     `new VisibilityGroup(contentSo)`, `.setOpacity(v)`; call `.refresh()` after build) over `fadeSec` (0.3) in an UpdateEvent,
     then disable Content at 0. If VisibilityGroup gives you trouble, toggle enabled instantly and note it.
   - Depth (rule 2): backing surfaces at z = Z_BACKING; the node that begins the content layer at Z_CONTENT (0.1);
     anything stacked on top of a content surface (fills inside outlines, text on a tag/button) at Z_INNER; set via
     `makeChild(name, parent, z)` once per stacked layer — Flex keeps Z; don't stagger per nesting level.
   - Layout = Flex only (rule 1): `makeFlex` on containers, `makeItem` on every managed child (w/h override for fixed
     boxes, grow:1 for fill). Call `layout.refreshChildren()` after adding children (bottom-up: inner rows first, then outer).
     Text children get a FlexItem too (native Text handler measures them); give wrapped body text a fixed `w` and `h`.
     Use FlexAlign.Stretch only when you want cross-axis fill; for fixed-size items set both w and h.
     Absolute localPosition is allowed ONLY for: the Z offsets above, and the free-standing dotted lead line / crosshair that
     hangs BELOW a card (outside the card's flex box) — position it with one local Y offset.
   - Borders: outline = `makeRect(so, w, h, {fill, border: CC_COLORS.white, borderSize: 0.12})` (4 px ~ 0.1–0.15 cm).
     Dotted pixel borders (step card orange / recipe lime / ghost dashes) = `makeDots` rows (top/bottom) and columns (left/right)
     arranged in a Flex frame around the inner card (e.g. Column[topDots, Row[leftDots, innerCard, rightDots], bottomDots] with
     SpaceBetween), plus slightly bigger corner squares for the step card. Dot ~0.16 cm, gap ~0.33 cm.
   - Text: `makeText(so, str, {size, color, font, align, valign, wrap})`. Text.size is a FONT number, not cm (rule 5). Start from
     CC_TEXT (stepBody 46, label 26, number 26, readout 52) and expose each as an @input; the parent verifies legibility in preview.
     Pixel fonts render wide: budget widths (Press Start 2P ~0.6 cm per char at size 26 — estimate, keep labels short).
6. Interaction (whole-surface pinch targets: Ghost, StepCard, RecipeComplete):
   - `this.interactable = makeHitArea(contentSo, W, H, 1.5)` in build (collider+IK Interactable on Content so hiding Content
     disables the target).
   - Subscribe in OnStartEvent (`bindInteractions`): `this.interactable.onTriggerEnd.add(() => { if (visible) evt.invoke() })`,
     hover: `onHoverEnter` / `onHoverExit` -> brighten border (e.g. dots/outline color lerp to white / scale 1.03). Guard nulls
     (`if (!this.interactable || !this.interactable.onTriggerEnd) return`). If OnStartEvent already passed when built lazily,
     call bindInteractions right after building (use a `bound` flag; never a per-frame retry loop).
   - Debounce: ignore triggers within 0.35 s of the previous one and while hidden/fading out.
7. Motion: steppy & calm. Fades 0.3 s; pop = scale 1 -> popScale(1.15) -> 1 over ~0.25 s; pulse = scale 1 <-> 1.06 sine ~1.2 s.
   Animate in one UpdateEvent with `getDeltaTime()`; no tweens package needed. Nothing flashing.
8. Never touch other files. No `requireAsset` at module top level. No `print` spam (one init line `[<ClassName>] built` is fine).
9. Theme System3 only if you ever use a UIKit control (you shouldn't need Button here — the whole card is the target).

## Cluster layout (for context; bootstrap places roots) — local to CoachCluster, top edges aligned at y=+5
ProgressBarRoot (-16.9, 2.9, 0) | StepCardRoot (0, 0.45, 0) | RecipeCompleteRoot (0, -0.75, 0) | StoveTimerRoot (17.15, 1.9, 0)
GhostOutlineRoot: same world pose as CoachCluster, offset local (0, 0.5, 0).

## Return
Your final reply: one fenced JSON fragment
`{"path","class_name","public_methods":[...exact signatures...],"events":[...],"added_methods":[...],"settings":[...@input names],"notes":[...],"problems":[...]}`.
