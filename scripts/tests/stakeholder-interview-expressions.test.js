const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const yaml = require('js-yaml');

const cues = import('../../js/stakeholder-interview/expression-cues.mjs');
const model = import('../../js/stakeholder-interview/scenario.mjs');
const speech = import('../../js/stakeholder-interview/portrait-speech.mjs');
const mouth = import('../../js/stakeholder-interview/portrait-mouth.mjs');
const expressions = import('../../js/stakeholder-interview/portrait-expression.mjs');

function castMood(emotions, name) {
  const emotion = emotions[name];
  return { ...emotions.neutral, ...emotion, down: emotion.gaze ?? 0 };
}

test('a smile raises both mouth corners and a frown lowers them, even with the lips sealed', async () => {
  const { lipPose } = await mouth;
  const { interviewEmotions } = await model;
  const smile = lipPose(castMood(interviewEmotions, 'warm'), 0, 1);
  const frown = lipPose(castMood(interviewEmotions, 'hurt'), 0, 1);
  // In the portrait, y increases toward the chin.
  for (const side of ['left', 'right']) {
    assert.ok(smile[side] < smile.upper, side + ' corner above the lip line');
    assert.ok(frown[side] > frown.upper, side + ' corner below the lip line');
  }
});

test('rounded and spread lips close smoothly without crossing, even at the extremes of expression', async () => {
  const { lipPose } = await mouth;
  const { interviewEmotions } = await model;
  for (const name of ['hurt', 'firm', 'laughing', 'surprised']) {
    const mood = castMood(interviewEmotions, name);
    for (const width of [.8, 1.05]) {
      const gap = open => {
        const { upper, lower } = lipPose(mood, open, width);
        return lower - upper;
      };
      const label = name + ' at width ' + width;
      const wide = gap(1), small = gap(.19), closing = gap(.001);
      assert.ok(wide > small && small > closing && closing >= 0, label);
      assert.ok(closing < wide * .01, 'no jump just before closure for ' + label);
      assert.equal(gap(0), 0, label);
    }
  }
});

test('both eyelids ease into full closure and reopen completely despite squinting or looking down', async () => {
  const { lidPose } = await import('../../js/stakeholder-interview/portrait-features.mjs');
  const { interviewEmotions } = await model;
  for (const name of ['laughing', 'hurt', 'surprised', 'skeptical']) {
    const mood = castMood(interviewEmotions, name);
    for (const side of [-1, 1]) {
      const label = name + ' on side ' + side;
      const [closed, almostClosed, middle, almostOpen, open] = [1, .95, .5, .05, 0]
        .map(amount => lidPose(amount, mood, side).blink);
      assert.equal(closed, 1, label);
      assert.ok(almostClosed > .95 && almostClosed < closed, label);
      assert.ok(almostClosed > middle && middle > almostOpen, label);
      assert.ok(almostOpen > open && almostOpen < .05, label);
      assert.equal(open, 0, label);
    }
  }
});

test('the lids travel with a downward glance, with more movement in the upper lid', async () => {
  const {lidPose} = await import('../../js/stakeholder-interview/portrait-features.mjs');
  const {interviewEmotions} = await model;
  for (const face of ['neutral','wistful','amused']) for (const side of [-1,1]) {
    const mood = castMood(interviewEmotions,face);
    const ahead = lidPose(0,{...mood,down:0},side);
    const below = lidPose(0,{...mood,down:.5},side);
    const lower = ahead.lift - below.lift;
    assert.ok(lower > 0 && ahead.outer - below.outer > lower && ahead.inner - below.inner > lower,face);
  }
});

test('close-up speech rounds, spreads and closes lips on the recording clock, including after seeking', async () => {
  const {lipTrack, lipsAt} = await speech;
  const track = lipTrack('oo ee M', [[0, .2, .6], [3, 1, 1.4], [6, 2, 2.4]]);
  const rounded = lipsAt(track, .35);
  const spread = lipsAt(track, 1.15);
  assert.ok(rounded.open > 0 && spread.open > 0);
  assert.ok(rounded.width < spread.width);
  for (const time of [0, .8, 2.2, 2.4, 7]) {
    assert.equal(lipsAt(track, time).open, 0, 'closed at ' + time);
  }
  assert.deepEqual(lipsAt(track, .35), rounded);
  assert.equal(lipsAt(lipTrack('', []), 0).open, 0);
});

test('fast speech blends through an adjoining vowel without jumping at the word boundary', async () => {
  const {lipTrack, lipsAt} = await speech;
  const track = lipTrack('bee you', [[0, 0, .25], [4, .25, .55]]);
  const before = lipsAt(track, .249);
  const after = lipsAt(track, .251);
  assert.ok(before.open > 0 && after.open > 0);
  assert.ok(Math.abs(before.open - after.open) < .03);
  assert.ok(Math.abs(before.width - after.width) < .03);
});

