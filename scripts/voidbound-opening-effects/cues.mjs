// Every moment of the opening film that can be heard, in seconds of the whole film, read from the film's own code.
const R = new URL('../../js/voidbound/', import.meta.url), use = name => import(new URL(name, R));
const { foleyCues } = await use('foley.mjs'), { timing, shotTime, dockStop } = await use('edit.mjs'), { openingAudio } = await use('opening-cues.mjs'), { prologue } = await use('narrative.mjs');
const { records, lastNumber, restart, primes, question, telescopes, starCues, boardEnd } = await use('reaction-cues.mjs'), { closeUpStart, memoryEnd } = await use('discovery.mjs'), { papers } = await use('newsprint.mjs');
const { dims, dimLength } = await use('count.mjs'), flight = await use('flight-clock.mjs'), { ringRuns } = await use('jump-drive.mjs'), { bursts } = await use('bay-light.mjs'), { coreWakes } = await use('core-light.mjs'), launch = await use('launch.mjs');
const { impeller } = await use('air-vent.mjs'), { weldLights } = await use('yard-arms.mjs'), { sceneTime } = await use('edit.mjs');
const voice = (id, at) => foleyCues[id].lines[0] - openingAudio[id].starts[0] + at, r = x => typeof x === 'number' ? +x.toFixed(3) : Array.isArray(x) ? x.map(r) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, r(v)]));
const cut = foleyCues.preface.start, dock = s => foleyCues.shipyard.start + shotTime('shipyard', s);
export const cues = r({
  shots: Object.fromEntries(prologue.map(({ id }) => [id, foleyCues[id].start])), end: foleyCues['your-watch'].start + (timing('your-watch').lead + timing('your-watch').tail)/1000 + openingAudio['your-watch'].duration,
  lines: prologue.flatMap(({ id, lines }) => lines.map((_, i) => { const s = openingAudio[id]; return [voice(id, s.starts[i]), voice(id, s.starts[i+1] ?? s.duration)]; })),
  hill: { closeUp: voice('lost', closeUpStart), leaves: voice('lost', memoryEnd - 1.95), gone: voice('lost', memoryEnd) },
  dims: { lost: dims(prologue[0]).map(t => voice('lost', t)), 'arrival-dark': dims(prologue.find(s => s.id === 'arrival-dark')).map(t => voice('arrival-dark', t)), length: dimLength },
  pen: [...records.slice(0, 4).map(g => [voice('lost', g.end), .3]), [voice('lost', lastNumber), .49], [voice('lost', restart - .12), .38], [voice('lost', records[4].end), .3]],
  papers: papers.filter(p => p[5] > -2).map(p => [voice('shipyard', primes + p[5] + .9), Math.sign(p[1] - 836)]), headline: voice('shipyard', question - .66 + 1.05),
  photo: { telescopes: voice('shipyard', telescopes), gone: voice('shipyard', starCues.large) }, yard: voice('shipyard', boardEnd),
  boat: launch.boatLeaves.map(dock), arms: [cut - 5.8, cut - 5.8 + .18, cut - 5.8 + 1.7], ignition: cut - 3.9, liftOff: cut - 3.2, cut, sunrise: [cut + 1.8, cut + 7.5], restOfOrbit: foleyCues.preface.start + timing('preface').lead/1000 + openingAudio.preface.starts[5],
  jump: { rings: ringRuns.map(x => [voice('crossing', x.start), voice('crossing', x.locked)]), command: voice('crossing', flight.jumpCommand), start: voice('crossing', flight.jumpStart), collapse: voice('crossing', flight.collapseStart), off: voice('crossing', flight.fieldOff), strike: voice('crossing', flight.hullStrike) },
  // How fast the fan turns, and how brightly the torches of the dock burn and where: 25 times a second.
  fan: Array.from({ length: 200 }, (_, i) => impeller(-1.5 + i/100).speed), fanFrom: voice('charter', -1.5),
  weld: Array.from({ length: 235 }, (_, i) => { const l = weldLights(sceneTime('shipyard', voice('shipyard', starCues.star) - 36.47 + i/25), false); let heat = 0, x = 0; for (let k = 0; k < l.length; k += 4) { heat += l[k+3]; x += l[k+3]*l[k]; } return [heat, heat ? x/heat : 0]; }), weldFrom: voice('shipyard', starCues.star),
  fansOff: foleyCues.charter.lines[0] - .05, breaker: foleyCues.charter.start + .12, sparks: bursts.map(b => [foleyCues["air-loss"].start + b.at, b.size]),
  core: coreWakes.steps.map(s => voice('kite', coreWakes.start + s)),
});
if (import.meta.url === 'file://' + process.argv[1]) console.log(JSON.stringify(cues, null, 1).replace(/\n\s+(?=[-\d\]])/g, ' '));
