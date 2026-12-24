const { test, before } = require('node:test');
const assert = require('node:assert/strict');

let createBodyTrack;
before(async () => ({ createBodyTrack } = await import('../../js/face-engine/body-track.mjs')));

const degrees = radians => radians*180/Math.PI;
const fps = 60;
const seeds = Array.from({length:40},(_,i)=>i+1);
const phrases = [[.2,2.1],[2.5,4.4],[4.9,8]];
const beats = [
  {at:.6,size:1},{at:1.7,size:.6},{at:3,size:1},{at:4.1,size:.7},
  {at:5.4,size:.9},{at:6.6,size:.5},{at:7.5,size:1},
];

// Which weaker words a seed leaves out, as the performance was specified.
const hash = n => { const x=Math.sin(n*12.9898)*43758.5453; return x-Math.floor(x); };
const passesOver = (seed,{size},i) => size<.75 && hash(seed*5.1+4.9*i)<.35;

const times = (from,to,rate=fps) =>
  Array.from({length:Math.round((to-from)*rate)+1},(_,i)=>from+i/rate);
const spoken = () => phrases.flatMap(([from,to])=>times(from,to));
const quantile = (values,q) => [...values].sort((a,b)=>a-b)[Math.floor(q*(values.length-1))];
const median = values => quantile(values,.5);

// Degrees per second of the direction the face points in.
function speed(track,t) {
  const a=track(t-.5/fps), b=track(t+.5/fps);
  return degrees(Math.hypot(b.pitch-a.pitch,b.yaw-a.yaw))*fps;
}
const stillShare = speeds => speeds.filter(v=>v<.5).length/speeds.length;

function assertWithinFittedView(track,range,label) {
  for (const t of range) {
    const { pitch, yaw, roll }=track(t);
    const at=label+' at '+t.toFixed(2)+' s';
    assert.ok(Math.abs(degrees(pitch))<=2.6,at+': pitch '+degrees(pitch));
    assert.ok(Math.abs(degrees(yaw))<=2.6,at+': yaw '+degrees(yaw));
    assert.ok(Math.abs(degrees(roll))<=1.5,at+': roll '+degrees(roll));
  }
}

test('the same moment gives the same body after sampling elsewhere', () => {
  const follow=createBodyTrack({seed:2,phrases,beats});
  const people=[
    createBodyTrack({seed:3,phrases,beats}),
    createBodyTrack({seed:4,follow,nods:[2.1,4.4,8]}),
  ];
  for (const track of people) for (const t of [-30,0,3.1,4.9,700]) {
    const first=track(t);
    for (const elsewhere of [900,2,-5,t+.01]) track(elsewhere);
    assert.deepEqual(track(t),first);
    assert.ok(Object.values(first).every(Number.isFinite),'defined at '+t);
  }
});

test('a speaker keeps moving, calmly and close to the fitted view', () => {
  const still=seeds.map(seed=>{
    const track=createBodyTrack({seed,phrases,beats});
    const fastest=Math.max(...times(-1,10).map(t=>speed(track,t)));
    assert.ok(fastest<=20,'seed '+seed+' peaks at '+fastest+' deg/s');
    assertWithinFittedView(track,times(-1,10),'seed '+seed);
    return stillShare(spoken().map(t=>speed(track,t)));
  });
  assert.ok(median(still)<=.2,'median still share '+median(still));
  assert.ok(Math.max(...still)<=.4,'worst still share '+Math.max(...still));
});

// The same stressed words so far apart that no stroke runs into the next.
const apart = beats.map(({size},i) => ({ at:5*i+2, size }));

// What the stressed words of a take add to the body: angles in degrees and
// the brow in pose units.
function emphasis(seed,words) {
  const stressed=createBodyTrack({seed,phrases,beats:words}), plain=createBodyTrack({seed,phrases});
  return t => {
    const a=stressed(t), b=plain(t);
    return { pitch:degrees(a.pitch-b.pitch), yaw:degrees(a.yaw-b.yaw), roll:degrees(a.roll-b.roll), brow:a.brow-b.brow };
  };
}

// The stroke on each word that this person marks: its height, when it
// begins and is highest in seconds from the word, and what it looks like.
function strokes(seed) {
  const added=emphasis(seed,apart);
  return apart.filter((beat,i)=>!passesOver(seed,beat,i)).map(({at})=>{
    const range=times(at-1,at+1.5,240), brows=range.map(t=>added(t).brow);
    const top=Math.max(...brows), highest=range[brows.indexOf(top)];
    const { pitch, yaw, brow }=added(highest);
    const kind=pitch<0 ? 'lift' : Math.abs(yaw)>pitch ? 'turn' : brow/pitch>.2 ? 'brow' : 'dip';
    return { kind, pitch, yaw, brow, begins:range[brows.findIndex(b=>b>.02*top)]-at, highest:highest-at };
  });
}

