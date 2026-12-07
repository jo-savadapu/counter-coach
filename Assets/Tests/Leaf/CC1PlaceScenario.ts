/**
 * Criterion 1 (part a): pinching the ghost outline places the coach cluster above the
 * virtual pan, fully in view. Real IK pinch on GhostOutlineRoot/Content.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {
  advanceStep, check, enabledInHierarchy, fmtVec, log, main, makeIK, obj, objUnder, pinch,
  printIkReport, sleep, waitFor, waitLensReady, worldPos,
} from "./CounterCoachLeafHelpers"
import {findInteractablesByName} from "Leaf.lspkg/Interactors/InteractableUtils"

/** Projects a world point with a stored camera pose; returns NDC (x,y in [-1,1] = on screen) or null if behind. */
function projectNdc(inv: mat4, fovRad: number, aspect: number, p: vec3): vec2 | null {
  const l = inv.multiplyPoint(p)
  if (l.z >= -0.01) return null
  const t = Math.tan(fovRad / 2)
  return new vec2((l.x / -l.z) / (t * aspect), (l.y / -l.z) / t)
}

/** World AABB corners of every enabled RenderMeshVisual under the given roots. */
function visualCorners(rootNames: string[]): vec3[] {
  let min = new vec3(1e9, 1e9, 1e9)
  let max = new vec3(-1e9, -1e9, -1e9)
  let count = 0
  const visit = (so: SceneObject) => {
    if (!enabledInHierarchy(so)) return
    const rmvs = so.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[]
    for (const r of rmvs) {
      if (!r.enabled || !r.mesh) continue
      const a = r.worldAabbMin()
      const b = r.worldAabbMax()
      min = new vec3(Math.min(min.x, a.x), Math.min(min.y, a.y), Math.min(min.z, a.z))
      max = new vec3(Math.max(max.x, b.x), Math.max(max.y, b.y), Math.max(max.z, b.z))
      count++
    }
    for (let i = 0; i < so.getChildrenCount(); i++) visit(so.getChild(i))
  }
  rootNames.forEach((n) => visit(obj(n)))
  check(count > 0, `no enabled visuals under ${rootNames.join(",")}`)
  log(`${rootNames.join(",")} visual AABB min=${fmtVec(min)} max=${fmtVec(max)} visuals=${count}`)
  const c: vec3[] = []
  for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) c.push(new vec3(x, y, z))
  return c
}

function inViewReport(label: string, inv: mat4, cam: Camera, corners: vec3[]): boolean {
  let worst = 0
  let behind = false
  for (const p of corners) {
    const n = projectNdc(inv, cam.fov, cam.aspect, p)
    if (!n) { behind = true; continue }
    worst = Math.max(worst, Math.abs(n.x), Math.abs(n.y))
  }
  const ok = !behind && worst <= 1.0
  log(`${label}: fullyInView=${ok} maxAbsNdc=${worst.toFixed(3)} behind=${behind} (fov=${(cam.fov * 180 / Math.PI).toFixed(1)}deg aspect=${cam.aspect.toFixed(3)})`)
  return ok
}

