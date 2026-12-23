// What the figures are sculpted and dressed for, read from the site's own modules: node movement.mjs <man|woman> <folder>
// Writes rest.json, the pose a figure is sculpted in, and cycle.json, every pose its clothes have to follow, 60 a second.
// A bone is written as its place and its three directions: ahead, right, up.
import fs from 'node:fs';
import path from 'node:path';

const PEOPLE = new URL('../../../js/stakeholder-interview/living-painting/scenes/residents-cooperative/people/', import.meta.url);
const load = file => import(new URL(file, PEOPLE));
const [, , who, folder] = process.argv;

const written = (bones, tidy = value => value) => Object.fromEntries(Object.entries(bones)
  .map(([name, bone]) => [name, [bone.at, ...bone.axes].map(values => values.map(tidy))]));
const posed = bones => written(bones, value => Number(value.toFixed(5)));

/** Her whole round of work, with the seconds before it, so that her clothes hang as they do when it starts again. */
async function herRound() {
  const [{boardPose}, {ROUND}] = await Promise.all([load('board-pose.mjs'), load('board-acts.mjs')]);
  const lead = 2.5;
  return Array.from({length: Math.round((lead + ROUND) * 60) + 1}, (_, i) =>
    ({t: i / 60 - lead, bones: posed(boardPose(ROUND - lead + i / 60))}));
}

/** Some steps of the front man, straight ahead on level ground. Both men wear their clothes as he does. */
async function hisSteps() {
  const [{createWay}, {createGait}, {walkerGone, walkerPose}, {MAN}, {nearMan}] =
    await Promise.all(['floor.mjs', 'gait.mjs', 'pose.mjs', 'skeleton.mjs', 'near.mjs'].map(load));
  const {walk, trolley: {wheelbase}} = nearMan;
  const way = createWay([{at: [0, -80], heading: 0}, {at: [0, -60], heading: 0}]);
  const build = {...nearMan.build, side: 0, looks: {aside: [], down: [[0, .01, 4]]}};
  const gait = createGait({...walk, end: way.length, straight: MAN.thigh + MAN.shank, strideAt: () => walk.stride.level});
  const plan = {way, gait, wheelbase, build};
  const poses = [];
  for (let t = 0; t < 4.6; t += 1 / 60) {
    const gone = 4 + walk.speed * t;
    poses.push({beat: gait.rhythm(walkerGone(plan, gone)).beat, bones: posed(walkerPose(plan, gone, 2).bones)});
  }
  return poses;
}

const isHer = who === 'woman';
const rest = isHer ? (await load('board-pose.mjs')).herRest() : (await load('skeleton.mjs')).restBones();
const cycle = await (isHer ? herRound() : hisSteps());
fs.writeFileSync(path.join(folder, 'rest.json'), JSON.stringify(written(rest)));
fs.writeFileSync(path.join(folder, 'cycle.json'), JSON.stringify(cycle));
console.log(who, cycle.length, 'poses');
