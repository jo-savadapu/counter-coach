# Counter Coach - answers for the plan-lens interview

Source: Brief.docx (the learner's own build brief). Items marked SUGGESTION are not in Brief.docx; the learner decides them during the interview.

## 1. The idea
Counter Coach is an AR Lens for SPECS that puts recipe steps right where you cook, so your hands stay in the food and your eyes stay on the pan.
- Who: home cooks, especially beginners, following a recipe.
- Problem: messy hands can't touch a phone, cooks lose their place, and they look away from the pan at the wrong moment.

## 2. The spatial moment
I'm standing at the counter with egg on my hands, butter melting in the pan. Right above the counter I see which step I'm on, how far through the recipe I am, and a tomato timer counting down the pan heating. When it's time to move on I pinch, without touching anything or looking away from the pan.
- Uses: draws in the world (coach sits above the counter, world-locked) and leaves your body free (pinch only, eyes stay up, 0 phone taps).
- Worse on a phone: you have to wipe your hands, unlock it, find your place, and look away from the pan.

## 3. Product or overlay
- Overlay on real cooking. It does not sense the stove, pan or ingredients (automatic detection is out of scope).
- The recipe is hard-coded. Timers start automatically when a timed step begins.
- SUGGESTION: the preview has no real counter, so show a simple virtual countertop with a pan under the coach, so the video reads as cooking.

## 4. Where things live
All three elements are ONE cluster anchored in the world above the counter (world-locked, NOT head-locked). Left to right, top-aligned:
- Progress bar: top-left.
- Step card: center (the main focus).
- Stove timer: top-right, ONLY visible on timed steps. Its space stays empty otherwise so the layout doesn't jump.
- SUGGESTION (default numbers from SPECS guidance): cluster about 70 cm in front of the user, a little below eye level, just above the pan. Whole cluster about 60 cm wide; step card about 30 x 18 cm; step text readable from arm's length.

## 5. Hands
Pinch only: pinch to place, pinch to advance, pinch to close. No voice (voice is out of scope).

## 6. When things show
- Place: a dashed ghost outline above the counter and the prompt "PINCH TO PLACE YOUR COACH". One pinch anchors the cluster.
- Step card and progress bar: visible from placement until the coach is closed.
- Stove timer: fades in when a timed step starts (step 2: 60 s, step 3: 30 s), and fades out on untimed steps.
- Last 10 seconds: readout and outline turn chili red, status "ALMOST!".
- Done: dial turns lime, readout "DONE", status "PINCH > NEXT", gentle pulse.
- Recipe Complete card replaces the step card at the end; "PINCH > CLOSE COACH" hides everything.

## 7. Done criteria (all checkable in the preview)
1. Pinching the ghost outline places the coach cluster above the counter, and it stays put when I walk around it.
2. Each pinch advances the step card through all 5 steps, and the progress bar shows lime for done, orange for current and outline for to do.
3. On step 2 the stove timer appears and counts down from 60 s; at 10 s left it turns chili red with "ALMOST!"; at 0 it turns lime with "DONE" and "PINCH > NEXT".
4. On untimed steps (1, 4, 5) the timer is hidden and the layout doesn't shift.
5. Pinching on step 5 ("PINCH > FINISH") shows the Recipe Complete card with all 5 blocks lime, and pinching again closes the coach.

## Recipe data (hard-coded): Scrambled Eggs
1. "Crack 3 eggs into a bowl, add a pinch of salt and whisk."  timer: none
2. "Heat the pan on low with a small knob of butter."  timer: 60 seconds
3. "Pour in the eggs and let them sit. No stirring yet!"  timer: 30 seconds
4. "Gently push the eggs from the edges to the center."  timer: none
5. "Take the pan off the heat and serve. Enjoy!"  timer: none

## Visual spec
Style: pixel-art HUD.
Colors:
- Panel background: #1C1C1E at 95% opacity, 2px outline #FAFAFA
- Text: #FAFAFA
- Current step / highlights: #FF9F1C (orange)
- Done / actions: #C5E063 (lime)
- Heat / urgency: #FF4F5A (chili red)
Fonts (pixel style):
- Step text: Pixelify Sans (large, readable from arm's length)
- Word labels: Silkscreen
- Anything with NUMBERS: Press Start 2P (other pixel fonts make 4 and 5 unreadable)
- If these fonts aren't available in Lens Studio, use the closest pixel font, or a clean bold sans-serif.

Step card:
- Top: small pixel egg icon + "STEP 2 OF 5" in orange
- Top right: "TIMED" tag with a red outline, only on timed steps
- Middle: step text, large, white
- Bottom: hint "PINCH > NEXT STEP" in lime (last step: "PINCH > FINISH")
- Orange dotted pixel border around the card

Progress bar:
- Title "SCRAMBLED EGGS" with a small red pixel heart
- 5 blocks: lime = done, orange = current, outline only = to do
- Below: "STEP 2/5" (orange) and "1 DONE" (dim white)

Stove timer:
- Pixel tomato dial (red circle, small green stem on top). An orange wedge shows the time left and shrinks clockwise.
- Big readout beside it ("45s"), label "STOVE TIMER", status line ("PAN HEATING")
- Starts automatically when a timed step begins

Recipe Complete: card with three pixel stars, "RECIPE COMPLETE!", "Scrambled eggs, done. Enjoy!", "5 STEPS . 2 TIMERS . 0 PHONE TAPS", a lime dotted border, all 5 progress blocks lime, and "PINCH > CLOSE COACH".

Motion: simple and steppy. Fade elements in and out, a small pop when a progress block fills, a gentle pulse when the timer finishes. Nothing flashing.

## Out of scope (next steps for the video)
Voice control, automatic stove or ingredient detection, loading any recipe from a link or app, multiple recipes, automatic light/dark adaptation.

## Risks and open questions
- The SPECS display is additive: black renders as transparent, and the preview simulates this. The #1C1C1E panels will look see-through on glasses; the light outlines, borders and text carry the UI. Decision for the learner: keep dark panels as designed, or rely on outlines and bright text only.
- Fonts: Pixelify Sans, Silkscreen and Press Start 2P may need importing as font assets; fallback is the closest pixel font or a bold sans-serif.

## Build order (one slice at a time, commit after each)
1. Step card that shows the recipe steps and advances on pinch.
2. Progress bar that updates with each step.
3. Stove timer on timed steps (running, last 10 seconds, done states).
4. Placement: pinch to anchor the cluster above the counter.
5. Recipe Complete screen.
If time runs short: skip Slice 4 (start already placed), then Slice 5.
