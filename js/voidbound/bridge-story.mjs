import { exercises, exerciseForMission } from './exercise-registry.mjs';
import { missions, ending, stations } from './voyage.mjs';
import { passages } from './narrative.mjs';

export function currentMission(flow) {
  return flow.finished() ? undefined : sceneAt(flow.content().missionIndex);
}

// An exercise keeps the original mission's station and readings. Later exercises borrow the last pair.
export function sceneAt(index) {
  const registration = exerciseForMission(index);
  if (!registration) return undefined;
  const { id, title, objective, bridge } = registration.content;
  const mission = missions[index] ?? missions.at(-1);
  if (!bridge) return { ...mission, title, objective, clip: 'bridge-' + index };
  return {
    ...mission, title, objective, speaker: bridge.speaker, dialogue: bridge.dialogue,
    recap: bridge.recap ?? mission.recap, clip: bridge.clip ?? 'bridge-' + id,
  };
}

// A log entry's position must still match the mission whose decision it describes.
export function restoredMissions(finished) {
  const ids = [];
  for (const { content } of exercises) {
    if (content.missionIndex !== ids.length || !finished.includes(content.id)) break;
    ids.push(content.id);
  }
  return ids;
}

/** A film visit can finish a later mission first. Closing a gap also unlocks saved decisions beyond it. */
export async function updateDeployments({ deployed }, flow, completed) {
  if (completed) deployed[flow.content().missionIndex] = completed;
  for (const [index, id] of restoredMissions(flow.voyage().finished).entries()) {
    deployed[index] ??= await flow.entry(id);
  }
}

/** The log and Studio export need the same titles and decisions, with no empty slots. */
export function orderedDeployments({ deployed }) {
  return exercises.flatMap(({ content: { id, title, missionIndex } }) => {
    const entry = deployed[missionIndex];
    return entry ? [{ id, title, entry }] : [];
  });
}

// Last Light's plan still decides the ending after later deployments.
export function voyageEnding({ deployed, recovered }) {
  const plan = deployed.findLast(item => item?.plan)?.plan ?? {};
  return ending(plan, recovered.size);
}

// Dock only after the exercise that supplied the plan. Save the reunion for the end of the voyage.
export function passagesAfter(index, log, complete) {
  const names = [];
  if (log.deployed[index]?.plan) {
    const { clip } = voyageEnding(log);
    if (Object.hasOwn(passages, clip)) names.push(clip);
  }
  if (complete && log.recovered.size === Object.keys(stations).length) names.push('reunion');
  return names;
}
