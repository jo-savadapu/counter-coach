---
status: approved
---

# Design brief: Counter Coach

<!-- Filled in by plan-lens from the learner's interview. Use the learner's words. Mark any value they didn't choose as (default). -->

## The one spatial moment
I'm standing at the counter with egg on my hands, butter melting in the pan. Right above the pan I see which step I'm on, how far through the recipe I am, and a tomato timer counting down the pan heating. When the timer finishes, a soft chime comes from just above the pan. When I'm ready to move on, I pinch, without touching anything or looking away from the pan for more than a glance.

## Why it belongs on glasses
- Uses: **draws in the world** (the coach sits above the pan, world-locked) and **leaves your body free** (pinch only, eyes stay up, 0 phone taps).
- Why it's better than the phone or laptop version: on a phone you have to wipe your hands, unlock it, find your place, and look away from the pan at the wrong moment.

## Product or overlay
- Type: overlay on real cooking, aimed at home cooks (especially beginners) following a recipe.
- What the real version would sense: nothing. It doesn't detect the stove, pan or ingredients; the recipe is hard-coded and timers start automatically when a timed step begins.
- Stand-in for the preview: a simple virtual counter scene, **for the preview only**, standing in for the real kitchen (removed on real glasses):
  - Countertop at real height (about 90 cm), about 80 cm wide and 60 cm deep, in front of where the user starts.
  - One stove burner on it, with a frying pan (about 26 cm across) on the burner, directly under the coach.
  - Same chunky pixel-art style as the HUD, no realistic detail.
  - Light colors: light grey counter, bright outline on the pan (dark things turn see-through).
  - Keep it in its own clearly named scene object (e.g. `PreviewKitchen_StandIn`) so it's obvious and easy to remove.

## Where things live
- Where the user is looking during the main task: down at the pan, with a quick glance up to the coach just above it.
- **Coach cluster** (one group, world-locked, NOT head-locked): about 70 cm in front of the user, just above the pan, a little below eye level. Bottom edge about 15 cm above the pan, tilted to face the user's eyes (default). Total size about **44 cm wide x 26 cm tall**, so it fits inside the glasses' view (about 48 x 31 cm at 70 cm) with margin. Left to right, top-aligned:
  - **Progress bar**: left, about 9 cm wide.
  - **Step card**: center, about 24 cm wide x 18 cm tall. The biggest piece and the main focus.
  - **Stove timer**: right, about 9 cm wide. Visible only on timed steps; its slot stays empty otherwise so the layout never jumps.
  - Gaps between pieces: about 1 cm each (default).
- Text sized for 70 cm: step text about 1.8 cm tall, timer numbers about 2.5 cm, labels about 1 cm.
- **Ghost outline** (placement): appears at the same distance and size as the cluster, so the coach always starts fully in view.

## Hands and input
Pinch only, one hand. No dragging, no voice (hands are messy while cooking). In the preview a mouse click stands in for a pinch.
- **Place**: pinch the ghost outline to anchor the coach above the counter.
- **Next step**: pinch the **whole step card** (the card is the target, not a small button). Works on every step, including while a timer is running: the timer just stops and fades out.
- **Finish**: on step 5, pinching the step card ("PINCH > FINISH") shows the Recipe Complete card.
- **Close**: pinching the Recipe Complete card ("PINCH > CLOSE COACH") hides everything.
- Targets are big and highlight when aimed at (the ray highlights the card; default: border brightens slightly).
- Voice: none.

## When things show
- **Ghost outline**: dashed outline at the cluster's spot with the prompt "PINCH TO PLACE YOUR COACH". Hides once placed.
- **Step card and progress bar**: visible from placement until the coach is closed.
- **Stove timer**: fades in when a timed step starts (step 2: 60 s, step 3: 30 s) and starts counting automatically. Fades out on untimed steps, or when the user pinches to advance early.
  - Running: orange wedge on the tomato dial shrinks clockwise; readout like "45s", label "STOVE TIMER", status line (e.g. "PAN HEATING").
  - Last 10 seconds: readout and outline turn chili red, status "ALMOST!". No sound, so it doesn't nag.
  - Done (0 s): dial turns lime, readout "DONE", status "PINCH > NEXT", gentle pulse, and **one short, soft chime played as spatial sound from the timer itself**, so it seems to come from just above the pan. It does **not** auto-advance; the user pinches when the eggs are ready.
- **Recipe Complete card**: replaces the step card after step 5; all 5 progress blocks lime.
- If something needs attention out of view: the timer chime (spatial sound) covers it; the coach sits right above the pan, so a glance up finds it.

