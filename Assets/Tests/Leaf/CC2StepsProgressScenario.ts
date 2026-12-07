/**
 * Criterion 2: each pinch on the step card advances through all 5 steps, and the progress bar
 * shows lime for done, orange for current and outline for to-do. Checks both the Lens hook
 * (getProgressStates) and the rendered block colors on ProgressBarRoot/BlockN_vis.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {
  STEP_TEXTS, TOTAL_STEPS, advanceStep, check, expectedStates, log, main, makeIK, placeCoach,
  norm, printIkReport, renderedBlockStates, textUnder, todoOutlineIssues,
} from "./CounterCoachLeafHelpers"

@component
export class CC2StepsProgressScenario extends Scenario {
  async run(): Promise<void> {
    const ik = await makeIK()
    await placeCoach(ik)
    const m = main()
    check(m.getTotalSteps() === TOTAL_STEPS, `total steps=${m.getTotalSteps()}`)
    const outlineIssues: string[] = []

    for (let step = 1; step <= TOTAL_STEPS; step++) {
      check(m.getCurrentStep() === step, `currentStep=${m.getCurrentStep()} expected ${step}`)
      const label = m.getStepLabel()
      const shownLabel = textUnder("StepCardRoot", "StepLabel").text
      const shownText = textUnder("StepCardRoot", "StepText").text
      const hook = m.getProgressStates().join(",")
      const rendered = renderedBlockStates().join(",")
      const want = expectedStates(step).join(",")
      const footer = textUnder("ProgressBarRoot", "StepLabel").text
      log(`step ${step}: label="${label}" shownLabel="${shownLabel}" footer="${footer}" text="${norm(shownText)}" hookStates=[${hook}] renderedStates=[${rendered}]`)
      check(shownLabel.toUpperCase().includes(`STEP ${step} OF ${TOTAL_STEPS}`), `step label "${shownLabel}"`)
      // Shown text carries display-only line breaks; compare content. getStepText() keeps the original.
      check(norm(shownText) === STEP_TEXTS[step - 1], `shown step text "${norm(shownText)}"`)
      check(m.getStepText() === STEP_TEXTS[step - 1], `getStepText() "${m.getStepText()}"`)
      check(norm(footer) === `${step}/${TOTAL_STEPS}`, `progress footer "${footer}" (expected "${step}/${TOTAL_STEPS}")`)
      check(hook === want, `hook progress [${hook}] != [${want}]`)
      check(rendered === want, `rendered progress [${rendered}] != [${want}]`)
      check(m.isProgressVisible(), "progress bar hidden")
      const oi = todoOutlineIssues()
      if (oi.length > 0) outlineIssues.push(`step ${step}: ${oi.join(" ")}`)
      await advanceStep(ik)
    }
    check(m.getPhase() === "complete", `phase after step 5 pinch=${m.getPhase()}`)
    log(`after final pinch: phase=${m.getPhase()}`)
    log(`to-do outline opacity issues: ${outlineIssues.length === 0 ? "none" : outlineIssues.join(" | ")}`)
    printIkReport("CC2StepsProgress")
    check(outlineIssues.length === 0, `to-do block outline is not full opacity: ${outlineIssues[0]}`)
  }
}
