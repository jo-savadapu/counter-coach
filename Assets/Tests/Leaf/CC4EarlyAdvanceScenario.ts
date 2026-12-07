/**
 * Criterion 4 (part b): pinching while a timer is running advances the step and the timer fades
 * out. Step 2 -> 3 (early, timer restarts at 30 s "EGGS SETTING"), then step 3 -> 4 (early,
 * untimed): the timer must hide with a fade (Content stays enabled for a few frames, then disables).
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {
  advanceStep, check, enabledInHierarchy, log, main, makeIK, nextFrame, norm, objUnder, pinch,
  placeCoach, printIkReport, sleep, waitFor,
} from "./CounterCoachLeafHelpers"

@component
export class CC4EarlyAdvanceScenario extends Scenario {
  async run(): Promise<void> {
    const ik = await makeIK()
    await placeCoach(ik)
    const m = main()
    const timerContent = objUnder("StoveTimerRoot", "Content")
    const chimeStart = m.getChimePlayCount()

    await advanceStep(ik) // -> 2
    await waitFor(() => m.getTimerState() === "running" && enabledInHierarchy(timerContent), 1500, "step 2 timer running")
    await sleep(1000)
    const r2 = m.getTimerRemaining()
    check(r2 > 30, `step 2 remaining ${r2.toFixed(1)} before early pinch`)

    // Early pinch on step 2 (timed -> timed)
    await advanceStep(ik)
    log(`early pinch at step 2 (remaining ${r2.toFixed(1)}s): now step=${m.getCurrentStep()} timerState=${m.getTimerState()} remaining=${m.getTimerRemaining().toFixed(2)}`)
    check(m.getCurrentStep() === 3, `step after early pinch=${m.getCurrentStep()}`)
    check(m.getTimerState() === "running", `step 3 timer state=${m.getTimerState()}`)
    check(m.getTimerRemaining() > 27 && m.getTimerRemaining() <= 30, `step 3 timer starts at ${m.getTimerRemaining().toFixed(2)} (expected ~30)`)
    await sleep(300)
    const status = (objUnder("StoveTimerRoot", "Status").getComponent("Component.Text") as Text).text
    check(norm(status) === "EGGS SETTING", `step 3 status "${norm(status)}"`)

    // Early pinch on step 3 (timed -> untimed): timer must fade out
    await sleep(500)
    const r3 = m.getTimerRemaining()
    check(m.getTimerState() === "running" && r3 > 10, `step 3 timer not running before pinch (state=${m.getTimerState()} r=${r3.toFixed(1)})`)
    const pinchP = pinch(ik, "StepCardRoot", "early step 3 -> 4")
    // Sample every frame from the moment the step changes.
    await waitFor(() => m.getCurrentStep() === 4, 4000, "step 4")
    let framesStillEnabled = 0
    let t = 0
    const t0 = getTime()
    while (enabledInHierarchy(timerContent) && t < 3) {
      framesStillEnabled++
      await nextFrame()
      t = getTime() - t0
    }
    await pinchP
    log(`early pinch at step 3 (remaining ${r3.toFixed(1)}s): step=${m.getCurrentStep()} timerVisibleHook=${m.isTimerVisible()} timerState=${m.getTimerState()} contentStayedEnabledFor=${framesStillEnabled} frames / ${t.toFixed(3)}s then disabled=${!enabledInHierarchy(timerContent)}`)
    check(m.getCurrentStep() === 4, "did not advance to step 4")
    check(!m.isTimerVisible(), "timer still marked visible on step 4")
    check(!enabledInHierarchy(timerContent), "timer Content never hid after early advance")
    check(framesStillEnabled >= 3 && t >= 0.1 && t <= 1.0, `timer hide was not a fade (${framesStillEnabled} frames, ${t.toFixed(3)}s)`)
    check(m.getChimePlayCount() === chimeStart, "chime played on early advance")
    printIkReport("CC4EarlyAdvance")
  }
}