@component
export class CC1PlaceScenario extends Scenario {
  async run(): Promise<void> {
    const ik = await makeIK()
    await waitLensReady()
    const m = main()
    const cluster = obj("CoachCluster")
    const ghost = obj("GhostOutlineRoot")
    const camObj = obj("Camera Object")
    const cam = camObj.getComponent("Component.Camera") as Camera

    check(m.getPhase() === "placing", `start phase=${m.getPhase()} (expected placing)`)
    check(!m.isPlaced(), "coach already placed before the pinch")
    check(!cluster.enabled, "CoachCluster enabled before placing")
    check(ghost.enabled, "GhostOutlineRoot disabled before placing")
    // User's head pose before any IK head motion = the pose they placed from.
    const userInv = camObj.getTransform().getInvertedWorldTransform()
    log(`camera world pos before pinch=${fmtVec(worldPos(camObj))}`)

    await pinch(ik, "GhostOutlineRoot", "ghost place")
    await waitFor(() => m.isPlaced() && m.getPhase() === "coaching", 4000, "placed")
    check(cluster.enabled, "CoachCluster not enabled after ghost pinch")
    await waitFor(() => !ghost.enabled, 2000, "GhostOutlineRoot disabled after fade")
    check(findInteractablesByName("Content", ghost, true).length === 0, "ghost still pinchable after placing")
    log(`placed: phase=${m.getPhase()} step=${m.getCurrentStep()} clusterEnabled=${cluster.enabled} ghostEnabled=${ghost.enabled}`)

    // Pose
    const cPos = worldPos(cluster)
    const cRot = cluster.getTransform().getWorldRotation().toEulerAngles()
    let pitch = cRot.x * 180 / Math.PI
    while (pitch > 180) pitch -= 360
    while (pitch < -180) pitch += 360
    log(`CoachCluster world pos=${fmtVec(cPos)} pitch=${pitch.toFixed(2)}deg`)
    check(cPos.distance(new vec3(0, -16.3, -76)) < 0.5, `cluster pos ${fmtVec(cPos)} != (0,-16.3,-76)`)
    check(Math.abs(pitch + 12) < 0.5, `cluster pitch ${pitch.toFixed(2)} not -12deg`)

    // Above the pan
    const pan = worldPos(obj("PreviewPan"))
    const dy = cPos.y - pan.y
    const dxz = Math.sqrt((cPos.x - pan.x) ** 2 + (cPos.z - pan.z) ** 2)
    log(`PreviewPan world pos=${fmtVec(pan)} clusterAbovePan dy=${dy.toFixed(1)}cm horizontalOffset=${dxz.toFixed(1)}cm`)
    check(dy > 10, `cluster not above pan (dy=${dy.toFixed(1)})`)
    check(dxz < 15, `cluster not over the pan (horizontal offset ${dxz.toFixed(1)}cm)`)

    // Fully in view, per panel. Step card + progress bar on step 1; timer panel on step 2.
    await sleep(800)
    const failures: string[] = []
    const checkPanel = (root: string) => {
      const corners = visualCorners([root])
      const okUser = inViewReport(`${root} from user's pre-pinch head pose`, userInv, cam, corners)
      const okNow = inViewReport(`${root} from current head pose`, camObj.getTransform().getInvertedWorldTransform(), cam, corners)
      if (!okUser) failures.push(`${root}(user pose)`)
      if (!okNow) failures.push(`${root}(current pose)`)
    }
    checkPanel("StepCardRoot")
    checkPanel("ProgressBarRoot")
    await advanceStep(ik) // -> step 2, timer shown
    await waitFor(() => m.isTimerVisible() && enabledInHierarchy(objUnder("StoveTimerRoot", "Content")), 1500, "timer shown on step 2")
    await sleep(700) // fade-in complete
    checkPanel("StoveTimerRoot")

    // Informational: design-brief viewing pose (user ~70 cm in front, cluster a little below eye
    // level). Uses the preview camera's fov/aspect, which may differ from the device display.
    const eye = new vec3(cPos.x, cPos.y + 15, cPos.z + 70)
    const fwd = cPos.sub(eye).normalize()
    const zAx = fwd.uniformScale(-1)
    const xAx = vec3.up().cross(zAx).normalize()
    const yAx = zAx.cross(xAx)
    const tanV = Math.tan(cam.fov / 2)
    const designNdc = (p: vec3): vec2 | null => {
      const d = p.sub(eye)
      const l = new vec3(d.dot(xAx), d.dot(yAx), d.dot(zAx))
      if (l.z >= -0.01) return null
      return new vec2((l.x / -l.z) / (tanV * cam.aspect), (l.y / -l.z) / tanV)
    }
    let allWorst = 0
    for (const root of ["StepCardRoot", "ProgressBarRoot", "StoveTimerRoot"]) {
      let worst = 0
      let wx = 0
      let wy = 0
      for (const p of visualCorners([root])) {
        const n = designNdc(p)
        if (!n) { worst = 99; continue }
        wx = Math.max(wx, Math.abs(n.x)); wy = Math.max(wy, Math.abs(n.y))
        worst = Math.max(worst, Math.abs(n.x), Math.abs(n.y))
      }
      allWorst = Math.max(allWorst, worst)
      log(`DESIGN-POSE (eye 70cm in front, 15cm above cluster origin) ${root}: maxAbsNdc=${worst.toFixed(3)} (x=${wx.toFixed(3)} y=${wy.toFixed(3)}) fullyInView=${worst <= 1}`)
    }
    const visW = 2 * 70 * tanV * cam.aspect
    const visH = 2 * 70 * tanV
    log(`DESIGN-POSE preview camera view at 70 cm = ${visW.toFixed(1)} x ${visH.toFixed(1)} cm (brief assumes ~48 x 31); whole cluster fullyInView=${allWorst <= 1}`)

    check(failures.length === 0, `not fully in view: ${failures.join(", ")}`)
    printIkReport("CC1Place")
  }
}