## Recipe data (hard-coded): Scrambled Eggs
1. "Crack 3 eggs into a bowl, add a pinch of salt and whisk." (no timer)
2. "Heat the pan on low with a small knob of butter." (timer: 60 seconds)
3. "Pour in the eggs and let them sit. No stirring yet!" (timer: 30 seconds)
4. "Gently push the eggs from the edges to the center." (no timer)
5. "Take the pan off the heat and serve. Enjoy!" (no timer)

## Visual spec
Style: pixel-art HUD, designed for the see-through (additive) display.

Colors:
- Panel fill: faint smoky glass, dim grey about #3A3A44 at 40% (default). No light or white fills.
- Panel outlines: thick and bright, about 4 px, #FAFAFA. Outlines carry the shapes.
- Text: #FAFAFA. Nothing important drawn in dark colors.
- Current step / highlights: #FF9F1C (orange)
- Done / actions: #C5E063 (lime)
- Heat / urgency: #FF4F5A (chili red)

Fonts (pixel style):
- Step text: Pixelify Sans (large, readable from arm's length)
- Word labels: Silkscreen
- Anything with numbers: Press Start 2P (other pixel fonts make 4 and 5 unreadable)
- If these fonts aren't available in Lens Studio, use the closest pixel font, or a clean bold sans-serif.

Step card:
- Top: small pixel egg icon + "STEP 2 OF 5" in orange
- Top right: "TIMED" tag with a red outline, only on timed steps
- Middle: step text, large, white
- Bottom: hint "PINCH > NEXT STEP" in lime (last step: "PINCH > FINISH")
- Thick orange dotted pixel border: the strongest shape in the cluster

Progress bar:
- Title "SCRAMBLED EGGS" with a small red pixel heart
- 5 blocks: solid lime = done, solid orange = current, bright outline only = to do
- Below: "STEP 2/5" (orange) and "1 DONE" (dim white)

Stove timer:
- Pixel tomato dial (red circle, small green stem on top); an orange wedge shows time left and shrinks clockwise
- Big readout beside it ("45s"), label "STOVE TIMER", status line ("PAN HEATING")

Recipe Complete card: three pixel stars, "RECIPE COMPLETE!", "Scrambled eggs, done. Enjoy!", "5 STEPS . 2 TIMERS . 0 PHONE TAPS", a thick lime dotted border, all 5 progress blocks lime, and "PINCH > CLOSE COACH".

Motion: simple and steppy. Fade elements in and out (about 0.3 s, default), a small pop when a progress block fills, a gentle pulse when the timer finishes. Nothing flashing.

## Done criteria
Each one can be checked in Lens Studio's preview.
1. Pinching the ghost outline places the coach cluster above the virtual pan, fully in view, and it stays put when I walk around it.
2. Each pinch on the step card advances through all 5 steps, and the progress bar shows lime for done, orange for current and outline for to do.
3. On step 2 the stove timer appears and counts down from 60 s; at 10 s left it turns chili red with "ALMOST!"; at 0 it turns lime with "DONE" and "PINCH > NEXT", pulses, and plays one soft chime, without advancing on its own.
4. On untimed steps (1, 4, 5) the timer is hidden and the layout doesn't shift; pinching while a timer is running advances the step and the timer fades out.
5. Pinching on step 5 ("PINCH > FINISH") shows the Recipe Complete card with all 5 blocks lime, and pinching again closes the coach.

## Build order (one slice at a time)
1. Step card that shows the recipe steps and advances on pinch (with the virtual counter and pan under it).
2. Progress bar that updates with each step.
3. Stove timer on timed steps (running, last 10 seconds, done + chime, early-advance fade).
4. Placement: pinch the ghost outline to anchor the cluster above the pan.
5. Recipe Complete screen.
If time runs short: skip Slice 4 (start already placed), then Slice 5.

## Out of scope
- Voice control.
- Automatic stove, pan or ingredient detection.
- Loading a recipe from a link or app; multiple recipes.
- Automatic light/dark adaptation.
- Dragging or repositioning the coach after placement.

## Risks and open questions
- Fonts: Pixelify Sans, Silkscreen and Press Start 2P may need importing as font assets; fallback is the closest pixel font or a bold sans-serif.
- Text fit: step 4's text is the longest; at 1.8 cm in a pixel font on a 24 cm card it may wrap to 3 to 4 lines. Check it fits without shrinking below readable size.
- Feel unproven: whether the smoky panels and 4 px outlines read well on the real additive display, glancing comfort between pan and coach, and real hand-tracking pinches with messy hands.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