test('a vowel at the very start of a clip opens from rest and returns to rest on its last frame', async () => {
  const { lipTrack, lipsAt } = await speech;
  const track = lipTrack('A', [[0, 0, .07]]);
  const rest = { open: 0, width: 1 };
  assert.deepEqual(lipsAt(track, 0), rest);
  const vowel = lipsAt(track, .03);
  assert.ok(vowel.open > 0);
  assert.ok(lipsAt(track, .001).open < vowel.open * .01);
  assert.deepEqual(lipsAt(track, .07), rest);
  assert.deepEqual(lipsAt(track, .03), vowel);
});

test('only an actual gap between two sustained vowels brings the lips to rest', async () => {
  const { lipTrack, lipsAt } = await speech;
  const track = lipTrack('oo ee oo', [[0, 0, .5], [3, .5, 1], [6, 1.4, 1.9]]);
  for (let t = .2; t < .8; t += .02) assert.ok(lipsAt(track, t).open > .1, 'vowels join at ' + t);
  assert.equal(lipsAt(track, 1.2).open, 0);
});

test('energy separates two syllables inside a single word and closes the jaw through the pause', async () => {
  const { voiceTrack, recordedLips, lipTrack } = await speech;
  const voice = voiceTrack('0000____00000000000XXXX00000');
  const keys = lipTrack('hello', [[0, 0, 1.12]], voice);
  const at = time => recordedLips(keys, voice, time);
  const strong = at(.22);
  assert.equal(at(0).open, 0);
  assert.equal(at(.52).open, 0);
  assert.ok(strong.open > at(.82).open && at(.82).open > 0);
  assert.equal(at(1.12).open, 0);
  assert.deepEqual(at(.22), strong, 'seeking back to a syllable restores it');
  assert.ok(recordedLips([], voice, .22).open > 0, 'a missing word cannot silence the actor');
  assert.equal(voiceTrack('00*00'), null, 'invalid data falls back to word times');
});

test('the same direction works across styles without knowing a character, recording or location', async () => {
  const { expressionPose, performanceTrack } = await expressions;
  const { expressionStyles } = await model;
  for (const style of Object.keys(expressionStyles)) {
    const at = performanceTrack([{time:0, face:'excited'}, {time:2, face:'confident'}], style);
    const excited = at(1);
    const confident = at(3);
    assert.ok(excited.smile > confident.smile && excited.wide > confident.wide, style);
    assert.ok(Math.abs(confident.cornerBias) > Math.abs(excited.cornerBias), style);
    assert.ok(at(2.15).smile < excited.smile && at(2.15).smile > confident.smile, style);
    assert.deepEqual(at(1), excited);
    assert.deepEqual(at(0), expressionPose(style, 'listening'));
    const soft = expressionPose(style, 'concerned', .55);
    assert.ok(soft.misery > 0 && soft.misery < expressionPose(style, 'concerned').misery);
  }
});

test('a change of thought leads with the eyes, and a laugh eases back into the underlying mood', async () => {
  const { performanceTrack } = await expressions;
  const at = performanceTrack([{time:0, face:'neutral'}, {time:1, face:'excited'}]);
  const before = at(.8), entering = at(1.07), settled = at(2);
  assert.ok(entering.wide / settled.wide > (entering.smile-before.smile) / (settled.smile-before.smile));
  assert.ok(at(.8, {kind:'laugh',level:.7}).smile > before.smile);
  assert.deepEqual(at(.8, {kind:'laugh',level:0}), before);
});

test('the eyes react before the torso, then relax while the speaker holds the thought', async () => {
  const { performanceTrack } = await expressions;
  const { expressionStyles } = await model;
  for (const style of Object.keys(expressionStyles)) {
    const at = performanceTrack([{time:0, face:'excited'}, {time:4, face:'hurt'}], style);
    const start = at(0), early = at(.24), peak = at(.5), sustained = at(3);
    const advance = key => (early[key] - start[key]) / (peak[key] - start[key]);
    assert.ok(advance('wide') > advance('chest'), style);
    assert.ok(peak.wide > sustained.wide && sustained.chest > start.chest, style);
    assert.ok(at(5).chest < start.chest, style);
    assert.ok(at(3, { kind:'laugh', level:1 }).squeeze > sustained.squeeze, style);
    assert.deepEqual(at(3), sustained);
  }
});

test('a listening smile fades over the first words of a plain answer, and a hard one shows at once', async () => {
  const { expressionPose, performanceTrack } = await expressions;
  for (const style of ['natural', 'animated', 'gentle', 'composed']) {
    const opening = expressionPose(style, 'listening');
    const plain = performanceTrack([{ time: 0, face: 'neutral', strength: 1 }], style, { opening });
    const cold = performanceTrack([{ time: 0, face: 'neutral', strength: 1 }], style);
    const neutral = expressionPose(style, 'neutral');
    const left = at => (at(.5).smile - neutral.smile) / (opening.smile - neutral.smile);
    assert.ok(left(plain) > .25, style + ': half a second in, the smile has not gone: ' + left(plain));
    assert.ok(plain(1.4).smile - cold(1.4).smile < .02, style + ': it is gone soon after');
    for (let t = 0; t < 1.4; t += .05) assert.ok(plain(t + .05).smile <= plain(t).smile + 1e-9, style + ': it only fades');
    const hard = performanceTrack([{ time: 0, face: 'hurt', strength: 1 }], style, { opening });
    assert.ok(hard(.5).smile < 0, style + ': a hurt answer is not kept waiting');
  }
});

