import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {CC1PlaceScenario} from "./CC1PlaceScenario"
import {CC1WorldLockScenario} from "./CC1WorldLockScenario"
import {CC2StepsProgressScenario} from "./CC2StepsProgressScenario"
import {CC3TimerScenario} from "./CC3TimerScenario"
import {CC4UntimedLayoutScenario} from "./CC4UntimedLayoutScenario"
import {CC4EarlyAdvanceScenario} from "./CC4EarlyAdvanceScenario"
import {CC5FinishCloseScenario} from "./CC5FinishCloseScenario"

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    {id: "cc1_place_in_view", typename: CC1PlaceScenario.getTypeName()},
    {id: "cc1_world_locked", typename: CC1WorldLockScenario.getTypeName()},
    {id: "cc2_steps_progress", typename: CC2StepsProgressScenario.getTypeName()},
    {id: "cc3_step2_timer", typename: CC3TimerScenario.getTypeName()},
    {id: "cc4_untimed_hidden_layout", typename: CC4UntimedLayoutScenario.getTypeName()},
    {id: "cc4_early_advance_fade", typename: CC4EarlyAdvanceScenario.getTypeName()},
    {id: "cc5_finish_and_close", typename: CC5FinishCloseScenario.getTypeName()},
  ]
}
