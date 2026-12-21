// The editor and its read-only server share the same recording list.
import { crewScenario } from '../../../js/voidbound/crew-dialogue.mjs';
import { listenScenario } from '../../../js/voidbound/exercises/dead-air.mjs';
import { missions, ending, engineer, pilot, captain, astrophysicist } from '../../../js/voidbound/voyage.mjs';
import { prologue } from '../../../js/voidbound/narrative.mjs';
import { portraitCuts } from '../../../js/voidbound/opening-acting.mjs';
import { performances } from '../../../js/voidbound/speech-cues.mjs';

const names = { hana:astrophysicist, engineer, pilot, captain };
export const recordings = new Map();

function add(group, clip, person, transcript, film) {
  if (!film && !Object.hasOwn(performances, clip)) return;
  const label = names[person].name + ' · ' + clip;
  recordings.set(clip, { group, label, person, transcript, ...film });
}

for (const [i, mission] of missions.entries()) {
  const group = 'Interview · ' + mission.title;
  const scenario = i === 0 ? listenScenario(crewScenario(i)) : crewScenario(i);
  for (const person of scenario.stakeholders) {
    add(group, 'intro-' + i + '-' + person.id, person.id, person.intro);
    for (const turn of person.turns) add(group, turn.id, person.id, turn.reply);
  }
}
for (const [i, mission] of missions.entries()) {
  add('Bridge', 'bridge-' + i, mission.speaker.portrait, mission.dialogue);
}
for (const plan of [{}, {voice:'full'}, {charts:'full'}]) {
  const scene = ending(plan, 0);
  add('Bridge', scene.clip, scene.speaker.portrait, scene.dialogue);
}
for (const shot of prologue) {
  const visible = new Set(portraitCuts(shot).flatMap(cut => cut.indices));
  for (const [index, line] of shot.lines.entries()) {
    if (visible.has(index)) add('Opening · ' + shot.title, shot.id + '-' + index,
      line.person, line.words, {shot, index});
  }
}
