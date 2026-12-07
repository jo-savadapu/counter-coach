# Counter Coach UI — RESIZE pass (fix mode). Read after .clad/ui-doctrine.md.

The user found the coach too small. You are EDITING an existing module (do not rewrite from scratch unless simpler).
KEEP UNCHANGED: every public API signature, the test getters, events, colours, fonts, reference look,
`sanitizeInputs()` (update its default values if you change initializers — the sanitize defaults must equal the
new initializers), lazy build, VisibilityGroup fades, debounce, Normal blend mode (now set inside makeRect).
Do not run MCP/recompile; the parent compiles + measures. Edit only your one file.

## Measured text calibration (Headless Preview)
World-space Text: 1 em ~= 0.025 cm per Text.size unit.
- Pixelify Sans: cap height 0.70 em -> size = capCm / 0.0175 ; average advance ~0.0115 cm per size unit per char.
- Silkscreen (Bold/Regular): cap 0.64 em -> size = capCm / 0.016 ; advance ~0.018 cm/size/char (Bold).
- Press Start 2P: cap 0.875 em -> size = capCm / 0.0219 ; advance = 0.025 cm/size/char (monospace).
Line height ~1.25 em. Always check widest string * advance <= available width; if not, wrap (enable wrap + fixed
FlexItem width/height) or shrink and say so in notes.

## Root sizes (outer, cm; root origin = panel centre; nothing may extend past the outer size except the
free-standing lead line/crosshair below a card)
| Root | W x H |
|---|---|
| StepCardRoot | 26 x 18 (dotted border included) |
| RecipeCompleteRoot | 26 x 18 (dotted border included) |
| ProgressBarRoot | 8.5 x 9.5 |
| StoveTimerRoot | 8.5 x 15 |
| GhostOutlineRoot | 44.5 x 19 |
Cluster: card centred x=0 top y=+9; progress x=-18, timer x=+18, y = 9 - h/2. Ghost centred on the cluster footprint.

## Exclusive slot (step card / recipe complete)
UIKitHelpers now exports `SlotCard { forceHideInstant(): void }`, `claimCardSlot(card)`, `releaseCardSlot(card)`.
StepCardUI and RecipeCompleteUI: `implements SlotCard`; add public `forceHideInstant(): void` (sets logical visible=false,
cancels any fade, opacity 0, Content disabled — safe before build); call `claimCardSlot(this)` at the start of show*()
and `releaseCardSlot(this)` in hide*()/forceHideInstant(). Result: the two cards are never co-visible, even mid-fade.
