const { test } = require('node:test');
const assert = require('node:assert/strict');

// Mara reports to the captain from the engine bay. This is what a viewer has
// to believe of her. Times are seconds of the voice.
const id = 'air-loss', fps = 60, degrees = radians => radians*180/Math.PI;
const every = (from,to) => Array.from({ length:Math.round((to-from)*fps)+1 },(_,i) => from+i/fps);
const reach = values => Math.max(...values)-Math.min(...values);

async function report() {
  const [actor,{ openingAudio },{ readings },{ timing },{ speechPhrases },{ receiverRig },{ receiverMeasurements }] =
    await Promise.all(['receiver-actor','opening-cues','film-readings','edit','articulation','receiver-rig','receiver-geometry']
      .map(name => import('../../js/voidbound/'+name+'.mjs')));
  const { lead, tail } = timing(id), { starts, duration } = openingAudio[id];
  const gaze = actor.receiverGaze('blackout'), eyes = actor.receiverEyes('blackout'), shot = t => t+lead/1000;
  const pose = t => actor.receiverPerformance('blackout',shot(t));
  const rig = receiverRig(receiverMeasurements('blackout')), bones = t => rig(pose(t).body);
  // Degrees: chin down, to the right of the picture, tipped to the right.
  const head = t => ['nod','turn','tilt'].map(axis => degrees(pose(t).body[axis]));
  const word = (line,name) => starts[line]+readings[id+'-'+line][1][name]/100;
  // Even the quick intake between “yesterday” and “I tested it” starts
  // a fresh thought, though it is too short for a full change of posture.
  const admission = word(2,'i');
  const phrases = [0,2].flatMap(line => speechPhrases(readings[id+'-'+line],starts[line],starts[line+1]))
    .flatMap(([from,to]) => from < admission && admission < to ? [[from,admission],[admission,to]] : [[from,to]]);
  return {
    pose, head, bones, word, phrases,
    // How far the lids have come down, 0 to 1.
    shut:t => eyes(shot(t),bones(t).skull,pose(t).eyes[2]).shut,
    first:-lead/1000, last:duration+tail/1000,
    look:t => gaze(shot(t)),
    speed(t) {
      const before = head(t-.5/fps);
      return Math.hypot(...head(t+.5/fps).map((x,i) => x-before[i]))*fps;
    },
  };
}

test('Mara’s head sets off softly and turns no faster than a calm head does', async () => {
  const { head, speed, word, first, last } = await report();
  const no = word(2,'no');
  const push = t => {
    const [before,now,after] = [t-1/fps,t,t+1/fps].map(head);
    return now.map((x,i) => (after[i]-2*x+before[i])*fps*fps);
  };
  // Shaking the head is quicker than anything else it does.
  for (const t of every(first+.1,last-.1).filter(t => t < no-.4 || t > no+1.1)) {
    assert.ok(speed(t) < 14, 'she turns with '+speed(t).toFixed(1)+'°/s at '+t.toFixed(2)+' s');
    // The start of a plain ramp changes the acceleration by 60 at once.
    const later = push(t+1/fps), jolt = Math.hypot(...push(t).map((x,i) => later[i]-x));
    assert.ok(jolt < 30, 'she gets a push of '+jolt.toFixed(0)+'°/s² at '+t.toFixed(2)+' s');
  }
});

test('her “no” is a swing and a half of about three degrees, and her lids sink with it', async () => {
  const { head, look, shut, word } = await report();
  const no = word(2,'no'), turn = t => head(t)[1];
  const back = every(no-.45,no+.95).filter(t => (turn(t)-turn(t-1/fps))*(turn(t+1/fps)-turn(t)) < 0);
  assert.equal(back.length,3,'turns back at '+back.map(t => t.toFixed(2)));
  const [full,last] = [1,2].map(i => Math.abs(turn(back[i])-turn(back[i-1])));
  assert.ok(full > 5.6 && full < 7.2, 'the full swing takes '+full.toFixed(1)+'°');
  assert.ok(last < full, 'the last swing is not smaller');
  assert.ok(back[0] < no+.1 && back[2] > no+.4 && back[2] < no+.8, 'the shake misses the word');
  assert.ok(shut(no+.05) > shut(no+.85)+.1, 'her lids stay up');
  assert.ok(shut(no+.85) < .1 && look(no+.85).down < .4, 'her eyes do not come back to him');
});

