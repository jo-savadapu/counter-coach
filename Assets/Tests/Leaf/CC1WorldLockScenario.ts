/**
 * Criterion 1 (part b): once placed, the coach stays put while the user walks around it.
 * Places with a real IK pinch, then moves the camera on an arc around the cluster and checks
 * that CoachCluster's world transform does not change (and that time alone does not move it).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {
  check, fmtVec, isDescendantOf, log, main, makeIK, nextFrame, obj, placeCoach, printIkReport,
  sleep, worldPos,
} from "./CounterCoachLeafHelpers"

type Pose = {p: vec3, r: quat, s: vec3}

function pose(so: SceneObject): Pose {
  const t = so.getTransform()
  return {p: t.getWorldPosition(), r: t.getWorldRotation(), s: t.getWorldScale()}
}

function poseDelta(a: Pose, b: Pose): {dp: number, dr: number, ds: number} {
  const dot = Math.min(1, Math.abs(a.r.dot(b.r)))
  return {dp: a.p.distance(b.p), dr: 2 * Math.acos(dot) * 180 / Math.PI, ds: a.s.distance(b.s)}
}

@component
export class CC1WorldLockScenario extends Scenario {
  async run(): Promise<void> {
    const ik = await makeIK()
    await placeCoach(ik)
    printIkReport("CC1WorldLock (placement)")
    // Stop the IK head controller so only this scenario writes the camera transform.
    ik.destroy()
    await sleep(300)

    const m = main()
    const cluster = obj("CoachCluster")
    const camObj = obj("Camera Object")
    check(m.isPlaced(), "not placed")
    check(!isDescendantOf(cluster, camObj), "CoachCluster is parented under the camera")
    log(`CoachCluster parent=${cluster.getParent() ? cluster.getParent().name : "<scene root>"}`)

    const start = pose(cluster)
    log(`cluster start pos=${fmtVec(start.p)}`)

    // (1) Time only: 3 s with no movement.
    await sleep(3000)
    const dT = poseDelta(start, pose(cluster))
    log(`after 3 s idle: dPos=${dT.dp.toFixed(4)}cm dRot=${dT.dr.toFixed(4)}deg dScale=${dT.ds.toFixed(4)}`)
    check(dT.dp < 0.05 && dT.dr < 0.05 && dT.ds < 0.001, "cluster moved while idle")

    // (2) Walk around: camera on a 90 cm arc (-60..+60 deg yaw) around the cluster, looking at it.
    const camT = camObj.getTransform()
    const camStart = camT.getWorldPosition()
    // Preview DeviceTracking rewrites the camera every frame; pause it (runtime only, restored below)
    // so the scenario can stand in for the user's head walking around the cluster.
    const tracking = camObj.getComponent("Component.DeviceTracking") as DeviceTracking
    const trackingWasEnabled = tracking ? tracking.enabled : false
    if (tracking) tracking.enabled = false
    log(`DeviceTracking on camera: present=${!!tracking} wasEnabled=${trackingWasEnabled} -> disabled for the walk`)
    await nextFrame()
    const center = start.p
    const radius = 90
    let maxDev = 0
    let camApplied = 0
    let camMaxTravel = 0
    const frames = 150
    for (let i = 0; i <= frames; i++) {
      const a = (-60 + (120 * i) / frames) * Math.PI / 180
      const target = new vec3(center.x + radius * Math.sin(a), center.y + 20, center.z + radius * Math.cos(a))
      camT.setWorldPosition(target)
      camT.setWorldRotation(quat.lookAt(target.sub(center).normalize(), vec3.up()))
      await nextFrame()
      const got = camT.getWorldPosition()
      if (got.distance(target) < 1) camApplied++
      camMaxTravel = Math.max(camMaxTravel, got.distance(camStart))
      const d = poseDelta(start, pose(cluster))
      maxDev = Math.max(maxDev, d.dp)
    }
    if (tracking) tracking.enabled = trackingWasEnabled
    log(`camera walk: framesWhereCameraFollowedScript=${camApplied}/${frames + 1} cameraMaxTravel=${camMaxTravel.toFixed(1)}cm`)
    check(camApplied > frames * 0.8, "LEAF could not drive the camera (device tracking overrode it); walk-around sub-part untested")
    check(camMaxTravel > 50, "camera did not travel around the cluster")
    const dW = poseDelta(start, pose(cluster))
    log(`after walk: maxDevDuringWalk=${maxDev.toFixed(4)}cm dPos=${dW.dp.toFixed(4)}cm dRot=${dW.dr.toFixed(4)}deg dScale=${dW.ds.toFixed(4)} end pos=${fmtVec(worldPos(cluster))}`)
    check(maxDev < 0.05 && dW.dp < 0.05 && dW.dr < 0.05 && dW.ds < 0.001, "cluster moved when the camera moved")
    check(m.isPlaced() && cluster.enabled, "cluster no longer placed/enabled after walk")
  }
}
