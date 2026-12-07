/**
 * CounterCoachMain.ts — entry component on the CounterCoach root (first in hierarchy).
 * Owns: lifecycle, binding UI events (OnStartEvent / lazily after the cluster is
 * enabled), ticking CounterCoachState on UpdateEvent, pushing state into the five
 * passive UI modules, placement (ghost -> cluster), the one-shot timer chime, close,
 * and the LEAF-facing read API (CounterCoachMain.instance).
 * @inputs: the five UI modules, coachClusterRoot, ghostRoot, chimeAudio (on
 * StoveTimerRoot), chimeTrack, and six tuning settings.
 * Must not: create Text/UIKit content (Hard Rule 3), auto-advance on timer done,
 * or call into sibling components from onAwake.
 */
import { CounterCoachGhostUI } from "./CounterCoachGhostUI";
import { CounterCoachStepCardUI } from "./CounterCoachStepCardUI";
import { CounterCoachProgressUI } from "./CounterCoachProgressUI";
import { CounterCoachStoveTimerUI } from "./CounterCoachStoveTimerUI";
import { CounterCoachRecipeCompleteUI } from "./CounterCoachRecipeCompleteUI";
import { CounterCoachState, TimerState } from "./CounterCoachState";
import { buildRecipeSteps } from "./CounterCoachRecipe";
import { FADE_OUT_SEC } from "./CounterCoachSceneContracts";

/** Frames to wait after enabling a disabled root before painting into its UI modules. */
const ENABLE_SETTLE_FRAMES = 2;
/** Step card fade-out (UI fadeSec 0.3) plus margin before the Recipe Complete card appears. */
const CARD_SWAP_SEC = FADE_OUT_SEC;

@component
export class CounterCoachMain extends BaseScriptComponent {
    /** Static handle for LEAF scenarios. */
    static instance: CounterCoachMain | null = null;

    // ---- References (wired by bootstrap) ----
    @input
    @hint("CounterCoachGhostUI on GhostOutlineRoot")
    ghostUI!: CounterCoachGhostUI;

    @input
    @hint("CounterCoachStepCardUI on StepCardRoot")
    stepCardUI!: CounterCoachStepCardUI;

    @input
    @hint("CounterCoachProgressUI on ProgressBarRoot")
    progressUI!: CounterCoachProgressUI;

    @input
    @hint("CounterCoachStoveTimerUI on StoveTimerRoot")
    stoveTimerUI!: CounterCoachStoveTimerUI;

    @input
    @hint("CounterCoachRecipeCompleteUI on RecipeCompleteRoot")
    recipeCompleteUI!: CounterCoachRecipeCompleteUI;

    @input
    @hint("CoachCluster root (starts disabled, enabled on place)")
    coachClusterRoot!: SceneObject;

    @input
    @hint("GhostOutlineRoot (starts enabled, disabled after place)")
    ghostRoot!: SceneObject;

    @input
    @allowUndefined
    @hint("Spatial AudioComponent on StoveTimerRoot")
    chimeAudio: AudioComponent;

    @input
    @allowUndefined
    @hint("Assets/GeneratedSFX/TimerChime.wav")
    chimeTrack: AudioTrackAsset;

    // ---- Settings ----
    @input
    @hint("Seconds left when the timer turns chili red (ALMOST!)")
    almostThresholdSec: number = 10;

    @input
    @hint("Step 2 timer (pan heating), seconds")
    step2TimerSec: number = 60;

    @input
    @hint("Step 3 timer (eggs setting), seconds")
    step3TimerSec: number = 30;

    @input
    @widget(new SliderWidget(0, 1, 0.05))
    chimeVolume: number = 0.6;

    @input
    @hint("Skip placement: start with the coach already placed (slice-4 fallback)")
    startPlaced: boolean = false;

    @input
    @hint("Debug: timer speed multiplier (LEAF fast runs)")
    timerTimeScale: number = 1;

    @input
    @hint("Debug: wireframe every collider under the coach roots")
    debugColliders: boolean = false;

    // ---- Runtime ----
    private state!: CounterCoachState;
    private started = false;
    private clusterBound = false;
    private settleFrames = 0;
    private dirty = false;
    private chimePlayCount = 0;
    private lastTimerState: TimerState = "idle";
    private timerShown = false;
    private recipeCompleteShown = false;
    private rcRevealScheduled = false;
    private rcShowPending = false;

    onAwake(): void {
        CounterCoachMain.instance = this;
        if (!this.ghostUI || !this.stepCardUI || !this.progressUI || !this.stoveTimerUI ||
            !this.recipeCompleteUI || !this.coachClusterRoot || !this.ghostRoot) {
            print("CounterCoachMain: required @input not wired (ghostUI / stepCardUI / progressUI / stoveTimerUI / recipeCompleteUI / coachClusterRoot / ghostRoot). Check bootstrap Phase B.");
            return;
        }
        this.state = new CounterCoachState(
            buildRecipeSteps(this.step2TimerSec, this.step3TimerSec),
            this.almostThresholdSec
        );
        if (this.chimeAudio && this.chimeTrack) {
            this.chimeAudio.audioTrack = this.chimeTrack;
        }
        // Cross-component work happens only after every sibling has awoken.
        this.createEvent("OnStartEvent").bind(() => this.onStart());
        this.createEvent("UpdateEvent").bind(() => this.onUpdate());
    }

