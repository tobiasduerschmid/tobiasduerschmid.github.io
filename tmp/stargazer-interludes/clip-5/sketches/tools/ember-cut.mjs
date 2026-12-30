// Run from clip-5 with node sketches/tools/ember-cut.mjs.
// Derive this timing pass from the current cut, preserving the voice and score.
import {readFileSync, writeFileSync} from 'node:fs';
import {timelineOf} from '../js/clip5-script.mjs';
import {takes} from '../js/ember/cut.mjs';

const path = name => new URL('../assets/clip5/' + name + '.json', import.meta.url);
const read = name => JSON.parse(readFileSync(path(name), 'utf8'));
const production = read('film-2');
const board = read('draft-4e-board');
// The flight and the motion of the school need some travel during exposure.
// Keep the counted rays, the glass and the multi-set refractions pin sharp.
const shutter = new Map([[24,132],[31,127],[32,108],[33,104],[34,144],[44,99],[76,126]]);
const held = new Map([[13,.42],[14,.731],[17,.821],[22,.347],[24,.591],[26,.565],
  [31,.81],[32,.22],[33,.83],[34,.85],[44,.61],[66,.79],[76,.753]]);
const script = {
  ...production, title:'The Last Plate · Ember',
  shots:production.shots.map(shot => shot.scene in takes
    ? {...shot, scene:'ember-' + shot.scene,
        held:held.get(shot.number) ?? shot.held, shutterDegrees:shutter.get(shot.number)}
    : shot)
};
const original = timelineOf(production, board);
const cut = timelineOf(script, board);
if (cut.problems.length || cut.scenes.length !== original.scenes.length ||
    cut.scenes.some((shot, i) => shot.from !== original.scenes[i].from ||
                               shot.duration !== original.scenes[i].duration) ||
    cut.recorded !== original.recorded || cut.sound !== original.sound) {
  throw Error('The new camera moves must stay on the original audio clock.');
}
writeFileSync(path('film-ember'), JSON.stringify(script, null, 2) + '\n');
console.log(cut.scenes.length, 'shots,', cut.length, 'seconds,', cut.sound);
