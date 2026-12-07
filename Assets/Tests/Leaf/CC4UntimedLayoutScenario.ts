/**
 * Criterion 4 (part a): on untimed steps (1, 4, 5) the timer is hidden and the layout doesn't
 * shift. Records world positions of the step card, its inner rows, and the progress bar on every
 * step (timed and untimed) and requires them to be identical.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {
  TOTAL_STEPS, advanceStep, check, enabledInHierarchy, fmtVec, log, main, makeIK, objUnder,
  placeCoach, printIkReport, sleep, waitFor, worldPos,
} from "./CounterCoachLeafHelpers"

const TRACKED: Array<[string, string]> = [
  ["StepCardRoot", "Content"],
  ["StepCardRoot", "InnerCard"],
  ["StepCardRoot", "StepLabel"],
  ["StepCardRoot", "StepText"],
  ["StepCardRoot", "HintBox"],
  ["StepCardRoot", "TimedSlot"],
  ["ProgressBarRoot", "Content"],
  ["CoachCluster", "StoveTimerRoot"],
]

@component
export class CC4UntimedLayoutScenario extends Scenario {
  async run(): Promise<void> {
    const ik = await makeIK()
    await placeCoach(ik)
    const m = main()
    const timerContent = objUnder("StoveTimerRoot", "Content")
    const timedTag = objUnder("StepCardRoot", "TimedTag")
    let baseline: vec3[] | null = null
    const untimed = [1, 4, 5]

    for (let step = 1; step <= TOTAL_STEPS; step++) {
      check(m.getCurrentStep() === step, `on step ${m.getCurrentStep()} expected ${step}`)
      const isUntimed = untimed.indexOf(step) >= 0
      if (isUntimed) {
        await waitFor(() => !enabledInHierarchy(timerContent), 1500, `timer Content hidden on step ${step}`)
      } else {
        await waitFor(() => enabledInHierarchy(timerContent), 1500, `timer Content shown on step ${step}`)
      }
      await sleep(300)
      const pos = TRACKED.map(([r, c]) => worldPos(objUnder(r, c)))
      log(`step ${step} (${isUntimed ? "untimed" : "timed"}): timerVisibleHook=${m.isTimerVisible()} timerContentEnabled=${enabledInHierarchy(timerContent)} timerState=${m.getTimerState()} timedTagHook=${m.isTimedTagShown()} timedTagEnabled=${enabledInHierarchy(timedTag)}`)
      log(`step ${step} positions: ` + TRACKED.map(([r, c], i) => `${r}/${c}=${fmtVec(pos[i])}`).join(" "))
      check(m.isTimerVisible() === !isUntimed, `timer visible=${m.isTimerVisible()} on step ${step}`)
      check(m.isTimedTagShown() === !isUntimed, `TIMED tag=${m.isTimedTagShown()} on step ${step}`)
      if (baseline === null) {
        baseline = pos
      } else {
        let worst = 0
        let worstName = ""
        pos.forEach((p, i) => {
          const d = p.distance((baseline as vec3[])[i])
          if (d > worst) { worst = d; worstName = TRACKED[i].join("/") }
        })
        log(`step ${step} max layout shift vs step 1 = ${worst.toFixed(4)}cm (${worstName || "-"})`)
        check(worst < 0.05, `layout shifted ${worst.toFixed(3)}cm at ${worstName} on step ${step}`)
      }
      if (step < TOTAL_STEPS) await advanceStep(ik)
    }
    printIkReport("CC4UntimedLayout")
  }
}
