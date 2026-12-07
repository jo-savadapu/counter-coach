/**
 * CounterCoachSceneContracts.ts
 * Owns: stable authored root names and asset paths shared by the build.
 * @inputs: none (not a component).
 * Must not: touch the scene or hold state. Asset references that must resolve
 * at runtime are wired as @inputs on CounterCoachMain (chimeTrack), not here.
 */

export const ROOT_NAMES = {
    main: "CounterCoach",
    previewKitchen: "PreviewKitchen_StandIn",
    previewCounter: "PreviewCounter",
    previewBurner: "PreviewBurner",
    previewPan: "PreviewPan",
    coachCluster: "CoachCluster",
    progressBar: "ProgressBarRoot",
    stepCard: "StepCardRoot",
    recipeComplete: "RecipeCompleteRoot",
    stoveTimer: "StoveTimerRoot",
    ghostOutline: "GhostOutlineRoot",
} as const;

export const ASSET_PATHS = {
    timerChime: "Assets/GeneratedSFX/TimerChime.wav",
    previewCounterMesh: "Assets/GeneratedMeshes/PreviewCounter.glb",
    previewBurnerMesh: "Assets/GeneratedMeshes/PreviewBurner.glb",
    previewPanMesh: "Assets/GeneratedMeshes/PreviewPan.glb",
} as const;

export const ICON_NAMES = ["egg.png", "favorite.png", "timer.png"] as const;

/** Seconds to wait for a UI fade-out before disabling its root. */
export const FADE_OUT_SEC = 0.35;
