/**
 * CounterCoachRecipe.ts
 * Owns: the hard-coded Scrambled Eggs recipe data (plain data, no scene access).
 * @inputs: none (not a component).
 * Must not: touch the scene, hold runtime state, or import UI modules.
 * Main's @input defaults (step2TimerSec / step3TimerSec / almostThresholdSec)
 * mirror the constants below as LITERALS so the Inspector serializes them.
 */

export interface RecipeStep {
    /** Step text shown on the step card. */
    text: string;
    /** Timer length in seconds, or null for an untimed step. */
    timerSec: number | null;
    /** Status line shown under the stove timer while it runs ("" for untimed). */
    timerStatus: string;
}

export const RECIPE_TITLE = "SCRAMBLED EGGS";

export const RECIPE_STEPS: RecipeStep[] = [
    { text: "Crack 3 eggs into a bowl, add a pinch of salt and whisk.", timerSec: null, timerStatus: "" },
    { text: "Heat the pan on low with a small knob of butter.", timerSec: 60, timerStatus: "PAN HEATING" },
    { text: "Pour in the eggs and let them sit. No stirring yet!", timerSec: 30, timerStatus: "EGGS SETTING" },
    { text: "Gently push the eggs from the edges to the center.", timerSec: null, timerStatus: "" },
    { text: "Take the pan off the heat and serve. Enjoy!", timerSec: null, timerStatus: "" },
];

/** Seconds remaining at which the timer switches to the chili-red "ALMOST!" mode. */
export const DEFAULT_ALMOST_THRESHOLD_SEC = 10;
export const DEFAULT_STEP2_TIMER_SEC = 60;
export const DEFAULT_STEP3_TIMER_SEC = 30;

export const TIMER_STATUS_ALMOST = "ALMOST!";
export const TIMER_STATUS_DONE = "PINCH > NEXT";

/** Deep-copies the recipe, overriding the two timed steps' lengths (Inspector-tunable). */
export function buildRecipeSteps(step2TimerSec: number, step3TimerSec: number): RecipeStep[] {
    const steps = RECIPE_STEPS.map((s) => ({ text: s.text, timerSec: s.timerSec, timerStatus: s.timerStatus }));
    if (step2TimerSec > 0) steps[1].timerSec = step2TimerSec;
    if (step3TimerSec > 0) steps[2].timerSec = step3TimerSec;
    return steps;
}
