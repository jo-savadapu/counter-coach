/**
 * CounterCoachStartAnchor.ts: one-shot start-pose anchoring.
 * Owns: moving the authored coach + stand-in roots ONCE, a few frames after start,
 * so the coach sits centred on the camera's start forward ray at the authored
 * distance. Afterwards everything stays world-locked.
 * @inputs: camera (Camera SceneObject), roots (GhostOutlineRoot, CoachCluster,
 * PreviewKitchen_StandIn — scene-root siblings), coachPivot (authored coach centre,
 * world), settleFrames.
 * Must not: touch flow state, UI modules, or re-anchor after the first apply.
 *
 * Math: the authored ("nominal") frame has the camera at the origin looking down -Z
 * (pitched ~12 deg down) with coachPivot on its forward ray at |coachPivot| cm.
 * One rigid transform is applied to every root: rotate about world up (through
 * coachPivot) by the camera's yaw, then translate coachPivot onto
 * target = camPos + camForward * |coachPivot|.
 *   p' = target + R * (p - coachPivot),  q' = R * q
 */

@component
export class CounterCoachStartAnchor extends BaseScriptComponent {
    /** Static handle for LEAF scenarios. */
    static instance: CounterCoachStartAnchor | null = null;

    @input
    @allowUndefined
    @hint("Camera Object (device-tracked)")
    camera: SceneObject;

    @input
    @hint("Scene-root siblings moved rigidly: GhostOutlineRoot, CoachCluster, PreviewKitchen_StandIn")
    roots: SceneObject[] = [];

    @input
    @hint("Authored coach-cluster centre in world space (nominal camera at origin)")
    coachPivot: vec3 = new vec3(0, -17.4, -82);

    @input
    @hint("UpdateEvents to wait so device tracking has set the camera pose")
    settleFrames: number = 3;

    private anchored = false;
    private framesSeen = 0;
    private updateEvent: SceneEvent | null = null;

    onAwake(): void {
        CounterCoachStartAnchor.instance = this;
        if (!this.camera || isNull(this.camera)) {
            print("CounterCoachStartAnchor: camera @input not wired; start anchoring skipped.");
            return;
        }
        this.updateEvent = this.createEvent("UpdateEvent");
        this.updateEvent.bind(() => this.onUpdate());
    }

    isAnchored(): boolean {
        return this.anchored;
    }

    private onUpdate(): void {
        if (this.anchored) return;
        this.framesSeen++;
        const wait = isFinite(this.settleFrames) ? Math.max(0, Math.floor(this.settleFrames)) : 3;
        if (this.framesSeen <= wait) return;
        this.applyAnchor();
        // One-shot: stop ticking whether or not the apply succeeded.
        this.anchored = true;
        if (this.updateEvent) this.updateEvent.enabled = false;
    }

    private applyAnchor(): void {
        if (!this.camera || isNull(this.camera)) return;
        const camT = this.camera.getTransform();
        const camPos = camT.getWorldPosition();
        const camRot = camT.getWorldRotation();
        // Cameras look down local -Z.
        const fwd = camRot.multiplyVec3(new vec3(0, 0, -1)).normalize();

        const pivot = this.coachPivot ? this.coachPivot : new vec3(0, -17.4, -82);
        const dist = pivot.length;
        if (!isFiniteVec(camPos) || !isFiniteVec(fwd) || !isFinite(dist) || dist <= 0.001) {
            print("CounterCoachStartAnchor: invalid camera pose or pivot; anchoring skipped.");
            return;
        }

        // Yaw such that R_y(yaw) * (0,0,-1) points along the horizontal forward.
        const hLen = Math.sqrt(fwd.x * fwd.x + fwd.z * fwd.z);
        const yaw = hLen > 0.001 ? Math.atan2(-fwd.x, -fwd.z) : 0;
        if (!isFinite(yaw)) return;
        const R = quat.angleAxis(yaw, vec3.up());

        const target = camPos.add(fwd.uniformScale(dist));
        const translation = target.sub(pivot);

        for (let i = 0; i < this.roots.length; i++) {
            const root = this.roots[i];
            if (!root || isNull(root)) continue;
            const t = root.getTransform();
            const p = t.getWorldPosition();
            const q = t.getWorldRotation();
            const newPos = target.add(R.multiplyVec3(p.sub(pivot)));
            if (!isFiniteVec(newPos)) continue;
            t.setWorldPosition(newPos);
            t.setWorldRotation(R.multiply(q));
        }

        print(
            "CounterCoachStartAnchor: anchored " + this.roots.length + " roots; yaw=" +
            (yaw * 180 / Math.PI).toFixed(1) + " deg, translation=(" +
            translation.x.toFixed(1) + ", " + translation.y.toFixed(1) + ", " + translation.z.toFixed(1) +
            "), target=(" + target.x.toFixed(1) + ", " + target.y.toFixed(1) + ", " + target.z.toFixed(1) + ")"
        );
    }
}

function isFiniteVec(v: vec3): boolean {
    return !!v && isFinite(v.x) && isFinite(v.y) && isFinite(v.z);
}