    private onStart(): void {
        this.started = true;
        if (this.debugColliders) {
            this.setColliderDebugAll(this.coachClusterRoot, true);
            this.setColliderDebugAll(this.ghostRoot, true);
        }
        this.ghostUI.onPlaceRequested.add(() => this.handlePlace());
        if (this.startPlaced) {
            this.handlePlace();
        } else {
            this.ghostRoot.enabled = true;
            this.ghostUI.showGhost();
        }
    }

    // ---------------- Input handlers ----------------

    private handlePlace(): void {
        if (!this.started || !this.state.place()) return;
        this.ghostUI.hideGhost();
        this.disableAfter(this.ghostRoot, FADE_OUT_SEC);
        this.coachClusterRoot.enabled = true;
        this.settleFrames = ENABLE_SETTLE_FRAMES; // cluster UI modules awake on enable
        this.dirty = true;
    }

    private handleNext(): void {
        if (!this.started || this.state.getPhase() !== "coaching") return;
        if (!this.state.next()) return;
        this.dirty = true;
        if (this.state.getPhase() === "complete") {
            // Card swap: the step card fades out first (paint() hides it); the
            // Recipe Complete card is enabled + shown only after that fade ends,
            // so the two cards are never shown/fading at once. Further next-pinches
            // are ignored because the phase is no longer "coaching".
            this.scheduleRecipeCompleteReveal();
        }
    }

    private scheduleRecipeCompleteReveal(): void {
        if (this.rcRevealScheduled) return;
        this.rcRevealScheduled = true;
        const ev = this.createEvent("DelayedCallbackEvent") as DelayedCallbackEvent;
        ev.bind(() => {
            if (this.state.getPhase() !== "complete") return;
            const rcObj = this.recipeCompleteUI.getSceneObject();
            if (!rcObj.enabled) {
                rcObj.enabled = true;
                this.settleFrames = ENABLE_SETTLE_FRAMES; // let the RC module awake + build
            }
            this.rcShowPending = true;
            this.dirty = true;
        });
        ev.reset(CARD_SWAP_SEC);
    }

    private handleClose(): void {
        // Only closable once the Recipe Complete card is actually shown.
        if (!this.started || this.state.getPhase() !== "complete" || !this.recipeCompleteShown) return;
        if (!this.state.close()) return;
        this.dirty = true;
    }

    // ---------------- Frame loop ----------------

    private onUpdate(): void {
        if (!this.started) return;
        const events = this.state.tick(getDeltaTime() * this.timerTimeScale);
        if (events.reachedDone) this.playChime();
        if (events.changed) this.dirty = true;

        if (this.settleFrames > 0) {
            this.settleFrames--;
            return;
        }
        const phase = this.state.getPhase();
        if (phase === "coaching" || phase === "complete") this.bindClusterEvents();
        if (this.dirty) {
            this.dirty = false;
            this.paint();
        } else if (phase === "coaching" && this.state.isTimerActive()) {
            this.paintTimer();
        }
    }

    /** Subscribes to UI events on modules that live under the initially disabled cluster. */
    private bindClusterEvents(): void {
        if (this.clusterBound) return;
        if (!this.stepCardUI.onNextPressed || !this.recipeCompleteUI.onCloseRecipeComplete) return;
        this.clusterBound = true;
        this.stepCardUI.onNextPressed.add(() => this.handleNext());
        this.recipeCompleteUI.onCloseRecipeComplete.add(() => this.handleClose());
    }

    // ---------------- Painting (state -> UI) ----------------

    private paint(): void {
        const phase = this.state.getPhase();
        const total = this.state.getTotalSteps();
        if (phase === "coaching") {
            const step = this.state.getCurrentStepData();
            this.stepCardUI.setStep(
                this.state.getCurrentStep(), total, step.text,
                step.timerSec !== null && step.timerSec > 0, this.state.isLastStep()
            );
            if (!this.stepCardUI.isStepCardVisible()) this.stepCardUI.showStepCard();
            this.progressUI.setProgress(this.state.getCurrentStep(), total, this.state.getDoneCount());
            this.progressUI.showProgress();
            this.paintTimer();
        } else if (phase === "complete") {
            this.stepCardUI.hideStepCard();
            this.hideTimer();
            this.progressUI.setAllDone(total);
            this.progressUI.showProgress();
            if (this.rcShowPending && !this.recipeCompleteShown) {
                this.rcShowPending = false;
                this.recipeCompleteShown = true;
                this.recipeCompleteUI.showRecipeComplete();
            }
        } else if (phase === "closed") {
            this.stepCardUI.hideStepCard();
            this.hideTimer();
            this.progressUI.hideProgress();
            this.recipeCompleteUI.hideRecipeComplete();
            this.recipeCompleteShown = false;
            this.rcShowPending = false;
            this.disableAfter(this.coachClusterRoot, FADE_OUT_SEC);
        }
    }