test('she reads her instruments awake, with her irises in sight', async () => {
  const { pose, look, shut, first, last } = await report();
  const reading = every(first,last).filter(t => look(t).down > .5 && pose(t).eyes[2] < .02);
  assert.ok(reading.length > 3*fps, 'she looks down for only '+(reading.length/fps).toFixed(1)+' s');
  for (const t of reading) assert.ok(shut(t) < .24, 'her lids are down by '+shut(t).toFixed(2)+' at '+t.toFixed(2)+' s');
});

test('Mara blinks on the glance up, holds his gaze after the report and closes her eyes longer after “myself”', async () => {
  const { shut, word } = await report();
  const contact = (from,to) => every(from,to).filter(t => shut(t) > .998);
  const we = word(0,'we'), myself = word(2,'myself'), cabins = word(3,'cabins');
  const glance = contact(we-.45,we);
  assert.ok(glance.length >= 1 && glance.length < .09*fps, 'her lids should meet briefly');
  assert.ok(shut(we) < .1, 'she is looking at him as she reports the loss');
  const handover = every(word(0,'controller')+.5,word(1,'backup')-.46);
  assert.ok(handover.every(t => shut(t) < .3), 'a stray blink interrupts the handover');
  const held = contact(myself+.6,cabins-.1);
  assert.ok(held.length > .09*fps && held.length < .25*fps, 'she pauses with eyes shut on the exhale');
  assert.ok(shut(cabins) < .1, 'she sees him again when he replies');
});

// Looks that take the head along, with the word they belong to.
const glances = [[0,'we'],[1,'backup'],[2,'i'],[3,'cabins'],[3,'reserve']];

test('her eyes arrive before her head sets off, and the head follows at once', async () => {
  const { head, look, word } = await report();
  for (const [line,name] of glances) {
    const about = word(line,name), away = t => Math.hypot(look(t).look-look(about-.8).look,look(t).down-look(about-.8).down);
    const landed = every(about-.8,about+.3).find(t => away(t) > .4);
    assert.ok(landed, 'no look comes with “'+name+'”');
    const from = head(landed-.05), moved = t => Math.hypot(...head(t).map((x,i) => x-from[i]));
    const whole = moved(landed+.9);
    assert.ok(whole > 1.5, '“'+name+'” moves only her eyes');
    const starts = every(landed-.05,landed+.9).find(t => moved(t) > .1*whole);
    assert.ok(starts > landed && starts < landed+.35, 'the head follows “'+name+'” after '+(starts-landed).toFixed(2)+' s');
  }
});

test('when she reads, her eyes, her lids and her chin go down', async () => {
  const { head, look, shut, word } = await report();
  for (const [reads,looksUp] of [[word(1,'backup')+.6,word(1,'backup')-.5],[word(2,'myself')+.3,word(2,'worked')],
    [word(3,'air')+.3,word(3,'twenty')]]) {
    assert.ok(look(reads).down > .6 && look(looksUp).down < .4, 'her eyes');
    assert.ok(shut(reads) > .1 && shut(looksUp) < .1, 'her lids: '+shut(reads).toFixed(2)+' after '+shut(looksUp).toFixed(2));
    const nod = head(reads)[0]-head(looksUp)[0];
    assert.ok(nod > 2, 'her chin: '+nod.toFixed(1)+'°');
  }
});

test('the breath goes out and her shoulders drop as she says who tested it', async () => {
  const { bones, word } = await report();
  const { camera } = await import('../../js/voidbound/receiver-rig.mjs');
  const { receiverMeasurements } = await import('../../js/voidbound/receiver-geometry.mjs');
  const [x,y,z] = camera(receiverMeasurements('blackout').shoulder);
  const height = t => {
    const { chest } = bones(t);
    return chest[1]*x+chest[5]*y+chest[9]*z+chest[13];
  };
  const drawn = Math.min(...every(word(2,'i')-.3,word(2,'i')+.2).map(height));
  const dropped = height(word(2,'myself')+1)-drawn;
  assert.ok(dropped > 5 && dropped < 16, 'the shoulder drops by '+dropped.toFixed(1)+' px');
});