test('a feeling held through a long stretch eases toward rest without leaving the face', async () => {
  const { expressionPose, performanceTrack } = await expressions;
  for (const style of ['natural', 'animated', 'gentle', 'composed']) {
    const calm = expressionPose(style, 'neutral');
    for (const [face, key] of [['skeptical', 'browBias'], ['warm', 'smile'], ['sad', 'misery'], ['firm', 'frown']]) {
      const at = performanceTrack([{ time: 0, face, strength: 1 }], style);
      const shown = time => Math.abs(at(time)[key] - calm[key]);
      assert.ok(shown(12) < .93 * shown(2.5), style + ' ' + face + ': less of it after ten seconds');
      assert.ok(shown(12) > .6 * shown(2.5), style + ' ' + face + ': and still plainly there');
      assert.deepEqual(at(20), at(12), style + ' ' + face + ': then it holds');
    }
    const plain = performanceTrack([{ time: 0, face: 'neutral', strength: 1 }], style);
    assert.deepEqual(plain(12), plain(3), style + ': a face at rest has nowhere to ease to');
  }
});

test('an established feeling carries into the first spoken frame and survives a seek', async () => {
  const {expressionPose, performanceTrack} = await expressions;
  const opening = expressionPose('gentle','hurt');
  const at = performanceTrack([{time:0,face:'concerned'}], 'gentle', {opening});
  assert.deepEqual(at(0),opening);
  const firstWord = at(.13);
  assert.ok(firstWord.smile < 0 && firstWord.misery > .5);
  assert.ok(at(1).gaze < firstWord.gaze);
  assert.deepEqual(at(.13),firstWord);
});

test('a chuckle starts in the eyes, carries through the shoulders and settles at different speeds', async () => {
  const {performanceTrack} = await expressions;
  const faces = [{time:0,face:'neutral'}];
  const sound = {kind:'laugh',start:4,end:4.8,size:.6};
  const at = performanceTrack(faces,'natural',{sounds:[sound]});
  const base = at(3), first = at(4.12), peak = at(4.78);
  const fraction = key => (first[key]-base[key])/(peak[key]-base[key]);
  assert.ok(fraction('squeeze') > fraction('smile') && fraction('smile') > fraction('chest'));
  assert.ok(at(5.36).chest > base.chest && at(5.36).smile === base.smile);
  assert.deepEqual(at(6),base);
  assert.deepEqual(at(4.12),first);
});

test('the listener anticipates a difficult answer near the end of either student recording', async () => {
  const {expressionPose} = await expressions;
  const {listeningAt} = await import('../../js/stakeholder-interview/portrait-body.mjs');
  const hurt = expressionPose('gentle','hurt');
  const bright = expressionPose('animated','excited');
  assert.deepEqual(listeningAt(2,6,hurt),{});
  assert.ok(listeningAt(5.8,6,hurt).inflection < 0);
  assert.ok(listeningAt(5.8,6,bright).inflection > 0);
  assert.ok(listeningAt(2.6,3,bright).nod > listeningAt(2.6,3,hurt).nod);
  assert.deepEqual(listeningAt(1,Infinity,hurt),{});
});

test('the listener registers the setup on the selected voice and carries the reaction into the first word', async () => {
  const {expressionPose, listeningPose, performanceTrack} = await expressions;
  const {listeningAt} = await import('../../js/stakeholder-interview/portrait-body.mjs');
  const waiting = expressionPose('animated','listening');
  const answer = expressionPose('animated','hurt');
  const react = (time, at) => listeningPose(waiting,answer,listeningAt(time,7,answer,at).anticipation);
  assert.ok(react(2,2).misery > 0);
  assert.deepEqual(react(2,3.5),waiting);
  assert.ok(react(3.5,3.5).misery > 0);
  assert.ok(react(4.4,3.5).smile < waiting.smile,'a difficult premise stays with the listener');
  const opening = react(6.98,3.5);
  assert.ok(opening.smile < .1 && opening.smile > answer.smile);
  assert.equal(opening.open,0);
  assert.equal(opening.gaze,waiting.gaze);
  const at = performanceTrack([{time:0,face:'hurt'}],'animated',{opening});
  assert.deepEqual(at(0),opening);
  assert.ok(at(.42).misery > opening.misery);
});

test('a painful answer settles into attentive eye contact without a grin or a lingering grimace', async () => {
  const {afterReply, feelingPose} = await expressions;
  for (const style of ['animated','gentle','composed']) {
    const easy = afterReply(style,{face:'amused'});
    const last = {face:'sad',also:'sheepish'};
    const spoken = feelingPose(style,last);
    const waiting = afterReply(style,last);
    assert.ok(easy.smile > 0 && waiting.smile <= 0 && waiting.smile > spoken.smile,style);
    assert.ok(waiting.misery > easy.misery && waiting.misery < spoken.misery,style);
    assert.equal(waiting.gaze,0);
    assert.equal(waiting.glance,0);
    assert.equal(waiting.open,0);
  }
});