    private paintTimer(): void {
        const ts = this.state.getTimerState();
        if (ts === "idle") {
            this.hideTimer();
            return;
        }
        if (!this.timerShown) {
            this.timerShown = true;
            this.stoveTimerUI.showTimer();
        }
        const mode: "running" | "almost" | "done" = ts === "running" ? "running" : ts === "almost" ? "almost" : "done";
        this.stoveTimerUI.setTimer(
            this.state.getTimerRemaining(), this.state.getTimerTotal(), mode, this.state.getTimerStatusText()
        );
        this.lastTimerState = ts;
    }

    private hideTimer(): void {
        if (this.timerShown) {
            this.timerShown = false;
            this.stoveTimerUI.hideTimer();
        }
        this.lastTimerState = "idle";
    }

    private playChime(): void {
        this.chimePlayCount++;
        if (!this.chimeAudio || !this.chimeTrack) {
            print("CounterCoachMain: timer done but chimeAudio/chimeTrack not wired; chime skipped.");
            return;
        }
        this.chimeAudio.audioTrack = this.chimeTrack;
        this.chimeAudio.volume = this.chimeVolume;
        this.chimeAudio.play(1);
    }

    private disableAfter(obj: SceneObject, sec: number): void {
        const ev = this.createEvent("DelayedCallbackEvent") as DelayedCallbackEvent;
        ev.bind(() => {
            // Only disable if the phase still wants it hidden.
            if (obj === this.ghostRoot && this.state.getPhase() === "placing") return;
            if (obj === this.coachClusterRoot && this.state.getPhase() !== "closed") return;
            if (!isNull(obj)) obj.enabled = false;
        });
        ev.reset(sec);
    }

    private setColliderDebugAll(obj: SceneObject, enable: boolean): void {
        if (isNull(obj)) return;
        const c = obj.getComponent("Physics.ColliderComponent") as ColliderComponent | null;
        if (c) c.debugDrawEnabled = enable;
        const b = obj.getComponent("Physics.BodyComponent") as ColliderComponent | null;
        if (b) b.debugDrawEnabled = enable;
        for (let i = 0; i < obj.getChildrenCount(); i++) {
            this.setColliderDebugAll(obj.getChild(i), enable);
        }
    }

    // ---------------- LEAF test hooks ----------------

    getPhase(): string { return this.state ? this.state.getPhase() : "placing"; }
    getCurrentStep(): number { return this.state ? this.state.getCurrentStep() : 1; }
    getTotalSteps(): number { return this.state ? this.state.getTotalSteps() : 0; }
    isPlaced(): boolean { return this.state ? this.state.isPlaced() : false; }
    isClosed(): boolean { return this.state ? this.state.isClosed() : false; }
    isTimerVisible(): boolean { return this.started ? this.stoveTimerUI.isTimerVisible() : false; }
    getTimerState(): string { return this.state ? this.state.getTimerState() : "idle"; }
    getTimerRemaining(): number { return this.state ? this.state.getTimerRemaining() : 0; }
    getChimePlayCount(): number { return this.chimePlayCount; }
    getStepText(): string { return this.started ? this.stepCardUI.getStepText() : ""; }
    getStepLabel(): string { return this.started ? this.stepCardUI.getStepLabel() : ""; }
    getHintText(): string { return this.started ? this.stepCardUI.getHintText() : ""; }
    isTimedTagShown(): boolean { return this.started ? this.stepCardUI.isTimedTagShown() : false; }
    isProgressVisible(): boolean { return this.started ? this.progressUI.isProgressVisible() : false; }
    getTimerReadout(): string { return this.started ? this.stoveTimerUI.getReadout() : ""; }
    getTimerMode(): string { return this.started ? this.stoveTimerUI.getMode() : ""; }

    getProgressStates(): string[] {
        if (!this.state) return [];
        if (this.started && this.coachClusterRoot.enabled && this.settleFrames === 0) {
            const shown = this.progressUI.getBlockStates();
            if (shown && shown.length === this.state.getTotalSteps()) return shown;
        }
        return this.state.getProgressStates();
    }

    isRecipeCompleteVisible(): boolean {
        return this.started ? this.recipeCompleteUI.isRecipeCompleteVisible() : false;
    }

    setTimeScale(s: number): void { this.timerTimeScale = Math.max(0, s); }

    debugSetTimerRemaining(sec: number): void {
        if (!this.state) return;
        const events = this.state.setTimerRemaining(sec);
        if (events.reachedDone) this.playChime();
        if (events.changed) this.dirty = true;
    }
}
