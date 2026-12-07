/**
 * Criterion 5: pinching on step 5 ("PINCH > FINISH") shows the Recipe Complete card with all 5
 * blocks lime, and pinching again closes the coach.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {
  TOTAL_STEPS, advanceStep, check, enabledInHierarchy, log, main, makeIK, nextFrame, obj, objUnder,
  pinch, placeCoach, printIkReport, renderedBlockStates, sleep, textUnder, waitFor,
} from "./CounterCoachLeafHelpers"

@component
export class CC5FinishCloseScenario extends Scenario {
  async run(): Promise<void> {
    const ik = await makeIK()
    await placeCoach(ik)
    const m = main()
    while (m.getCurrentStep() < TOTAL_STEPS) await advanceStep(ik)

    const hint = textUnder("StepCardRoot", "HintText").text
    log(`step 5: hintHook="${m.getHintText()}" shownHint="${hint}" recipeCompleteVisible=${m.isRecipeCompleteVisible()}`)
    check(hint === "PINCH > FINISH", `step 5 hint "${hint}"`)
    check(!m.isRecipeCompleteVisible(), "Recipe Complete visible before finishing")

    // Finish: sample every frame from the pinch until Recipe Complete is shown; the two cards
    // must never be visible together (neither the Content objects nor the visibility hooks).
    const rcRoot = obj("RecipeCompleteRoot")
    const stepContent = objUnder("StepCardRoot", "Content")
    const rcContent = (): SceneObject | undefined => {
      for (let i = 0; i < rcRoot.getChildrenCount(); i++) {
        if (rcRoot.getChild(i).name === "Content") return rcRoot.getChild(i)
      }
      return undefined
    }
    let sampling = true
    let frames = 0
    let overlapContent = 0
    let overlapHooks = 0
    let firstOverlap = ""
    let stepHiddenAtFrame = -1
    let rcShownAtFrame = -1
    const sampler = (async () => {
      while (sampling) {
        const sc = enabledInHierarchy(stepContent)
        const rcC = rcContent()
        const rc = rcC !== undefined && enabledInHierarchy(rcC)
        const hookStep = m.stepCardUI.isStepCardVisible()
        const hookRc = m.isRecipeCompleteVisible()
        if (sc && rc) { overlapContent++; if (!firstOverlap) firstOverlap = `content frame ${frames}` }
        if (hookStep && hookRc) { overlapHooks++; if (!firstOverlap) firstOverlap = `hooks frame ${frames}` }
        if (stepHiddenAtFrame < 0 && !sc && m.getPhase() === "complete") stepHiddenAtFrame = frames
        if (rcShownAtFrame < 0 && hookRc) rcShownAtFrame = frames
        frames++
        await nextFrame()
      }
    })()
    const tPinch = getTime()
    await pinch(ik, "StepCardRoot", "finish (step 5)")
    await waitFor(() => m.getPhase() === "complete", 2000, "phase=complete after finish pinch")
    log(`finish pinch: phase=${m.getPhase()} stepCardVisibleHook=${m.stepCardUI.isStepCardVisible()} recipeCompleteVisible=${m.isRecipeCompleteVisible()} (immediately)`)
    await waitFor(() => m.isRecipeCompleteVisible(), 2500, "isRecipeCompleteVisible() true")
    const tShown = getTime() - tPinch
    await sleep(300)
    sampling = false
    await sampler
    log(`card swap: sampledFrames=${frames} stepContentHiddenAtFrame=${stepHiddenAtFrame} recipeCompleteShownAtFrame=${rcShownAtFrame} shownAfter=${tShown.toFixed(3)}s(from pinch call) bothContentEnabledFrames=${overlapContent} bothHooksTrueFrames=${overlapHooks}${firstOverlap ? " first=" + firstOverlap : ""}`)
    check(overlapContent === 0, `step card Content and Recipe Complete Content enabled together on ${overlapContent} frames (${firstOverlap})`)
    check(overlapHooks === 0, `step card and Recipe Complete visibility hooks true together on ${overlapHooks} frames`)
    check(enabledInHierarchy(rcRoot), "RecipeCompleteRoot not enabled after reveal")
    check(!enabledInHierarchy(stepContent), "step card Content still enabled after reveal")
    await sleep(300)
    const hook = m.getProgressStates().join(",")
    const rendered = renderedBlockStates().join(",")
    log(`finish: phase=${m.getPhase()} recipeCompleteVisible=${m.isRecipeCompleteVisible()} rcRootEnabled=${enabledInHierarchy(rcRoot)} stepCardContentEnabled=${enabledInHierarchy(objUnder("StepCardRoot", "Content"))} timerVisible=${m.isTimerVisible()} hookStates=[${hook}] renderedStates=[${rendered}]`)
    check(m.getPhase() === "complete", `phase=${m.getPhase()}`)
    check(hook === "done,done,done,done,done", `hook states [${hook}]`)
    check(rendered === "done,done,done,done,done", `rendered states [${rendered}] (all 5 must be lime)`)

    // Close
    const cluster = obj("CoachCluster")
    const ghost = obj("GhostOutlineRoot")
    await pinch(ik, "RecipeCompleteRoot", "close recipe complete")
    await waitFor(() => m.isClosed(), 3000, "phase=closed")
    await waitFor(() => !cluster.enabled, 2000, "CoachCluster disabled")
    await sleep(300)
    log(`closed: phase=${m.getPhase()} clusterEnabled=${cluster.enabled} ghostEnabled=${ghost.enabled} recipeCompleteVisible=${m.isRecipeCompleteVisible()} progressVisible=${m.isProgressVisible()}`)
    check(!cluster.enabled, "CoachCluster still enabled after close")
    check(!ghost.enabled, "ghost reappeared after close")
    check(!m.isRecipeCompleteVisible(), "Recipe Complete still visible")
    printIkReport("CC5FinishClose")
  }
}