test('a second feeling colours the same phrase in a caption and on the recording clock', async () => {
  const {expressionCues,expressionTrack,expressionAt,faceWhileReading} = await cues;
  const {performanceTrack} = await expressions;
  const text = 'I still miss it.';
  const last = {face:'tender',also:'wistful',strength:1.1};
  const score = expressionCues(text,{expressions:{[text]:last}});
  const track = expressionTrack(score,{marks:[[0,0,.3],[2,.3,.8],[8,.8,1.1],[13,1.1,1.4]],duration:1.6,length:text.length});
  assert.deepEqual(faceWhileReading(score,0,text.length),last);
  assert.deepEqual(expressionAt(track,1).feeling,last);
  const at = performanceTrack(track.faces,'gentle',track);
  const tender = performanceTrack(track.faces,'gentle',{phrases:track.phrases.map(cue=>({...cue,also:undefined}))});
  assert.ok(at(1).smile < tender(1).smile && at(1).misery > tender(1).misery);
  assert.deepEqual(at(3),tender(3));
});

test('a local feeling follows its recorded words, then releases to the continuing delivery even in a pause', async () => {
  const {expressionCues, expressionTrack, expressionAt, faceWhileReading} = await cues;
  const {performanceTrack} = await expressions;
  const text = 'Before. I missed you. Then.';
  const marks = [[0,0,.8],[8,1,1.3],[10,1.3,1.8],[17,1.8,2.1],[22,5,5.4]];
  const direction = {face:'sad',strength:1.25,focus:'connect'};
  const delivery = {delivery:'warm',phrasing:{'missed you.':'[thoughtful] missed you.'}};
  const authored = expressionCues(text,{...delivery,expressions:{'I missed you.':direction}});
  const options = {marks,length:text.length,duration:5.5};
  const track = expressionTrack(authored,options);
  const base = expressionTrack(expressionCues(text,delivery),options);
  assert.deepEqual(faceWhileReading(authored,8,22),{face:'sad',strength:1.25});
  assert.equal(expressionAt(track,.8).face,'warm');
  assert.equal(expressionAt(track,1.9).face,'sad');
  assert.equal(expressionAt(track,2.2).face,'thoughtful');
  for (const style of ['natural','animated','gentle','composed']) {
    const at = performanceTrack(track.faces,style,track);
    const normal = performanceTrack(base.faces,style,base);
    assert.deepEqual(at(.4),normal(.4));
    const peak = at(1.9);
    assert.ok(peak.smile < 0 && peak.misery > normal(1.9).misery);
    assert.deepEqual(at(3.5),normal(3.5));
    assert.deepEqual(at(1.9),peak,'seeking back keeps the same expression');
  }
});

test('stronger feelings lead with the face and keep head travel restrained', async () => {
  const {expressionPose} = await expressions;
  const {lidPose} = await import('../../js/stakeholder-interview/portrait-features.mjs');
  const pose = strength => expressionPose('animated','excited',strength);
  const soft = pose(.65), regular = pose(1), strong = pose(1.3);
  assert.ok(soft.brow < regular.brow && regular.brow < strong.brow);
  assert.ok(strong.chest/regular.chest < strong.wide/regular.wide);
  for (const side of [-1,1]) {
    const opening = mood => {
      const {inner, outer, lift} = lidPose(0,{...mood,down:0},side);
      return inner+outer-1.95*lift;
    };
    assert.ok(opening(strong) > opening(regular));
    assert.ok(opening(strong) > opening(expressionPose('animated','earnest')));
  }
});

test('recalling a memory drops the eyes before the head and returns to the student within the phrase', async () => {
  const {addressAt} = await import('../../js/stakeholder-interview/portrait-attention.mjs');
  const at = (time,focus='recall') => addressAt([{start:2,end:3.7,focus,strength:1}],time,8,1);
  assert.ok(at(2).down > at(2).nod);
  assert.ok(at(2.35).down > 0 && at(2.35).look > 0);
  assert.equal(at(2.35,'connect').down,0);
  assert.ok(at(3.11).nod > 0 && at(3.11).down === 0);
  assert.equal(at(3.65).look,0);
  assert.equal(at(3.65).contact,1);
  assert.equal(at(5).contact,0);
  assert.equal(at(7.9).contact,1);
  assert.equal(addressAt([],0,undefined,1).contact,1,'streaming before the duration is known');
});

