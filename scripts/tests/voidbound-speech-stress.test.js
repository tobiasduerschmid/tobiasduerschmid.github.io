const { test } = require('node:test');
const assert = require('node:assert/strict');

const cues = import('../../js/voidbound/speech-cues.mjs');
const articulation = import('../../js/voidbound/articulation.mjs');

const near = (actual,expected,label) =>
  assert.ok(Math.abs(actual-expected)<1e-9,label+': '+actual+' instead of '+expected);

function assertPhrases(actual,expected) {
  assert.equal(actual.length,expected.length,'number of phrases');
  expected.forEach(([from,to],i)=>{
    near(actual[i][0],from,'start of phrase '+i);
    near(actual[i][1],to,'end of phrase '+i);
  });
}

async function everyClip() {
  const { performances, openingPerformances } = await cues;
  return [...Object.entries(openingPerformances),...Object.entries(performances)];
}

test('a phrase runs from its first sound to the next real silence, on the host clock', async () => {
  const { speechPhrases } = await articulation;
  // “Captain, (.20 s of silence) your daughter's on the private channel.”
  assertPhrases(speechPhrases('distress-0',0,3),[[.05,.55],[.75,2.45]]);
  assertPhrases(speechPhrases('distress-0',10,12),[[10.05,10.55],[10.75,12]]);
  assertPhrases(speechPhrases('distress-0',10,10.6),[[10.05,10.55]]);
});

test('a line without an alignment is one phrase without stressed words', async () => {
  const { speechPhrases, speechStresses } = await articulation;
  assertPhrases(speechPhrases('never-recorded',4,7),[[4,7]]);
  assert.deepEqual(speechStresses('never-recorded',4,7),[]);
});

test('only a silence of at least 0.14 s separates two phrases', async () => {
  const { speechPhrases } = await articulation;
  for (const [clip,[phones]] of await everyClip()) {
    const phrases=speechPhrases(clip,0,Infinity);
    const sounds=phones.split(' ').map(key=>({ at:parseInt(key,10)/100, silent:key.endsWith('SIL') }));
    const voiced=sounds.filter(sound=>!sound.silent);
    for (const { at } of voiced) {
      assert.ok(phrases.some(([from,to])=>at>=from-1e-9 && at<=to+1e-9),clip+' sound at '+at);
    }
    let breaks=0;
    for (let i=1; i<sounds.length; i++) {
      if (!sounds[i].silent || sounds[i-1].silent) continue;
      const next=voiced.find(sound=>sound.at>=sounds[i].at);
      if (next && next.at-sounds[i].at>=.14-1e-9) breaks++;
    }
    assert.equal(phrases.length,1+breaks,clip);
  }
});

test('the head has something to mark on “daughter’s” and on “channel”', async () => {
  const { speechStresses } = await articulation;
  const words=Object.entries((await cues).openingPerformances['distress-0'][1]);
  const start=20;
  const marked=speechStresses('distress-0',start,start+3).map(({at})=>
    words.filter(([,from])=>start+from/100<=at).at(-1)[0]);
  assert.deepEqual(marked,['captain',"daughter's",'channel']);
});

test('every phrase of every recording has a stressed word, and none follow too closely', async () => {
  const { speechPhrases, speechStresses } = await articulation;
  for (const [clip,[phones]] of await everyClip()) {
    const phrases=speechPhrases(clip,0,Infinity), stresses=speechStresses(clip,0,Infinity);
    const vowels=phones.split(' ').filter(key=>/\d[AEIOU]/.test(key)).map(key=>parseInt(key,10)/100);
    let counted=0;
    for (const [from,to] of phrases) {
      const own=stresses.filter(({at})=>at>=from && at<=to);
      counted+=own.length;
      if (vowels.some(at=>at>=from-1e-9 && at<to)) {
        assert.ok(own.length,clip+' has no beat from '+from+' to '+to);
        near(Math.max(...own.map(({size})=>size)),1,clip+' strongest beat');
      }
      // A mark goes with its word when the times of the sounds are corrected.
      own.slice(1).forEach(({at},i)=>
        assert.ok(at-own[i].at>=.65,clip+' beats '+(at-own[i].at)+' s apart'));
    }
    assert.equal(counted,stresses.length,clip+' has a beat outside its phrases');
    for (const { size } of stresses) assert.ok(size>=.62 && size<=1,clip+' size '+size);
  }
});

test('the approved marks belong to the very recording that is played', async () => {
  const { emphasis } = await import('../../js/voidbound/emphasis.mjs');
  const { recordingHash } = await import('../voidbound-recording-hash.mjs');
  const clips = Object.fromEntries(await everyClip());
  assert.ok(Object.keys(emphasis).length > 90);
  for (const [clip,[hash,marks]] of Object.entries(emphasis)) {
    assert.equal(hash,recordingHash(clip),clip+' has a new take: run scripts/plan-voidbound-emphasis.mjs');
    const vowels=clips[clip][0].split(' ').filter(key=>/\d[AEIOU]/.test(key)).length;
    for (const mark of marks.split(' ')) assert.ok(+mark.split(':')[0]<vowels,clip+' has no vowel for '+mark);
  }
});