test('no part of her arms looks longer or shorter while she reports', async () => {
  const { bones, first, last } = await report();
  const { camera, focus, lens } = await import('../../js/voidbound/receiver-rig.mjs');
  const { receiverMeasurements } = await import('../../js/voidbound/receiver-geometry.mjs');
  const mara = receiverMeasurements('blackout'), { brace } = mara;
  // Where the picture shows a joint that a bone carries.
  const drawn = (bone,joint) => {
    const [x,y,z] = camera(joint);
    const [X,Y,Z] = [0,1,2].map(i => bone[i]*x+bone[i+4]*y+bone[i+8]*z+bone[i+12]);
    return [X,Y].map((v,i) => focus[i]+(v-focus[i])*lens/(lens-Z));
  };
  const parts = {
    hand:['hand',mara.tip,mara.wrist], forearm:['forearm',mara.wrist,mara.elbow], 'upper arm':['sleeve',mara.elbow,mara.shoulder],
    'planted forearm':['lowerBrace',brace.wrist,brace.elbow], 'planted upper arm':['upperBrace',brace.elbow,brace.shoulder],
  };
  const report24 = Array.from({ length:Math.floor((last-first)*24) },(_,i) => bones(first+i/24));
  for (const [name,[bone,from,to]] of Object.entries(parts)) {
    const lengths = report24.map(pose => {
      const [[x,y],[u,v]] = [from,to].map(joint => drawn(pose[bone],joint));
      return Math.hypot(u-x,v-y);
    });
    const change = reach(lengths)/Math.max(...lengths);
    assert.ok(change < .025, 'her '+name+' changes by '+(100*change).toFixed(1)+' %');
  }
});

test('her raised wrist gives way when her chin goes down', async () => {
  const { bones, head, first, last } = await report();
  // By how many degrees the hand has turned against the forearm since the photograph.
  const bend = t => {
    const { hand, forearm } = bones(t), axes = [0,1,2];
    const trace = axes.reduce((sum,i) => sum+axes.reduce((part,k) => part+hand[4*i+k]*forearm[4*i+k],0),0);
    return degrees(Math.acos(Math.min(1,(trace-1)/2)));
  };
  const all = every(first,last), nodding = all.filter(t => head(t)[0] > 4.5).map(bend);
  assert.ok(nodding.length > fps/4 && Math.min(...nodding) > 3, 'it bends by only '+Math.min(...nodding).toFixed(1)+'°');
  assert.ok(Math.max(...all.map(bend)) < 8, 'it bends by '+Math.max(...all.map(bend)).toFixed(1)+'°');
});

test('sparks land on the edge of the monitor that hides them', async () => {
  const { bayOutlines, monitorEdge } = await import('../../js/voidbound/bay-outlines.mjs');
  assert.ok(bayOutlines.near.includes(monitorEdge.map(point => 'L'+point.join(' ')).join(' ')));
});

test('her lips part for the breath before she speaks', async () => {
  const { pose, phrases } = await report();
  for (const [from] of phrases) {
    const [,part,,press] = pose(from-.1).action;
    assert.ok(part > .2 && press < .15, 'before '+from.toFixed(2)+' s: apart '+part.toFixed(2)+', pressed '+press.toFixed(2));
  }
});

const expression = ({ eyes:[,,,brow], action:[,,corners,press], emotion:[inner,tilt,lids] }) => ({ brow, inner, tilt, lids, corners, press });

test('a feeling is there with the breath before the words, and stays until the cut', async () => {
  const { pose, phrases, last } = await report();
  const size = face => Math.hypot(face.brow,face.inner,face.lids,face.corners);
  for (const [from,to] of phrases) {
    const strongest = Math.max(...every(from,to).map(t => size(expression(pose(t)))));
    const before = size(expression(pose(from-.1)));
    assert.ok(before > .4*strongest, 'she begins at '+from.toFixed(2)+' s with '+(before/strongest).toFixed(2)+' of it');
  }
  const [then,atTheCut] = [last-1,last].map(t => size(expression(pose(t))));
  assert.ok(atTheCut > .9*then, 'she lets go before the cut');
});

test('no expression of hers stands still', async () => {
  const { pose, first, last } = await report();
  for (const from of every(first,last-.5).filter((_,i) => i%6 === 0)) {
    const faces = every(from,from+.5).map(t => expression(pose(t)));
    const alive = Object.keys(faces[0]).filter(key => reach(faces.map(face => face[key])) > .012);
    assert.ok(alive.length >= 2, 'only '+(alive.join() || 'nothing')+' moves in the half second from '+from.toFixed(2)+' s');
  }
});

test('she blinks at uneven distances, and never on the first word of a phrase', async () => {
  const { pose, phrases, first, last } = await report();
  const shut = t => pose(t).eyes[2] > .7;
  const blinks = every(first+1/fps,last).filter(t => shut(t) && !shut(t-1/fps));
  assert.ok(blinks.length >= 5 && blinks[0] > first+.6, 'blinks at '+blinks.map(t => t.toFixed(2)));
  for (const [from] of phrases) for (const blink of blinks) {
    assert.ok(blink < from-.1 || blink > from+.3, 'she blinks on the word at '+from.toFixed(2)+' s');
  }
  const gaps = blinks.slice(1).map((t,i) => t-blinks[i]);
  assert.ok(reach(gaps) > 1, 'every '+gaps.map(gap => gap.toFixed(1))+' s');
});