test('however lively somebody is, their head never tilts sideways further than a neck does in speech', () => {
  for (const energy of [1,1.4]) for (const seed of seeds) {
    const track=createBodyTrack({seed,phrases,beats,energy});
    const furthest=Math.max(...times(0,phrases.at(-1)[1]).map(t=>Math.abs(degrees(track(t).roll))));
    assert.ok(furthest<=1.5,`seed ${seed}, energy ${energy}: ${furthest} degrees`);
  }
});

test('the head or the brows mark each stressed word', () => {
  const usual=median(seeds.flatMap(seed=>{
    const plain=createBodyTrack({seed,phrases});
    return spoken().map(t=>speed(plain,t));
  }));
  const peaks=[];
  for (const seed of seeds) {
    const added=emphasis(seed,apart), marked=apart.filter((beat,i)=>!passesOver(seed,beat,i));
    strokes(seed).forEach(({kind,brow},i)=>{
      const { at, size }=marked[i], name=`seed ${seed}, a ${kind} at ${at}`;
      // A weaker word gets a smaller mark.
      if (kind==='brow') return assert.ok(brow>.08*size,`${name}: brow ${brow}`);
      const peak=Math.max(...times(at-.6,at+.6).map(t=>{
        const a=added(t-.5/fps), b=added(t+.5/fps);
        return fps*Math.hypot(b.pitch-a.pitch,b.yaw-a.yaw);
      }));
      assert.ok(peak>=usual*size,`${name}: ${peak} against ${usual} deg/s`);
      peaks.push(peak);
    });
  }
  assert.ok(median(peaks)>=2*usual,`half of the strokes stay below ${median(peaks)} against ${usual} deg/s`);
});

test('a word that only the brows mark can be seen, on every portrait', () => {
  // One unit lifts the brows of Minho and Mara by about 7 pixels in the
  // film and those of Sophia and Malik by about half as much.
  const lifts=brows=>seeds.flatMap(seed=>{
    const words=apart.map(({at})=>({at,size:1}));
    const marked=createBodyTrack({seed,phrases,beats:words,brows}), plain=createBodyTrack({seed,phrases});
    return words.map(({at})=>times(at-.2,at+.4).map(t=>{
      const a=marked(t), b=plain(t);
      return { brow:a.brow-b.brow, pitch:Math.abs(degrees(a.pitch-b.pitch)) };
    }).reduce((most,now)=>now.brow>most.brow ? now : most)).filter(({brow,pitch})=>brow>.4*brows*pitch).map(({brow})=>brow);
  });
  const shown=lifts(1);
  assert.ok(shown.length>seeds.length,'words marked by the brows: '+shown.length);
  assert.ok(median(shown)>=.17 && median(shown)<=.25,'usual lift '+median(shown));
  assert.ok(Math.max(...shown)<=.35,'largest lift '+Math.max(...shown));
  const stiff=lifts(2);
  assert.equal(stiff.length,shown.length);
  stiff.forEach((lift,i)=>assert.ok(Math.abs(lift-2*shown[i])<1e-9));
});

test('a person marks the words in different ways and at different speeds', () => {
  const varieties=seeds.map(seed=>{
    const taken=strokes(seed), kinds=taken.map(({kind})=>kind);
    assert.ok(new Set(kinds).size>=3,`seed ${seed}: ${kinds}`);
    assert.ok(kinds.every((kind,i)=>kind!==kinds[i-1]),`seed ${seed} repeats: ${kinds}`);
    const lengths=taken.map(({begins,highest})=>highest-begins);
    const variety=Math.max(...lengths)/Math.min(...lengths);
    assert.ok(variety>=1.15,`seed ${seed}: the slowest stroke takes ${variety} times as long`);
    return variety;
  });
  assert.ok(median(varieties)>=1.4,'usually the slowest takes '+median(varieties)+' times as long');
});

test('a stroke on a stressed word starts softly', () => {
  const h=1/fps;
  for (const seed of seeds) {
    const added=emphasis(seed,beats);
    for (const t of times(-1,10)) {
      const [a,b,c]=[t-h,t,t+h].map(added);
      const force=Math.hypot(...['pitch','yaw','roll'].map(k=>a[k]-2*b[k]+c[k]))/h**2;
      assert.ok(force<110,`seed ${seed} at ${t}: ${force} deg/s²`);
    }
  }
});

