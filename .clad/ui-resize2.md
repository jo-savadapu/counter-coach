# Counter Coach UI — design pass 2 (fix mode). Read after ui-doctrine.md (ui-resize.md is superseded where they conflict).

DESIGN ONLY. Keep every public method/event/getter, getBlockStates semantics, the exclusive slot, sanitizeInputs,
lazy build, fades, debounce. Text sizes stay code-authoritative (private fields, not @input). Edit only your file;
no MCP. The parent already applied (do not redo): white -> #FFFFFF, dim text alpha 0.85, panel fill #3A3A44 @ 0.6,
all word labels/status/tags -> Silkscreen Bold, CC_FONT_PATHS.pixelify -> PixelifySans-SemiBold.

## LIVE-MEASURED calibration (Headless Preview, cm per Text.size unit)
- Pixelify (Regular) cap 0.0148; advance 0.01115 per char (mixed text incl. spaces). SemiBold: assume advance 0.0117.
- Silkscreen Bold cap 0.0155; advance 0.0193 per char.
- Press Start 2P cap 0.0197; advance 0.022 per char (monospace).
- Line height ~1.25 em, em = 0.025 cm/size.

## Panel sizes (outer; origins at centre; top-aligned with the card top)
StepCard 26 x 18 | RecipeComplete 26 x 18 | Progress 8.5 x 12 | StoveTimer 8.5 x 17 | Ghost 45.4 x 19.