test('the lamps rise faster than they fade and are dark for a moment', async () => {
  const { alarm } = await import('../../js/voidbound/bay-light.mjs');
  const light = every(0,3.4).map(alarm), brightest = light.indexOf(Math.max(...light));
  assert.ok(Math.min(...light) < .01 && light[brightest] > .99);
  const darkAgain = light.findIndex((v,i) => i > brightest && v < .01);
  assert.ok(brightest/fps > .4 && (darkAgain-brightest)/fps > 2*brightest/fps, 'they fade as fast as they rise');
});

test('outside her window the star counts on where the arrival left it, until the last picture', async () => {
  const [{ prologue },{ beat, dimLength, dimming, dims },{ countCaptions }] = await Promise.all(['narrative','count','foley']
    .map(name => import('../../js/voidbound/'+name+'.mjs')));
  const { openingAudio } = await import('../../js/voidbound/opening-cues.mjs');
  const [arrival,shot] = ['arrival-dark',id].map(name => prologue.find(scene => scene.id === name));
  const prime = n => n > 1 && Array.from({ length:n-2 },(_,i) => i+2).every(d => n%d);
  let last = arrival.count.at(-1);
  for (const size of shot.count) {
    do last++; while (!prime(last));
    assert.equal(size,last);
  }
  const times = dims(shot), steps = times.slice(1).map((at,i) => at-times[i]);
  const whole = shot.count[0]+shot.count[1];
  assert.ok(times.length >= whole, 'one can count two groups to their ends');
  assert.ok(steps.every(step => step > beat-.001) && openingAudio[id].duration-times.at(-1) < 1, 'it goes on to the end');
  // Nobody in the room follows it, so the film does not point at it, and the
  // light swells and fades slower than on the bridge, at the same moments.
  assert.ok(!countCaptions[id] && shot.unspoken);
  for (const at of times) assert.ok(dimming(shot,at+dimLength/2) > .99,'no dim at '+at);
  const steepest = scene => {
    const pictures = Array.from({ length:60*12 },(_,i) => dimming(scene,i/60));
    return Math.max(...pictures.slice(1).map((dim,i) => Math.abs(dim-pictures[i])));
  };
  assert.ok(steepest(shot) < .65*steepest(arrival),`${steepest(shot)} against ${steepest(arrival)} on the bridge`);
});

test('the torn cable spits before she speaks and in her silences, and never flashes', async () => {
  const { arcLight, pops } = await import('../../js/voidbound/bay-light.mjs');
  const { phrases, first, last } = await report();
  const bursts = pops.filter(({ size }) => size > .1), strongest = bursts.reduce((a,b) => b.size > a.size ? b : a);
  for (const { at } of bursts) {
    const t = at+first;
    assert.ok(phrases.every(([from,to]) => t < from || t > to), 'it spits into her words at '+t.toFixed(2)+' s');
  }
  // One hears the crackle in the second before the first word.
  assert.ok(strongest.at < -first, 'the strongest burst has no sound');
  assert.ok(bursts.some(({ at }) => at > -first+3), 'after the cut nothing bursts any more');
  // Single drops keep the cable alive, never in one rhythm.
  const falls = pops.map(({ at }) => at).sort((a,b) => a-b), waits = falls.slice(1).map((at,i) => at-falls[i]);
  assert.ok(Math.max(...waits) < 1.5, 'the cable is dead for '+Math.max(...waits).toFixed(1)+' s');
  assert.ok(reach(waits) > .5, 'it drips like a clock');
  // WCAG 2.2, 2.3.1: at most three flashes in any second.
  const light = every(0,last-first).map(arcLight);
  const flashes = light.flatMap((v,i) => i && i<light.length-1 && v > light[i-1] && v >= light[i+1] && v > .1 ? [i/fps] : []);
  assert.ok(flashes.length >= 2, 'nothing burns at the cut');
  for (const from of flashes) {
    assert.ok(flashes.filter(t => t >= from && t < from+1).length <= 3, 'more than three flashes from '+from.toFixed(2)+' s');
  }
});

test('only a small device sees the planet outside her window coarsely', async () => {
  const { windowUnit } = await import('../../js/voidbound/bay-window.mjs');
  for (const width of [1280,1920,3456]) assert.equal(windowUnit(1672/width,false),1672/width,'one texel for each pixel of the film');
  for (const width of [640,1280]) assert.ok(windowUnit(1672/width,true) > 2,'few texels to paint');
});
