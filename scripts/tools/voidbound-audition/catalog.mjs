// The editor and its read-only server share the same recording list.
import { readFileSync } from 'node:fs';
import { boardCrewLines } from '../../../js/voidbound/crew-clips.mjs';
import { crewScenario } from '../../../js/voidbound/crew-dialogue.mjs';
import { exercises } from '../../../js/voidbound/exercise-registry.mjs';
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
  // The crew's recorded turns as their file has them, and the turns an exercise adds with a recording of their own
  // (Dead Air's `coast`). A turn an exercise rewords is a new line, not a recording.
  const scenario = crewScenario(i);
  const exercise = exercises.find(item => item.content.missionIndex === i);
  const cast = exercise?.scenario(crewScenario(i)).stakeholders ?? [];
  for (const member of cast) {
    if (member.unrecorded) continue;
    const portrait = member.id === 'sophia' ? 'hana' : member.id;
    add(group, 'intro-' + i + '-' + member.id, portrait, member.intro);
  }
  const added = i === 0 ? listenScenario(crewScenario(i)).stakeholders : [];
  for (const person of scenario.stakeholders) {
    const intro = 'intro-' + i + '-' + person.id;
    if (!recordings.has(intro)) add(group, intro, person.id, person.intro);
    const own = new Set(person.turns.map(turn => turn.id));
    const extra = added.find(item => item.id === person.id)?.turns.filter(turn => !own.has(turn.id) && !turn.unrecorded) ?? [];
    for (const turn of [...person.turns, ...extra]) add(group, turn.id, person.id, turn.reply);
  }
}
for (const [i, mission] of missions.entries()) {
  add('Bridge', 'bridge-' + i, mission.speaker.portrait, mission.dialogue);
}
for (const { content } of exercises) {
  const { bridge } = content;
  if (bridge) add('Bridge', bridge.clip ?? 'bridge-' + content.id, bridge.speaker.portrait, bridge.dialogue);
}
for (const plan of [{}, {voice:'full'}, {charts:'full'}]) {
  const scene = ending(plan, 0);
  add('Bridge', scene.clip, scene.speaker.portrait, scene.dialogue);
}
// The crew's lines on Dead Air's board, each recording named by its words. A line that was reworded is recorded before
// it is solved, and the editor plays solves only.
const { clips:solved } = JSON.parse(readFileSync(new URL('../../../assets/voidbound/metahuman/index.json', import.meta.url), 'utf8'));
for (const { clip, person, text } of boardCrewLines) {
  if (solved.includes(clip)) add('Board · Dead Air', clip, person, text);
}
for (const shot of prologue) {
  const visible = new Set(portraitCuts(shot).flatMap(cut => cut.indices));
  for (const [index, line] of shot.lines.entries()) {
    if (visible.has(index)) add('Opening · ' + shot.title, shot.id + '-' + index,
      line.person, line.words, {shot, index});
  }
}
