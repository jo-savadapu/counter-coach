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
import {CounterCoachStartAnchor} from "../../Scripts/CounterCoachStartAnchor"

function anchorState(): string {
  const a = CounterCoachStartAnchor.instance
  return a ? String(a.isAnchored()) : "no-anchor"
}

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
    await waitFor(() => !CounterCoachStartAnchor.instance || CounterCoachStartAnchor.instance.isAnchored(), 3000, "start anchor applied")
    const userInv = camObj.getTransform().getInvertedWorldTransform()
    const userCamPos = worldPos(camObj)
    const userCamFwd = camObj.getTransform().getWorldRotation().multiplyVec3(new vec3(0, 0, -1)).normalize()
    log(`camera world pos before pinch=${fmtVec(userCamPos)} forward=${fmtVec(userCamFwd)} anchored=${anchorState()}`)

    await pinch(ik, "GhostOutlineRoot", "ghost place")
    await waitFor(() => m.isPlaced() && m.getPhase() === "coaching", 4000, "placed")
    check(cluster.enabled, "CoachCluster not enabled after ghost pinch")
    await waitFor(() => !ghost.enabled, 2000, "GhostOutlineRoot disabled after fade")
    check(findInteractablesByName("Content", ghost, true).length === 0, "ghost still pinchable after placing")
    log(`placed: phase=${m.getPhase()} step=${m.getCurrentStep()} clusterEnabled=${cluster.enabled} ghostEnabled=${ghost.enabled}`)

    // Pose, relative to the user's start head pose (the start anchor re-poses the authored roots
    // onto the camera's start forward ray, so absolute world positions depend on the preview).
    const cPos = worldPos(cluster)
    const toCoach = cPos.sub(userCamPos)
    const dist = toCoach.length
    const offAxisDeg = Math.acos(Math.max(-1, Math.min(1, toCoach.normalize().dot(userCamFwd)))) * 180 / Math.PI
    const normal = cluster.getTransform().getWorldRotation().multiplyVec3(vec3.forward()).normalize()
    const toEye = userCamPos.sub(cPos).normalize()
    const faceDeg = Math.acos(Math.max(-1, Math.min(1, normal.dot(toEye)))) * 180 / Math.PI
    const tiltDeg = Math.asin(Math.max(-1, Math.min(1, normal.y))) * 180 / Math.PI
    const belowEyeDeg = Math.asin(Math.max(-1, Math.min(1, -toCoach.normalize().y))) * 180 / Math.PI
    log(`CoachCluster world pos=${fmtVec(cPos)} distFromUser=${dist.toFixed(1)}cm offForwardAxis=${offAxisDeg.toFixed(2)}deg belowEyeLevel=${belowEyeDeg.toFixed(1)}deg faceNormalVsEyeDir=${faceDeg.toFixed(2)}deg tiltUp=${tiltDeg.toFixed(2)}deg anchored=${anchorState()}`)
    check(dist > 50 && dist < 120, `coach ${dist.toFixed(1)}cm from the user (expected in front, ~70-85cm)`)
    check(offAxisDeg < 15, `coach ${offAxisDeg.toFixed(1)}deg off the user's start forward direction`)
    check(belowEyeDeg > 0, "coach is not below eye level")
    check(faceDeg < 10, `coach does not face the user's eyes (normal ${faceDeg.toFixed(1)}deg off)`)
    check(Math.abs(tiltDeg - 12) < 1, `coach tilt ${tiltDeg.toFixed(2)}deg (expected the authored 12deg toward the eyes)`)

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
    // Same direction as the user's actual start ray, but at the brief's 70 cm.
    const eye = cPos.sub(toCoach.normalize().uniformScale(70))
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
      log(`DESIGN-POSE (eye 70cm back along the user start ray) ${root}: maxAbsNdc=${worst.toFixed(3)} (x=${wx.toFixed(3)} y=${wy.toFixed(3)}) fullyInView=${worst <= 1}`)
    }
    const visW = 2 * 70 * tanV * cam.aspect
    const visH = 2 * 70 * tanV
    log(`DESIGN-POSE preview camera view at 70 cm = ${visW.toFixed(1)} x ${visH.toFixed(1)} cm (brief assumes ~48 x 31); whole cluster fullyInView=${allWorst <= 1}`)

    check(failures.length === 0, `not fully in view: ${failures.join(", ")}`)
    printIkReport("CC1Place")
  }
}
