/**
 * Criterion 3: on step 2 the stove timer appears and counts down from 60 s; at 10 s left it turns
 * chili red with "ALMOST!"; at 0 it turns lime with "DONE" and "PINCH > NEXT", pulses, and plays
 * one soft chime, without advancing on its own.
 * Uses debugSetTimerRemaining to jump near the thresholds and lets the real tick cross them.
 */
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {
  CHILI, LIME, advanceStep, check, colorClose, enabledInHierarchy, fmtColor, log, main, makeIK,
  norm, objUnder, placeCoach, printIkReport, sleep, textUnder, timerReadoutShown, waitFor,
} from "./CounterCoachLeafHelpers"

@component
export class CC3TimerScenario extends Scenario {
  async run(): Promise<void> {
    const ik = await makeIK()
    await placeCoach(ik)
    const m = main()
    const timerContent = objUnder("StoveTimerRoot", "Content")
    // Readout = Digits text + "s" Suffix text (suffix hidden on DONE). Digits carries the mode colour.
    const readout = textUnder("StoveTimerRoot", "Digits")
    const status = textUnder("StoveTimerRoot", "Status")
    const dial = objUnder("StoveTimerRoot", "TomatoDial")
    const audio = objUnder("CoachCluster", "StoveTimerRoot").getComponent("Component.AudioComponent") as AudioComponent

    check(!m.isTimerVisible(), "timer visible on step 1")
    await advanceStep(ik) // -> step 2
    check(m.getCurrentStep() === 2, "not on step 2")

    // Appears and starts at 60 s
    await waitFor(() => m.isTimerVisible() && enabledInHierarchy(timerContent), 1500, "timer Content shown on step 2")
    const r0 = m.getTimerRemaining()
    log(`step 2 timer shown: state=${m.getTimerState()} remaining=${r0.toFixed(2)} readout="${timerReadoutShown()}" status="${norm(status.text)}"`)
    check(m.getTimerState() === "running", `state=${m.getTimerState()}`)
    check(r0 > 55 && r0 <= 60, `remaining at show=${r0.toFixed(2)} (expected ~60)`)
    check(timerReadoutShown() === "60s" || timerReadoutShown() === "59s" || timerReadoutShown() === "58s" || timerReadoutShown() === "57s" || timerReadoutShown() === "56s", `readout "${timerReadoutShown()}"`)
    check(norm(status.text) === "PAN HEATING", `status "${norm(status.text)}"`)

    // Counts down in real time
    await sleep(2000)
    const r1 = m.getTimerRemaining()
    log(`after 2 s: remaining=${r1.toFixed(2)} readout="${timerReadoutShown()}" (delta=${(r0 - r1).toFixed(2)}s)`)
    check(r0 - r1 > 1.5 && r0 - r1 < 3.5, `countdown delta ${(r0 - r1).toFixed(2)}s over 2 s`)
    check(timerReadoutShown() === Math.ceil(r1) + "s" || timerReadoutShown() === Math.ceil(r1 + 0.1) + "s", `readout "${timerReadoutShown()}" vs remaining ${r1.toFixed(2)}`)

    // Cross 10 s via the real tick
    m.debugSetTimerRemaining(11)
    await waitFor(() => m.getTimerState() === "almost", 3000, "almost state (crossing 10 s)")
    await sleep(200)
    const almostColor = readout.textFill.color
    log(`almost: remaining=${m.getTimerRemaining().toFixed(2)} state=${m.getTimerState()} mode=${m.getTimerMode()} readout="${timerReadoutShown()}" status="${norm(status.text)}" readoutColor=${fmtColor(almostColor)}`)
    check(m.getTimerRemaining() <= 10.01, "entered almost above 10 s")
    check(norm(status.text) === "ALMOST!", `status "${norm(status.text)}"`)
    check(colorClose(almostColor, CHILI), `readout color ${fmtColor(almostColor)} is not chili red ${fmtColor(CHILI)}`)
    check(colorClose(status.textFill.color, CHILI), `status color ${fmtColor(status.textFill.color)} not chili red`)

    // Cross 0 via the real tick
    const chimeBefore = m.getChimePlayCount()
    m.debugSetTimerRemaining(1)
    await waitFor(() => m.getTimerState() === "done", 3000, "done state (crossing 0)")
    await sleep(150)
    const audioPlaying = audio ? audio.isPlaying() : false
    await sleep(150)
    const doneColor = readout.textFill.color
    log(`done: state=${m.getTimerState()} readout="${timerReadoutShown()}" status="${norm(status.text)}" readoutColor=${fmtColor(doneColor)} chimeDelta=${m.getChimePlayCount() - chimeBefore} audioPlayingRightAfter=${audioPlaying} audioTrack=${audio && audio.audioTrack ? audio.audioTrack.name : "none"}`)
    check(timerReadoutShown() === "DONE", `readout "${timerReadoutShown()}"`)
    check(m.getTimerReadout() === "DONE", `getTimerReadout() "${m.getTimerReadout()}"`)
    check(norm(status.text) === "PINCH > NEXT", `status "${norm(status.text)}"`)
    check(colorClose(doneColor, LIME), `readout color ${fmtColor(doneColor)} is not lime ${fmtColor(LIME)}`)
    check(m.getChimePlayCount() - chimeBefore === 1, `chime count delta=${m.getChimePlayCount() - chimeBefore}`)

    // Pulse: the dial scale oscillates
    let minS = 99
    let maxS = 0
    for (let i = 0; i < 30; i++) {
      const s = dial.getTransform().getLocalScale().x
      minS = Math.min(minS, s)
      maxS = Math.max(maxS, s)
      await sleep(50)
    }
    log(`pulse: dial scale min=${minS.toFixed(4)} max=${maxS.toFixed(4)} over 1.5 s`)
    check(maxS - minS > 0.02, "timer dial does not pulse in done mode")

    // No auto-advance, single chime
    await sleep(3000)
    log(`3 s after done: step=${m.getCurrentStep()} phase=${m.getPhase()} state=${m.getTimerState()} chimeDelta=${m.getChimePlayCount() - chimeBefore} timerVisible=${m.isTimerVisible()}`)
    check(m.getCurrentStep() === 2, `auto-advanced to step ${m.getCurrentStep()}`)
    check(m.getChimePlayCount() - chimeBefore === 1, "chime played more than once")
    check(m.isTimerVisible(), "timer hidden while done on step 2")
    printIkReport("CC3Timer")
  }
}
