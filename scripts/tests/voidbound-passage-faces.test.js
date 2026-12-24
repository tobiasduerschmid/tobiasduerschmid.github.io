const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');

test('each on-camera reply after a repair has an animation for the current recording',async()=>{
  const { passages } = await import('../../js/voidbound/narrative.mjs');
  const { openingSources } = await import('../../js/voidbound/opening-sources.mjs');
  const { openingTracks, portraitCuts } = await import('../../js/voidbound/opening-acting.mjs');
  const takes = require('../../assets/voidbound/opening-cutaways.json');
  // A line recorded anew speaks by its word times until its track comes from Unreal.
  const awaited = new Set(['chart-dock-0']);
  const missing = [];
  for (const shot of Object.values(passages)) {
    const tracks = openingTracks(shot,takes);
    const cuts = portraitCuts(shot,tracks);
    if (shot.scene==='reunion') continue; // The final tableau has no portrait overlays.
    const recording = path.join(__dirname,'../../assets/voidbound/speech',shot.id+'.mp3');
    const hash = createHash('sha256').update(readFileSync(recording)).digest('hex');
    for (const [index,line] of shot.lines.entries()) {
      const clip = shot.id+'-'+index;
      const cut = cuts.find(c=>c.indices.includes(index) && c.person===line.person);
      const animated = cut?.lines.some(l=>l.clip===clip && l.track);
      if (hash!==openingSources[shot.id]?.mix || !cut || animated===awaited.has(clip)) missing.push(clip);
    }
  }
  assert.deepEqual(missing,[]);
});
