/**
 * CounterCoachLeafHelpers.ts — shared helpers for the Counter Coach LEAF scenarios.
 * Test-owned. Reads the Lens through CounterCoachMain.instance (read-only hooks plus the
 * two debug setters) and the runtime scene; drives every input through real IK pinches.
 */
import {Interactable} from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable"
import {findInteractablesByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {IKBodyInteractor} from "Leaf.lspkg/Interactors/interactor/ik/IKBodyInteractor"
import {createIKInteractor} from "Leaf.lspkg/Interactors/interactor/ik/visualizer/BitmojiAvatar"
import {DiagnosticRecorder} from "Leaf.lspkg/Diagnostic/DiagnosticRecorder"
import {findSceneObjectByName, nextFrame, sleep, waitUntil} from "Leaf.lspkg/Utils/common/Utils"
import {RoundedRectangle} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {CounterCoachMain} from "../../Scripts/CounterCoachMain"

export const TOTAL_STEPS = 5

/** Recipe text per step (Assets/Scripts/CounterCoachRecipe.ts). */
export const STEP_TEXTS = [
  "Crack 3 eggs into a bowl, add a pinch of salt and whisk.",
  "Heat the pan on low with a small knob of butter.",
  "Pour in the eggs and let them sit. No stirring yet!",
  "Gently push the eggs from the edges to the center.",
  "Take the pan off the heat and serve. Enjoy!",
]

/** Design colors (Assets/Scripts/UIKitHelpers.ts CC_COLORS + CounterCoachProgressUI defaults). */
export const LIME = new vec4(0.773, 0.878, 0.388, 1)
export const ORANGE = new vec4(1.0, 0.624, 0.11, 1)
export const CHILI = hexColor("#FF4F5A")
/** To-do block: near-white full-opacity outline + a faint near-white fill. */
export const OUTLINE = new vec4(0.98, 0.98, 0.98, 1)

/** Collapses display-only line breaks / repeated spaces so text compares by content. */
export function norm(s: string): string {
  return (s || "").replace(/\s+/g, " ").trim()
}

/** Shown stove-timer readout: Digits text + the "s" Suffix text while it is enabled ("45s" / "DONE"). */
export function timerReadoutShown(): string {
  const digits = textUnder("StoveTimerRoot", "Digits").text
  const suffixSo = objUnder("StoveTimerRoot", "Suffix")
  const suffix = enabledInHierarchy(suffixSo) ? (suffixSo.getComponent("Component.Text") as Text).text : ""
  return norm(digits) + norm(suffix)
}

function hexColor(h: string): vec4 {
  const n = parseInt(h.substring(1), 16)
  return new vec4(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1)
}

export function log(msg: string): void {
  print("[CC_EVIDENCE] " + msg)
}

export function check(cond: boolean, msg: string): void {
  if (!cond) throw new Error("CC_ASSERT " + msg)
}

export function colorClose(a: vec4, b: vec4, tol = 0.03): boolean {
  return Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol &&
    Math.abs(a.z - b.z) <= tol && Math.abs(a.w - b.w) <= tol
}

export function fmtColor(c: vec4): string {
  return `(${c.x.toFixed(3)},${c.y.toFixed(3)},${c.z.toFixed(3)},${c.w.toFixed(3)})`
}

export function fmtVec(v: vec3): string {
  return `(${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)})`
}

export function main(): CounterCoachMain {
  const m = CounterCoachMain.instance
  check(m !== null && m !== undefined, "CounterCoachMain.instance is null")
  return m as CounterCoachMain
}

export function obj(name: string): SceneObject {
  const so = findSceneObjectByName(name)
  check(so !== undefined && !isNull(so), `scene object "${name}" not found`)
  return so as SceneObject
}

/** Child named `childName` anywhere under `rootName`. */
export function objUnder(rootName: string, childName: string): SceneObject {
  const so = findSceneObjectByName(childName, obj(rootName))
  check(so !== undefined && !isNull(so), `"${childName}" not found under "${rootName}"`)
  return so as SceneObject
}

export function textUnder(rootName: string, childName: string): Text {
  const t = objUnder(rootName, childName).getComponent("Component.Text") as Text
  check(!!t, `no Text on ${rootName}/${childName}`)
  return t
}

/** True when the object and all its ancestors are enabled. */
export function enabledInHierarchy(so: SceneObject): boolean {
  let cur: SceneObject | null = so
  while (cur && !isNull(cur)) {
    if (!cur.enabled) return false
    cur = cur.getParent()
  }
  return true
}

/** Whole-card "Content" interactable under one of the UI roots (built at runtime). */
export function contentInteractable(rootName: string): Interactable {
  const list = findInteractablesByName("Content", obj(rootName), true)
  check(list.length > 0, `no enabled "Content" Interactable under ${rootName}`)
  return list[0]
}

/** Creates the IK body interactor and waits for the avatar rig. Call inside run(). */
export async function makeIK(): Promise<IKBodyInteractor> {
  DiagnosticRecorder.getInstance().setPolicy("fallback")
  const ik = createIKInteractor()
  await ik.ready
  return ik
}

/** Counts of IK diagnostics so far, for a per-pinch reachability record. */
export function diagCount(): number {
  return DiagnosticRecorder.getInstance().getAll().length
}

/** Real IK pinch on a root's Content card; logs whether IK flagged a reach diagnostic. */
export async function pinch(ik: IKBodyInteractor, rootName: string, label: string): Promise<void> {
  const target = contentInteractable(rootName)
  const before = diagCount()
  const indirect = ik.right.isIndirect(target)
  await ik.trigger(target)
  const after = diagCount()
  log(`pinch ${label} on ${rootName}/Content: route=${indirect ? "indirect(ray)" : "direct(poke)"} newIkDiagnostics=${after - before}`)
}

export function printIkReport(scenario: string): void {
  const rec = DiagnosticRecorder.getInstance()
  const all = rec.getAll()
  log(`${scenario} IK diagnostics total=${all.length} hasErrors=${rec.hasErrors()}`)
  if (all.length > 0) print("[CC_IK_REPORT] " + rec.toReport())
}

export async function waitFor(pred: () => boolean, ms: number, what: string): Promise<void> {
  await waitUntil(pred, ms, () => `waiting for ${what}`)
}

/** Waits for the Lens to finish onStart (phase readable, ghost Content built). */
export async function waitLensReady(): Promise<void> {
  await waitFor(() => CounterCoachMain.instance !== null && main().getPhase() === "placing" &&
    findInteractablesByName("Content", obj("GhostOutlineRoot"), true).length > 0, 8000, "lens ready (placing + ghost Content)")
  await sleep(500)
}

/** Pinches the ghost and waits for the coach to be placed and the step card built. */
export async function placeCoach(ik: IKBodyInteractor): Promise<void> {
  await waitLensReady()
  await pinch(ik, "GhostOutlineRoot", "place")
  await waitFor(() => main().isPlaced() && main().getPhase() === "coaching", 4000, "phase=coaching after ghost pinch")
  await waitFor(() => findInteractablesByName("Content", obj("StepCardRoot"), true).length > 0, 4000, "StepCardRoot/Content built")
  await sleep(600)
}

/** Pinches the step card once and waits for currentStep to advance by 1 (or phase=complete on step 5). */
export async function advanceStep(ik: IKBodyInteractor): Promise<void> {
  const m = main()
  const from = m.getCurrentStep()
  await pinch(ik, "StepCardRoot", `step ${from} -> next`)
  if (from >= m.getTotalSteps()) {
    await waitFor(() => m.getPhase() === "complete", 3000, "phase=complete after final pinch")
  } else {
    await waitFor(() => m.getCurrentStep() === from + 1, 3000, `step ${from + 1}`)
  }
  await sleep(400)
}

export function blockRect(i: number): RoundedRectangle {
  const vis = objUnder("ProgressBarRoot", "Block" + i + "_vis")
  const r = vis.getComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
  check(!!r, `no RoundedRectangle on Block${i}_vis`)
  return r
}

/** Reads the rendered progress block look and classifies it as done/current/todo/unknown. */
export function renderedBlockStates(): string[] {
  const out: string[] = []
  for (let i = 0; i < TOTAL_STEPS; i++) {
    const r = blockRect(i)
    const bg = r.backgroundColor
    if (!r.border && colorClose(bg, LIME)) out.push("done")
    else if (!r.border && colorClose(bg, ORANGE)) out.push("current")
    // Classify to-do by fill + outline hue; outline opacity is checked separately (todoOutlineIssues).
    else if (r.border && isFaintWhite(bg) &&
      colorClose(new vec4(r.borderColor.x, r.borderColor.y, r.borderColor.z, 1), OUTLINE)) out.push("todo")
    else out.push(`unknown(bg=${fmtColor(bg)},border=${r.border},borderColor=${fmtColor(r.borderColor)})`)
  }
  return out
}

/** Faint near-white fill (to-do): white-ish RGB at low but non-zero alpha. */
function isFaintWhite(c: vec4): boolean {
  return c.x > 0.95 && c.y > 0.95 && c.z > 0.95 && c.w > 0.01 && c.w <= 0.4
}

/** To-do blocks whose outline is not full opacity (requirement: full-opacity outline + 8% fill). */
export function todoOutlineIssues(): string[] {
  const issues: string[] = []
  for (let i = 0; i < TOTAL_STEPS; i++) {
    const r = blockRect(i)
    if (r.border && Math.abs(r.borderColor.w - 1) > 0.03) issues.push(`Block${i} outline=${fmtColor(r.borderColor)}`)
  }
  return issues
}

export function expectedStates(step: number): string[] {
  const s: string[] = []
  for (let i = 1; i <= TOTAL_STEPS; i++) s.push(i < step ? "done" : i === step ? "current" : "todo")
  return s
}

export function worldPos(so: SceneObject): vec3 {
  return so.getTransform().getWorldPosition()
}

export function isDescendantOf(so: SceneObject, ancestor: SceneObject): boolean {
  let cur = so.getParent()
  while (cur && !isNull(cur)) {
    if (cur === ancestor) return true
    cur = cur.getParent()
  }
  return false
}

export {sleep, nextFrame}