test('a spoken accent follows the audible part of the word, with the brow leading the chin', async () => {
  const { phrasingTrack, phrasingAt } = await import('../../js/stakeholder-interview/portrait-phrasing.mjs');
  const cues = { faces:[], accents:[{time:1, lasts:.9, size:1}] };
  const words = [[1,1.9]];
  const take = start => phrasingTrack(cues, words, t => t >= start && t <= start+.24 ? .9 : 0);
  const early = take(1.03), late = take(1.6);
  assert.ok(phrasingAt(early,1.16).stress > .8 && phrasingAt(late,1.16).stress === 0);
  assert.ok(phrasingAt(late,1.7).stress > .8 && phrasingAt(early,1.7).stress === 0);
  assert.ok(phrasingAt(late,1.56).brow > phrasingAt(late,1.78).brow);
  assert.ok(phrasingAt(late,1.56).nod < phrasingAt(late,1.78).nod);
  assert.equal(phrasingAt(phrasingTrack(cues, words, () => 0),1.45).stress, 0);
});

test('a speaker takes a breath between phrases even when adjacent word marks include the silence', async () => {
  const { phrasingTrack, phrasingAt } = await import('../../js/stakeholder-interview/portrait-phrasing.mjs');
  const track = { faces:[], accents:[] }, words = [[0,1],[1,2]];
  const paused = phrasingTrack(track, words, t => t > .62 && t < 1.4 ? 0 : .8);
  assert.ok(phrasingAt(paused,1.32).inhale > .8);
  assert.equal(phrasingAt(phrasingTrack(track,words),1.32).inhale, 0);
  assert.equal(phrasingAt(paused,3).inhale, 0);
});

test('pausing between words lets the speaker settle and give a new point its own nod', async () => {
  const {phrasingTrack, phrasingAt} = await import('../../js/stakeholder-interview/portrait-phrasing.mjs');
  const track = {faces:[], accents:[{time:.25,lasts:.4,size:1.2},{time:1.85,lasts:.4,size:1}]};
  const together = phrasingTrack(track, [[0,.7],[.7,1.8],[1.8,2.5]]);
  const separate = phrasingTrack(track, [[0,.7],[1.8,2.5]]);
  assert.ok(phrasingAt(separate,1.24).release > .8);
  assert.ok(phrasingAt(separate,1.24).carry < phrasingAt(together,1.24).carry);
  assert.ok(phrasingAt(separate,2.1).nod > phrasingAt(together,2.1).nod);
});

// A reply of twelve thoughts: four words in two seconds, then most of a second of silence.
const thoughtLasts = 1.95, thoughtEvery = 2.8;
const thoughtWords = Array.from({ length: 48 }, (_, i) => {
  const start = Math.floor(i / 4) * thoughtEvery + (i % 4) * .5;
  return [start, start + .45];
});

test('each new thought re-sets the head in the silence before it, usually to the other side', async () => {
  const { phrasingTrack, phrasingAt } = await import('../../js/stakeholder-interview/portrait-phrasing.mjs');
  const directions = { faces: [], accents: [] };
  const leans = seed => {
    const plan = phrasingTrack(directions, thoughtWords, undefined, { seed, duration: 12 * thoughtEvery });
    return time => phrasingAt(plan, time).lean;
  };
  const seeds = [1, 2.5, 4, 5.5, 7, 8.5, 10, 11.5];
  let turned = 0;
  for (const seed of seeds) {
    const lean = leans(seed);
    const held = Array.from({ length: 12 }, (_, k) => lean(k * thoughtEvery + 1));
    for (let k = 0; k < 12; k++) {
      const start = k * thoughtEvery;
      assert.ok(Math.abs(held[k]) >= .5 && Math.abs(held[k]) <= 1, 'a clear lean, within its range: ' + held[k]);
      assert.equal(lean(start + thoughtLasts), held[k], 'held through the thought');
      if (!k) continue;
      assert.equal(lean(start - .5), held[k - 1], 'the last attitude lasts into the silence');
      if (held[k] !== held[k - 1]) assert.notEqual(lean(start - .02), held[k - 1], 'the move begins before the first word');
      if (Math.sign(held[k]) !== Math.sign(held[k - 1])) turned++;
    }
    assert.deepEqual(Array.from({ length: 12 }, (_, k) => leans(seed)(k * thoughtEvery + 1)), held, 'the same take again');
  }
  const share = turned / (11 * seeds.length);
  assert.ok(share > .5 && share < .9, 'usually to the other side, and not every time: ' + share);
  assert.notDeepEqual([1, 4, 7, 10].map(k => leans(1)(k * thoughtEvery + 1)), [1, 4, 7, 10].map(k => leans(7)(k * thoughtEvery + 1)));
  // Clauses a third of a second apart are said in one attitude, two or more at a time.
  const clauses = Array.from({ length: 24 }, (_, i) => [Math.floor(i / 2) * 1.25 + (i % 2) * .5, Math.floor(i / 2) * 1.25 + (i % 2) * .5 + .4]);
  const plan = phrasingTrack(directions, clauses, undefined, { seed: 3, duration: 15 });
  const attitudes = new Set(Array.from({ length: 12 }, (_, k) => phrasingAt(plan, k * 1.25 + .85).lean));
  assert.ok(attitudes.size >= 3 && attitudes.size <= 6, 'the head does not re-set on every clause: ' + attitudes.size);
});