test('a dip is lowest just after its word', () => {
  const dips=seeds.flatMap(strokes).filter(({kind})=>kind==='dip');
  assert.ok(dips.length>seeds.length,'dips '+dips.length);
  for (const { highest } of dips) assert.ok(highest>=0 && highest<=.25,'lowest '+highest+' s after the word');
  const deep=dips.filter(({pitch})=>pitch>.5).length/dips.length;
  assert.ok(deep>.7,`${deep} of the dips can be seen`);
});

test('the head takes its next place on the side the eyes went to, and leans there', () => {
  const said=[[0,1.6],[2.1,4]];
  for (const seed of seeds) {
    // Somebody who has not begun to speak only sways.
    const swaying=createBodyTrack({seed,phrases:[[60,61]]});
    const place=(turns,axis='yaw')=>degrees(createBodyTrack({seed,phrases:said,turns})(3.5)[axis]-swaying(3.5)[axis]);
    for (const axis of ['yaw','roll']) {
      const usual=Math.abs(place([],axis));
      for (const side of [-1,1]) {
        const there=side*place([{at:2,side}],axis);
        assert.ok(there>=usual-.1,`seed ${seed}, side ${side}: ${axis} of ${there} degrees, usually ${usual}`);
      }
    }
    // Eyes that are back at once leave the head where it was.
    const before=degrees(createBodyTrack({seed,phrases:said})(1.8).yaw-swaying(1.8).yaw);
    const stayed=place([{at:1.9,side:1},{at:2.3,side:-1}]);
    assert.ok(Math.abs(stayed-before)<.1,`seed ${seed} moves from ${before} to ${stayed}`);
  }
});

test('a silent person is calmer but never frozen', () => {
  const still=seeds.map(seed=>{
    const track=createBodyTrack({seed});
    const speeds=times(0,12).map(t=>speed(track,t));
    assert.ok(Math.max(...speeds)<=6,'seed '+seed+' peaks at '+Math.max(...speeds)+' deg/s');
    assertWithinFittedView(track,times(0,12),'seed '+seed);
    return stillShare(speeds);
  });
  assert.ok(median(still)<=.4,'median still share '+median(still));
  assert.ok(Math.max(...still)<=.5,'worst still share '+Math.max(...still));
});

test('a silent person still changes place after ten minutes', () => {
  for (const seed of seeds) {
    const track=createBodyTrack({seed});
    // Only a change of place leans the body.
    const leans=times(600,612).map(t=>track(t).lean);
    assert.ok(Math.max(...leans)-Math.min(...leans)>.01,'seed '+seed);
    const fastest=Math.max(...times(600,612).map(t=>speed(track,t)));
    assert.ok(fastest<=6,'seed '+seed+' peaks at '+fastest+' deg/s');
  }
});

test('two people breathe at their own pace', () => {
  const periods=[3.6,4.8];
  const people=periods.map((period,i)=>createBodyTrack({seed:i+1,period}));
  const apart=times(0,10).map(t=>Math.abs(people[0](t).breath-people[1](t).breath));
  assert.ok(Math.max(...apart)>.1,'largest difference '+Math.max(...apart));

  people.forEach((track,i)=>{
    const range=times(0,40,240);
    const breath=range.map(t=>track(t).breath);
    assert.ok(breath.every(b=>b>=0 && b<=1));
    const peaks=range.filter((_,j)=>breath[j]>breath[j-1] && breath[j]>=breath[j+1]);
    assert.ok(peaks.length>=7,'breaths '+peaks.length);
    peaks.slice(1).forEach((t,j)=>{
      const period=t-peaks[j];
      assert.ok(Math.abs(period/periods[i]-1)<=.02,period+' s instead of '+periods[i]);
    });
  });
});

test('a gap before a phrase is an intake of breath that lifts the chin', () => {
  for (const seed of seeds) {
    const pausing=createBodyTrack({seed,phrases:[[0,2],[2.4,4]]});
    const running=createBodyTrack({seed,phrases:[[0,4]]});
    assert.ok(pausing(2.4).inhale>.8,'seed '+seed+' inhales '+pausing(2.4).inhale);
    assert.equal(running(2.4).inhale,0);
    assert.ok(pausing(2.4).breath>running(2.4).breath,'seed '+seed+' fills the chest');
    assert.ok(pausing(2.4).pitch<running(2.4).pitch,'seed '+seed+' lifts the chin');
  }
});

