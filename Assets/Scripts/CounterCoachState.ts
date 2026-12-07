/**
 * CounterCoachState.ts
 * Owns: pure recipe-flow logic -- phase, current step index, and stove timer state.
 * @inputs: none (not a component).
 * Must not: touch the scene, import UI modules, print, or auto-advance the step
 * (a finished timer stays "done" until the user explicitly calls next()).
 */

import { RecipeStep, TIMER_STATUS_ALMOST, TIMER_STATUS_DONE } from "./CounterCoachRecipe";

export type CoachPhase = "placing" | "coaching" | "complete" | "closed";
export type TimerState = "idle" | "running" | "almost" | "done";
export interface TickEvents { enteredAlmost: boolean; reachedDone: boolean; changed: boolean; }

const EMPTY_STEP: RecipeStep = { text: "", timerSec: null, timerStatus: "" };

function noEvents(): TickEvents {
    return { enteredAlmost: false, reachedDone: false, changed: false };
}

export class CounterCoachState {
    private readonly steps: RecipeStep[];
    private readonly threshold: number;
    private phase: CoachPhase = "placing";
    private stepIndex = 0;
    private timerState: TimerState = "idle";
    private timerRemaining = 0;
    private timerTotal = 0;

    constructor(steps: RecipeStep[], almostThresholdSec: number) {
        this.steps = Array.isArray(steps) ? steps : [];
        this.threshold = Math.max(0, Number.isFinite(almostThresholdSec) ? almostThresholdSec : 0);
    }

    getPhase(): CoachPhase { return this.phase; }
    getStepIndex(): number { return this.stepIndex; }
    getCurrentStep(): number { return this.stepIndex + 1; }
    getTotalSteps(): number { return this.steps.length; }
    getCurrentStepData(): RecipeStep { return this.steps[this.stepIndex] ?? EMPTY_STEP; }
    isLastStep(): boolean { return this.stepIndex >= this.steps.length - 1; }
    isPlaced(): boolean { return this.phase !== "placing"; }
    isClosed(): boolean { return this.phase === "closed"; }

    getTimerState(): TimerState { return this.timerState; }
    getTimerRemaining(): number { return Math.max(0, this.timerRemaining); }
    getTimerTotal(): number { return this.timerState === "idle" ? 0 : this.timerTotal; }
    isTimerActive(): boolean { return this.timerState !== "idle"; }

    getTimerStatusText(): string {
        switch (this.timerState) {
            case "running": return this.getCurrentStepData().timerStatus;
            case "almost": return TIMER_STATUS_ALMOST;
            case "done": return TIMER_STATUS_DONE;
            default: return "";
        }
    }

    getProgressStates(): string[] {
        const out: string[] = [];
        for (let i = 0; i < this.steps.length; i++) {
            if (this.phase === "complete" || this.phase === "closed") out.push("done");
            else if (this.phase === "placing") out.push(i === 0 ? "current" : "todo");
            else out.push(i < this.stepIndex ? "done" : i === this.stepIndex ? "current" : "todo");
        }
        return out;
    }

    getDoneCount(): number {
        if (this.phase === "placing") return 0;
        if (this.phase === "coaching") return this.stepIndex;
        return this.steps.length;
    }

    place(): boolean {
        if (this.phase !== "placing") return false;
        this.phase = "coaching";
        this.stepIndex = 0;
        this.startStepTimer();
        return true;
    }

    next(): boolean {
        if (this.phase !== "coaching") return false;
        this.stopTimer();
        if (this.isLastStep()) {
            this.phase = "complete";
        } else {
            this.stepIndex++;
            this.startStepTimer();
        }
        return true;
    }

    close(): boolean {
        if (this.phase === "closed") return false;
        this.phase = "closed";
        this.stopTimer();
        return true;
    }

    tick(dt: number): TickEvents {
        const ev = noEvents();
        if (this.timerState !== "running" && this.timerState !== "almost") return ev;
        if (!(dt > 0)) return ev;
        this.timerRemaining -= dt;
        ev.changed = true;
        if (this.timerRemaining <= 0) {
            this.timerRemaining = 0;
            this.timerState = "done";
            ev.reachedDone = true;
        } else if (this.timerState === "running" && this.timerRemaining <= this.threshold) {
            this.timerState = "almost";
            ev.enteredAlmost = true;
        }
        return ev;
    }

    setTimerRemaining(sec: number): TickEvents {
        const ev = noEvents();
        if (!this.isTimerActive()) return ev;
        const prev = this.timerState;
        const value = Math.max(0, Number.isFinite(sec) ? sec : 0);
        this.timerRemaining = value;
        if (value <= 0) {
            this.timerState = "done";
            ev.reachedDone = prev !== "done";
        } else if (value <= this.threshold) {
            this.timerState = "almost";
            ev.enteredAlmost = prev === "running";
        } else {
            this.timerState = "running";
        }
        if (value > this.timerTotal) this.timerTotal = value;
        ev.changed = true;
        return ev;
    }

    private startStepTimer(): void {
        const sec = this.getCurrentStepData().timerSec;
        if (sec === null || sec === undefined || !(sec > 0)) {
            this.stopTimer();
            return;
        }
        this.timerTotal = sec;
        this.timerRemaining = sec;
        this.timerState = sec <= this.threshold ? "almost" : "running";
    }

    private stopTimer(): void {
        this.timerState = "idle";
        this.timerRemaining = 0;
        this.timerTotal = 0;
    }
}