test('a speaker checks in with the listener at the end of some thoughts, and always at the end of the reply', async () => {
  const { phrasingTrack, phrasingAt } = await import('../../js/stakeholder-interview/portrait-phrasing.mjs');
  const directions = { faces: [], accents: [] };
  for (const seed of [1, 2.5, 7]) {
    const plan = phrasingTrack(directions, thoughtWords, undefined, { seed, duration: 12 * thoughtEvery });
    const engage = time => phrasingAt(plan, time).engage;
    const atEnd = Array.from({ length: 12 }, (_, k) => {
      const end = k * thoughtEvery + thoughtLasts;
      return Math.max(...Array.from({ length: 17 }, (_, i) => engage(end - .4 + i * .05)));
    });
    assert.ok(atEnd.at(-1) > .9, 'the last words are for the listener');
    const checked = atEnd.filter(level => level > .4).length;
    assert.ok(checked >= 3 && checked <= 8, 'after some thoughts, not all: ' + checked);
    for (let k = 1; k < 12; k++) {
      // The end of the reply is for the listener whatever came before it.
      if (k < 11) assert.ok(!(atEnd[k] > .4 && atEnd[k - 1] > .4), 'never after two thoughts running');
      assert.equal(engage(k * thoughtEvery + .9), 0, 'and not in the middle of one');
    }
  }
  // A stream's end is not known while it plays.
  const streamed = phrasingTrack(directions, thoughtWords, undefined, { seed: 1 });
  assert.equal(phrasingAt(streamed, 11 * thoughtEvery + thoughtLasts - .08).engage, 0);
});

const text = 'Ugh. Okay. I waited. And then, nothing. Never sent it.';
const directed = {
  emotion: 'warm',
  delivery: 'sheepish, groaning, bracing himself',
  phrasing: {
    'And then, nothing.': '[long pause] [hurt, voice dropping] And then, <slow>nothing</slow>.',
    'Never sent it.': '[small laugh] [wry] Never <stress>sent</stress> it.',
  },
};
// [caption offset, start, end] for each word, with a long silence before “And” and a short one before “Never”.
const marks = [[0, .2, .5], [5, .8, 1.2], [11, 1.5, 1.6], [13, 1.6, 2.1], [21, 3.6, 3.8], [25, 3.8, 4.1], [31, 4.3, 5],
  [40, 5.7, 6.1], [46, 6.1, 6.5], [51, 6.5, 6.7]];

test('a direction puts on the first feeling it names, and a neutral face when it names only a manner', async () => {
  const { feelingOf } = await cues;
  assert.equal(feelingOf('sheepish, groaning, bracing himself'), 'sheepish');
  assert.equal(feelingOf('matter-of-fact, weary'), 'weary');
  assert.equal(feelingOf('wry, weary, matter-of-fact'), 'wry');
  assert.equal(feelingOf('matter-of-fact, patient, teacherly'), 'neutral');
  assert.equal(feelingOf('voice dropping'), undefined);
  assert.equal(feelingOf(undefined), undefined);
});

test('every feeling a direction can name has a face to wear', async () => {
  const { expressionFaces } = await cues;
  const { interviewEmotions } = await model;
  for (const face of [...expressionFaces, 'laughing', 'sighing']) assert.ok(interviewEmotions[face], face);
});

test('directions become cues where their words stand in the caption', async () => {
  const { expressionCues } = await cues;
  assert.deepEqual(expressionCues(text, directed), [
    { at: 0, face: 'sheepish' },
    { at: 21, sound: 'pause', size: 1 },
    { at: 21, face: 'hurt' },
    { at: 40, sound: 'laugh', size: .6 },
    { at: 40, face: 'wry' },
    { at: 46, accent: 1, length: 4 },
  ]);
  assert.deepEqual(expressionCues(text, { emotion: 'concerned' }), [{ at: 0, face: 'concerned' }], 'an undirected reply keeps its one emotion');
});

test('the face turns with each sentence, a laugh fills the silence before its words, and a stressed word pulls', async () => {
  const { expressionCues, expressionTrack, expressionAt } = await cues;
  const track = expressionTrack(expressionCues(text, directed), { marks, duration: 7.2, length: text.length });
  const at = time => expressionAt(track, time);
  assert.equal(at(.3).face, 'sheepish');
  assert.equal(at(1.9).face, 'sheepish');
  // The pause lasts from the end of “waited” (2.1 s) to “And” (3.6 s). The face falls early in it.
  assert.equal(at(2.6).face, 'hurt');
  assert.equal(at(2.9).sound.kind, 'pause');
  assert.equal(at(4.5).face, 'hurt');
  assert.equal(at(4.5).sound, null);
  // The laugh sits in the 0.7 s before “Never” (5.7 s) and takes the face over, then the wry face follows.
  assert.equal(at(5.45).sound.kind, 'laugh');
  assert.ok(at(5.45).sound.level > .4);
  assert.equal(at(5.45).face, 'laughing');
  assert.equal(at(5.45).feeling.face, 'hurt', 'the feeling under the laugh is still the one before it');
  assert.equal(at(5.8).feeling.face, 'wry', 'the next feeling begins with its words');
  assert.equal(at(6).face, 'wry', 'and shows once the laugh has died away');
  assert.equal(at(2.9).face, 'hurt', 'a pause keeps the feeling on the face');
  assert.equal(at(1).stress, 0);
  assert.ok(at(6.25).stress > .8, 'the brow follows “sent”');
  assert.equal(at(7.1).face, 'wry', 'the last feeling stays on the face');
});