test('one breath runs into the next without a kink', () => {
  // Three short phrases: each new breath comes while the last one still sinks.
  const track=createBodyTrack({ seed:3, phrases:[[1,1.6],[2.05,2.6],[3,4]] });
  const rate=240, inhales=times(0,5,rate).map(t=>track(t).inhale);
  const speeds=inhales.slice(1).map((value,i)=>rate*(value-inhales[i]));
  speeds.slice(1).forEach((speed,i)=>
    assert.ok(Math.abs(speed-speeds[i])<.35,`the breath changes its speed by ${speed-speeds[i]} at ${(i+2)/rate}`));
});

test('somebody who starts to speak has just breathed in', () => {
  const track=createBodyTrack({seed:3,phrases:[[1,3]]});
  assert.equal(track(.5).inhale,0);
  assert.equal(track(1).inhale,1);
  assert.ok(track(2.2).inhale<.05,'still '+track(2.2).inhale);
  assert.ok(track(1).breath-track(2.2).breath>.1,'the chest sinks while speaking');
});

test('a listener follows the speaker 0.6 s later at about half the size', () => {
  for (const seed of seeds) {
    const speaker=createBodyTrack({seed:seed+100,phrases,beats});
    const listener=createBodyTrack({seed,follow:speaker});
    const alone=createBodyTrack({seed});
    for (const t of times(0,9)) for (const axis of ['pitch','yaw']) {
      const added=listener(t)[axis]-alone(t)[axis];
      const heard=speaker(t-.6)[axis];
      const share=added*Math.sign(heard), size=Math.abs(heard);
      assert.ok(share>=.3*size-1e-9 && share<=.7*size+1e-9,
        `seed ${seed}, ${axis} at ${t.toFixed(2)} s: ${added} for ${heard}`);
    }
  }
});

// What the nods add to a listener's head, in degrees, positive downwards.
function nodOf(seed,ends) {
  const listening=createBodyTrack({seed,nods:ends}), idle=createBodyTrack({seed});
  return t=>degrees(listening(t).pitch-idle(t).pitch);
}

test('a listener nods when the other person ends a phrase, but not every time', () => {
  const end=5;
  const depths=seeds.map(seed=>Math.max(...times(end,end+1.5).map(nodOf(seed,[end]))));
  const given=depths.filter(depth=>depth>.5).length;
  assert.ok(given>0 && given<seeds.length,given+' of '+seeds.length+' people nod');
  assert.ok(depths.every(depth=>depth>.5 || depth===0),'a nod is one that can be seen');
});

test('a nod is one soft dip, sometimes with a smaller one behind it', () => {
  const end=5;
  let doubles=0, given=0;
  for (const seed of seeds) {
    const dip=nodOf(seed,[end]);
    const range=times(end,end+4,240), depth=range.map(dip);
    const deepest=Math.max(...depth);
    if (!deepest) continue;
    given++;
    const name='seed '+seed;
    assert.ok(deepest>=1 && deepest<=2.2*1.06,`${name}: ${deepest} deg deep`);
    assert.ok(Math.min(...depth)>-.01,name+': the chin never lifts first');

    // Every turning point of the chin, with the way down as the start.
    const steps=depth.slice(1).map((d,i)=>d-depth[i]);
    const turning=range.filter((t,i)=>i && steps[i-1]*steps[i]<0);
    assert.ok(turning.length===1 || turning.length===3,`${name}: turns ${turning.length} times`);
    if (turning.length===3) {
      doubles++;
      assert.ok(dip(turning[2])<dip(turning[0]),name+': the second dip is the smaller one');
    }

    // A tenth of a degree is the least that anybody can see.
    const visible=range.filter((t,i)=>depth[i]>.1);
    assert.ok(visible[0]>=end+.25,`${name}: begins ${visible[0]-end} s after the phrase`);
    const down=turning[0]-visible[0];
    assert.ok(down>=.25 && down<=.5,`${name}: goes down for ${down} s`);
    const back=visible.at(-1)-turning.at(-1);
    assert.ok(back<=1.5,`${name}: needs ${back} s to come back`);

    const h=1/fps;
    for (const t of times(end,end+4)) {
      const speed=(dip(t+h/2)-dip(t-h/2))/h, force=(dip(t+h)-2*dip(t)+dip(t-h))/h**2;
      assert.ok(Math.abs(speed)<12 && Math.abs(force)<90,`${name} at ${t}: ${speed} deg/s, ${force} deg/s²`);
    }
  }
  assert.ok(doubles>0 && doubles<given/2,`${doubles} of ${given} nods are double`);
});

test('a listener leaves three seconds between two nods', () => {
  // Somebody who speaks in short phrases offers a chance twice a second.
  const ends=times(0,60,2);
  for (const seed of seeds) {
    const dip=nodOf(seed,ends), range=times(0,64);
    const begins=range.filter((t,i)=>i && dip(t)>.1 && dip(range[i-1])<=.1);
    assert.ok(begins.length>5,`seed ${seed} nods ${begins.length} times a minute`);
    const closest=Math.min(...begins.slice(1).map((t,i)=>t-begins[i]));
    assert.ok(closest>=2.9,`seed ${seed}: ${closest} s between two nods`);
  }
});

test('without energy the head stops while breath, lean and brow go on', () => {
  const calm=createBodyTrack({seed:7,phrases,beats,energy:0});
  const lively=createBodyTrack({seed:7,phrases,beats});
  for (const t of times(0,9)) {
    const { pitch, yaw, roll, ...rest }=calm(t);
    assert.ok([pitch,yaw,roll].every(angle=>Math.abs(angle)===0),'head at '+t);
    const { breath, inhale, lean, brow }=lively(t);
    assert.deepEqual(rest,{breath,inhale,lean,brow});
  }
});

test('strain makes the breath quicker, higher and shallower', () => {
  const period=4;
  const range=times(0,20,120);
  const calm=createBodyTrack({seed:3,period}), tense=createBodyTrack({seed:3,period,tension:1});
  const [resting,strained]=[calm,tense].map(track=>range.map(t=>track(t).breath));
  const peaks=range.filter((_,i)=>strained[i]>strained[i-1] && strained[i]>=strained[i+1]);
  assert.ok(peaks.length>=5,peaks.length+' breaths');
  peaks.slice(1).forEach((t,i)=>{
    const share=(t-peaks[i])/period;
    assert.ok(share>=.68 && share<=.72,`a breath takes ${share} of the calm one`);
  });
  const mean=values=>values.reduce((sum,v)=>sum+v,0)/values.length;
  const higher=mean(strained)-mean(resting);
  assert.ok(higher>=.06 && higher<=.1,'higher by '+higher);
  const depth=values=>Math.max(...values)-Math.min(...values);
  assert.ok(depth(strained)<.8*depth(resting),depth(strained)+' deep instead of '+depth(resting));
});

test('strain makes the breath before a phrase short', () => {
  const begins=tension=>{
    const track=createBodyTrack({seed:3,phrases:[[2,4]],tension});
    return times(1,2,240).find(t=>track(t).inhale>.01);
  };
  assert.ok(2-begins(1)<.29,'begins '+(2-begins(1))+' s before the phrase');
  assert.ok(begins(1)-begins(0)>.1,'the calm one begins earlier');
});

test('one stressed word more or less leaves the strokes of the others as they are', () => {
  const words=Array.from({length:12},(_,i)=>({ at:1+1.1*i, size:i%3 ? .7 : 1 }));
  const planned=createBodyTrack({ seed:6, beats:words });
  const kept=words.map((word,place)=>({ ...word, draw:place, gesture:'none',
    ...planned.strokes.find(stroke=>stroke.place===place) }));
  const whole=createBodyTrack({ seed:6, beats:kept });
  assert.deepEqual(whole.strokes,planned.strokes);
  const without=skip=>createBodyTrack({ seed:6, beats:kept.filter((_,i)=>i!==skip) });
  const alone=i=>createBodyTrack({ seed:6, beats:[kept[i]] }), still=createBodyTrack({ seed:6 });
  for (let skip=0; skip<kept.length; skip++) {
    const fewer=without(skip);
    for (let t=0; t<15; t+=.05) for (const axis of ['pitch','yaw','roll','brow']) {
      const gone=alone(skip)(t)[axis]-still(t)[axis];
      assert.ok(Math.abs(whole(t)[axis]-gone-fewer(t)[axis])<1e-9,`without word ${skip} the ${axis} changes at ${t}`);
    }
  }
});

test('a word planned without a gesture gets none, however strong it is', () => {
  const phrases = [[0,3]], size = .75;
  const silent = createBodyTrack({ seed:4, phrases }), planned = createBodyTrack({ seed:4, phrases, beats:[{ at:1.5, size, draw:1, gesture:'none' }] });
  for (const t of times(0,3)) assert.deepEqual(planned(t),silent(t));
});