test('a direction can turn a feeling down, and the face shows it more faintly', async () => {
  const { expressionCues, expressionTrack, expressionAt, feelingAt, faceWhileReading } = await cues;
  const reply = 'Tell him it got here. But that is where it stops. Anyway.';
  const authored = expressionCues(reply, { delivery: 'warm, generous',
    phrasing: { 'But that is where it stops.': '[a little firm, kind] But that is where it stops.', 'Anyway.': '[firm] Anyway.' } });
  assert.deepEqual(authored, [{ at: 0, face: 'warm' }, { at: 22, face: 'firm', also: 'warm', strength: .55 }, { at: 50, face: 'firm' }]);
  assert.deepEqual(feelingAt(authored, 30), { face: 'firm', also: 'warm', strength: .55 });
  assert.deepEqual(faceWhileReading(authored, 50, 57), { face: 'firm', strength: 1 });
  const track = expressionTrack(authored, { sentences: [[22, 0], [50, 2], [reply.length, 5]], duration: 6, length: reply.length });
  assert.equal(expressionAt(track, 1).strength, 1);
  assert.equal(expressionAt(track, 3).strength, .55);
  assert.equal(expressionAt(track, 5.5).strength, 1);
  assert.equal(expressionCues(reply, { delivery: 'a little dismayed, dry' })[0].strength, .55, 'a delivery can be turned down too');
});

test('a second feeling in a direction colours the first, in the voice’s take and for a silent reader', async () => {
  const { expressionCues, expressionTrack, expressionAt, feelingAt, faceWhileReading } = await cues;
  const { expressionPose, feelingPose, performanceTrack } = await expressions;
  const reply = 'I am so glad you came. It was hard.';
  const authored = expressionCues(reply, { delivery: 'earnest, warm, a little scattered',
    phrasing: { 'It was hard.': '[sad, sad, weary] It was hard.' } });
  assert.deepEqual(authored, [{ at: 0, face: 'earnest', also: 'warm' }, { at: 23, face: 'sad', also: 'weary' }]);
  assert.deepEqual(feelingAt(authored, 5), { face: 'earnest', strength: 1, also: 'warm' });
  assert.deepEqual(faceWhileReading(authored, 0, 22), { face: 'earnest', strength: 1, also: 'warm' });
  const track = expressionTrack(authored, { sentences: [[22, 0], [reply.length, 3]], duration: 5, length: reply.length });
  assert.deepEqual(expressionAt(track, 1).feeling, { face: 'earnest', strength: 1, also: 'warm' });
  assert.equal(expressionAt(track, 1).face, 'earnest');
  for (const style of ['natural', 'animated', 'gentle', 'composed']) {
    const alone = expressionPose(style, 'earnest'), warm = expressionPose(style, 'warm');
    const mixed = feelingPose(style, { face: 'earnest', also: 'warm' });
    const hinted = feelingPose(style, { face: 'earnest', also: 'warm', alsoStrength: .55 });
    // The first feeling leads on every part of the face, and the second pulls each part its way.
    for (const key of ['smile', 'happy', 'brow', 'wide', 'misery']) {
      if (alone[key] === warm[key]) continue;
      const share = pose => (pose[key] - alone[key]) / (warm[key] - alone[key]);
      assert.ok(share(mixed) > .15 && share(mixed) < .5, style + ' ' + key + ' ' + share(mixed));
      assert.ok(share(hinted) > 0 && share(hinted) < share(mixed), style + ' ' + key + ': a hint colours less');
    }
    assert.deepEqual(feelingPose(style, { face: 'warm', also: 'warm' }), warm, 'a feeling named twice is itself');
    assert.deepEqual(feelingPose(style, { face: 'warm', strength: .6 }), expressionPose(style, 'warm', .6));
    const at = performanceTrack(track.faces, style, track);
    assert.ok(at(2).smile > performanceTrack([{ time: 0, face: 'earnest', strength: 1 }], style)(2).smile, 'the spoken face carries the warmth');
  }
});

test('a softening word turns down the feeling it stands with, and no other', async () => {
  const { expressionCues } = await cues;
  const cueFor = delivery => expressionCues('Well.', { delivery })[0];
  assert.deepEqual(cueFor('a little firm, kind'), { at: 0, face: 'firm', strength: .55, also: 'warm' });
  assert.deepEqual(cueFor('wry, vivid, a little exasperated'), { at: 0, face: 'wry', also: 'exasperated', alsoStrength: .55 });
  assert.deepEqual(cueFor('warm, bright, a little scattered, glad of the company'), { at: 0, face: 'warm', also: 'excited' });
  assert.deepEqual(cueFor('slightly amused; faintly weary'), { at: 0, face: 'amused', strength: .55, also: 'weary', alsoStrength: .55 });
  assert.deepEqual(cueFor('matter-of-fact, a little brisk'), { at: 0, face: 'neutral' });
});

test('a laugh before the first word is acted while that word is still to come', async () => {
  const { expressionCues, expressionTrack, expressionAt } = await cues;
  const reply = 'Oh, all the time. Noor never minds.';
  const authored = expressionCues(reply, { delivery: 'amused', phrasing: { 'Oh, all the time.': '[laughs] Oh, all the time.' } });
  // The recording spends 1.3 s on “Oh,” because the laugh comes first. Its other words take 0.06 s a letter.
  const heard = [[0, 0, 1.3], [4, 1.6, 1.84], [8, 1.84, 2.08], [12, 2.08, 2.44], [18, 2.9, 3.2], [23, 3.2, 3.56], [29, 3.56, 3.92]];
  const track = expressionTrack(authored, { marks: heard, duration: 4.2, length: reply.length });
  const [laugh] = track.sounds;
  assert.equal(laugh.start, 0);
  assert.ok(Math.abs(laugh.end - 1.06) < .01, 'the laugh ends where “Oh,” would begin at this voice’s pace: ' + laugh.end);
  assert.equal(expressionAt(track, .5).face, 'laughing');
  assert.equal(expressionAt(track, 1.6).face, 'amused');
  // A first word spoken at the usual pace hides no sound.
  const plain = expressionTrack(authored, { marks: [[0, 0, .24], ...heard.slice(1)], duration: 4.2, length: reply.length });
  assert.ok(plain.sounds[0].end - plain.sounds[0].start < .01);
});

test('a silent reader sees the face of the phrase on screen', async () => {
  const { expressionCues, faceWhileReading, feelingAt } = await cues;
  const authored = expressionCues(text, directed);
  assert.equal(feelingAt(authored, 0).face, 'sheepish', 'the reply opens on the feeling its delivery names');
  // “Okay. I waited.” has no direction of its own, so the opening feeling carries on.
  assert.equal(faceWhileReading(authored, 5, 20).face, 'sheepish');
  assert.equal(faceWhileReading(authored, 21, 39).face, 'hurt', 'the phrase that begins with a direction wears its feeling');
  assert.equal(faceWhileReading(authored, 40, 54).face, 'laughing', 'a laugh in the phrase shows, with no recording to time it');
  // Captions can start a character early or late around a space. The phrase still wears its own feeling.
  assert.equal(faceWhileReading(authored, 20, 38).face, 'hurt');
  assert.equal(faceWhileReading(authored, 4, 19).face, 'sheepish');
  assert.equal(faceWhileReading(expressionCues(text, { emotion: 'concerned' }), 21, 39).face, 'concerned');
});

test('without word times the cues follow the sentence starts', async () => {
  const { expressionCues, expressionTrack, expressionAt } = await cues;
  const sentences = [[4, .2], [10, .8], [20, 1.5], [39, 3.6], [text.length, 5.7]];
  const track = expressionTrack(expressionCues(text, directed), { sentences, duration: 7.2, length: text.length });
  assert.equal(expressionAt(track, 1).face, 'sheepish');
  assert.equal(expressionAt(track, 4).face, 'hurt');
  assert.equal(expressionAt(track, 6.5).face, 'wry');
});

test('a direction that names no feeling is refused, so a face never stays behind the voice', async () => {
  const { Interview } = await import('../../js/stakeholder-interview/conversation.mjs');
  const scenario = { id: 'lab', title: 'Lab', brief: 'A lost sample.', stakeholders: [{ id: 'nurse', name: 'Lea', role: 'Nurse',
    cast: 'pm', voice: 'sample', intro: 'Hello.', turns: [{ id: 'incident', kind: 'Open', label: 'What happened?',
      reply: 'It was gone. I looked everywhere.', delivery: 'worried, talking fast',
      phrasing: { 'I looked everywhere.': '[sighs] [in a rush] I looked everywhere.' } }] }] };
  assert.throws(() => new Interview(scenario), /incident: direction names no feeling: \[in a rush\]/);
  scenario.stakeholders[0].turns[0].phrasing = { 'I looked everywhere.': '[sighs] [frustrated] I looked everywhere.' };
  assert.doesNotThrow(() => new Interview(scenario));
});

test('every direction in the Mars interview gives the portrait a face or a sound', async () => {
  const { directionProblems } = await cues;
  const scenario = yaml.load(readFileSync('_data/stakeholder_interviews/mars-friends.yml', 'utf8'));
  for (const person of scenario.stakeholders) {
    assert.deepEqual(directionProblems({ delivery: person.introDelivery, phrasing: person.introPhrasing }, person.intro), [], person.id);
    for (const turn of person.turns) assert.deepEqual(directionProblems(turn, turn.reply), [], turn.id);
  }
});
