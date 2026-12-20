// The User Stories video narration's teaching contract: motivation, the
// anatomy of a story, then INVEST; every cue a picture on the story wall; a
// check after every teaching section and a summary quiz on a new product;
// rendered speech; notes that keep every taught term; and one source for the
// running example's story texts.
const { loadStory, loadRegistry } = require('../narration/source');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync, statSync } = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');

const root = path.resolve(__dirname, '../..');
const read = file => readFileSync(path.join(root, file.replace(/^\//, '')), 'utf8');
const frontMatter = file => yaml.load(read(file).split('---')[1]);

const topic = 'user_stories';
const story = loadStory(topic);
const lesson = loadRegistry('video')[topic];
const quizzes = yaml.load(read(`_data/explainers/${topic}_quizzes.yml`));
const cues = story.scenes.flatMap(scene => scene.cues);
const INVEST = ['independent', 'negotiable', 'valuable', 'estimable', 'small', 'testable'];
// Sections that only set the scene (the opening story, the INVEST overview) have no check.
const UNCHECKED = ['intro', 'invest'];
const TAUGHT = [
  'user story', 'functional requirement', 'promise to talk', 'role', 'empathy', 'user or customer', 'action', 'goal',
  'acceptance criteria', 'scope', 'given', 'invest', ...INVEST, 'design decision', 'constraint', 'task', 'spike', 'sprint',
  'crumb', 'guidelines', 'depends on context', 'trade off',
];

test('motivation comes first, then the anatomy of a story, then INVEST, one letter per scene', () => {
  assert.deepEqual(lesson.parts, ['Motivation', 'Anatomy', 'INVEST']);
  const parts = story.scenes.map(scene => scene.part).filter(Boolean);
  assert.deepEqual([...new Set(parts)], lesson.parts, 'parts appear in order, each in one run');
  assert.equal(story.scenes.at(-1).part, undefined, 'the recap closes the lesson outside the parts');
  const ids = story.scenes.map(scene => scene.id);
  assert.deepEqual(ids.slice(ids.indexOf('independent'), ids.indexOf('testable') + 1), INVEST, 'the six criteria in the acronym\'s order');
  for (const scene of story.scenes.filter(each => each.part)) assert.ok(scene.outline, `${scene.id} has a name for the outline`);
});

test('every cue is a scene on the animated stage and describes its picture in words', () => {
  assert.equal(story.slides, undefined, 'structured text is drawn on the stage');
  assert.equal(story.diagrams, undefined, 'diagrams are drawn on the stage');
  for (const scene of story.scenes) {
    assert.equal(scene.animation, true, `${scene.id} is animated`);
    assert.deepEqual(scene.show, ['animation'], `${scene.id} shows only the animation`);
    for (const cue of scene.cues) {
      assert.ok(cue.visual.length >= 60, `${scene.id}/${cue.id} describes its picture in words`);
      assert.ok(cue.step.trim() && cue.note.trim(), `${scene.id}/${cue.id}: step and note`);
    }
  }
});

test('the narration teaches in cues of 30 to 55 words, without dates or attribution', () => {
  for (const cue of cues) {
    const words = cue.text.split(/\s+/).length;
    assert.ok(words >= 30 && words <= 55, `${words} words: ${cue.text.slice(0, 40)}`);
    assert.doesNotMatch(cue.text, /\b(1[89]|20)\d\d\b|Wake|Cohn|Jeffries|Patton|Lucassen|Connextra|the (book|paper|slides|lecture|chapter) (says|calls|shows)/i);
  }
});

// The instructor's brief for the wording (video-narration skill, section 1a): full sentences that lead
// into one another, no clipped fragments ("Nothing."), and the student addressed as the student. The
// opening puts the student into one scene they know; no later line assigns a part ("you are on the team").
test('the narration speaks in full sentences and assigns the learner no part to play', () => {
  for (const scene of story.scenes) {
    for (const cue of scene.cues) {
      const at = `${scene.id}/${cue.id}`;
      for (const sentence of cue.text.split(/(?<=[.?!])\s+/)) {
        assert.ok(sentence.trim().split(/\s+/).length >= 3, `${at}: "${sentence}" is a fragment`);
      }
      assert.doesNotMatch(cue.text, /\byou(?:'re| are) (?:a|an|the|on)\b/i, `${at} assigns the learner a part`);
      assert.doesNotMatch(cue.text, /\u2014/, `${at} uses a dash where the sentence should continue`);
    }
  }
});

// How the voice is directed (docs/user-stories-narration.md, "Delivery"). An audition of 48 clips showed
// that a tag leans on a short phrase and that several tags in one cue dilute each other.
test('the voice is directed cue by cue, with at most two short tagged phrases', () => {
  const source = yaml.load(read(`_data/narrations/${topic}.yml`));
  const tag = /<(stress|emphasis|slow|soft|forceful|fast|whisper)>([^<]*)<\/\1>/g;
  let directed = 0;
  for (const scene of source.scenes) {
    for (const cue of scene.cues) {
      const at = `${scene.id}/${cue.id}`;
      if (cue.delivery || cue.phrasing) directed += 1;
      const tagged = Object.values(cue.phrasing || {}).flatMap(value => [...value.matchAll(tag)]);
      assert.ok(tagged.length <= 2, `${at} tags ${tagged.length} phrases`);
      for (const [, name, words] of tagged) {
        const count = words.replace(/"/g, '').trim().split(/\s+/).length;
        assert.ok(count <= (name === 'slow' ? 5 : 3), `${at}: "${words}" is too long for <${name}>`);
      }
    }
  }
  assert.equal(directed, cues.length, 'every cue says how it is performed');
});

test('a story\'s actor is a real user or customer, in the speech and in every check\'s key', () => {
  for (const cue of cues) {
    // The one developer story is the Valuable scene's example of a card that is not a user story.
    const actors = [...cue.text.matchAll(/\bas an? ([a-z]+(?: [a-z]+)?)/gi)].map(match => match[1].toLowerCase());
    for (const actor of actors) assert.doesNotMatch(actor, /^(system|app|server|database)\b/, cue.text.slice(0, 40));
  }
  const roleRule = story.scenes.find(scene => scene.id === 'role').cues.at(-1).text;
  assert.match(roleRule, /real user or customer of the product/);
  assert.match(roleRule, /never the system or the developer/);
  for (const check of Object.values(quizzes)) {
    for (const question of check.questions || [check]) {
      const key = String(question.options[question.correct_index]);
      assert.doesNotMatch(key, /^As (a|an|the) [^,]*\b(system|developer)\b/i, key);
    }
  }
});

test('each prediction leaves time to think before the next cue of its scene answers it', () => {
  story.scenes.forEach(scene => scene.cues.forEach((cue, index) => {
    if (!cue.prediction) return;
    assert.ok(cue.pause_after >= 4, `${scene.id}/${cue.id}: a prediction pauses at least 4 seconds`);
    assert.ok(scene.cues[index + 1], `${scene.id}/${cue.id}: the next cue in its scene answers it`);
    assert.match(cue.text, /\?/, `${scene.id}/${cue.id} asks a question`);
  }));
  assert.equal(cues.filter(cue => cue.prediction).length, 3);
});

test('every teaching section ends in a valid check, and the last is a summary quiz on a new product', () => {
  assert.deepEqual(Object.keys(quizzes), story.scenes.map(scene => scene.id).filter(id => !UNCHECKED.includes(id)));
  const summary = quizzes.summary;
  assert.ok(summary.questions.length >= 6, 'the summary quiz covers the story\'s parts and INVEST');
  for (const question of summary.questions) assert.match(question.question, /gear desk/, 'a new product, not the example');
  const keyPositions = new Set();
  for (const [id, check] of Object.entries(quizzes)) {
    for (const question of check.questions || [check]) {
      assert.doesNotMatch(question.question, /Reunite|lost-and-found/i, `${id}: the checks use new products`);
      const key = question.options[question.correct_index];
      keyPositions.add(question.correct_index);
      assert.ok(question.options.length >= 3 && key && question.explanation.trim(), id);
      const others = question.options.filter((_, index) => index !== question.correct_index).map(option => option.length).sort((a, b) => a - b);
      assert.ok(key.length <= 1.8 * others[Math.floor(others.length / 2)] + 1, `${id}: the key is not conspicuously long`);
      question.options.forEach((_, index) => {
        if (index !== question.correct_index) assert.ok(question.option_feedback[index], `${id}: feedback for every wrong option`);
      });
      for (const [index, feedback] of Object.entries(question.option_feedback || {})) {
        assert.notEqual(Number(index), question.correct_index, `${id}: feedback on the key never fires`);
        assert.doesNotMatch(feedback, /misconception|option [A-D]\b|first option|last option/i);
      }
      assert.doesNotMatch(question.explanation, /option [A-D]\b|first option|last option/i);
    }
  }
  assert.deepEqual([...keyPositions].sort(), [0, 1, 2, 3], 'the key appears in every position');
});

test('the last cue before every check holds its picture for a viewing pause', () => {
  const timing = JSON.parse(read(`_data/explainers/${topic}_timing.json`));
  for (const scene of story.scenes.filter(each => quizzes[each.id])) {
    assert.ok(scene.cues.at(-1).pause_after >= 2.5, `${scene.id} pauses before its check`);
  }
  // js/narration-transport.js opens a check 0.3 s before its section's boundary.
  timing.scenes.filter(scene => quizzes[scene.id]).forEach(scene => {
    const viewingTime = scene.end - 0.3 - scene.cues.at(-1).speech_end;
    assert.ok(viewingTime >= 2, `${scene.id}: only ${viewingTime.toFixed(2)} s to inspect the picture before the check`);
  });
});

test('speech, captions, and timing are generated from the published script', () => {
  const timing = JSON.parse(read(`_data/explainers/${topic}_timing.json`));
  assert.equal(timing.speech_sha256, story.speech_sha256, 'Regenerate audio, captions, and timing after editing the script.');
  assert.equal(timing.scenes.length, story.scenes.length);
  let end = 0;
  timing.scenes.forEach((scene, index) => {
    assert.equal(scene.id, story.scenes[index].id);
    assert.equal(scene.cues.length, story.scenes[index].cues.length);
    scene.cues.forEach(cue => {
      assert.equal(cue.start, end);
      assert.ok(cue.start < cue.speech_end && cue.speech_end < cue.end, 'speech ends inside its cue, before the pause');
      end = cue.end;
    });
  });
  assert.equal(timing.duration, end);
  assert.ok(timing.duration >= 12 * 60 && timing.duration <= 16.5 * 60, `the lesson runs ${(timing.duration / 60).toFixed(1)} minutes`);
  const captions = read(story.captions);
  assert.equal((captions.match(/ --> /g) || []).length, cues.length);
  cues.forEach(cue => assert.ok(captions.includes(cue.text), cue.text.slice(0, 40)));
  const size = statSync(path.join(root, story.audio)).size;
  assert.ok(size > 0 && size * 8 / timing.duration < 64000);
});

test('the chapter, its views, the story-wall frame, and the paired song are wired to the registry', () => {
  const chapter = read(lesson.chapter.replace('.html', '.md'));
  assert.match(chapter, /\{% include narration\.html topic="user_stories" %\}/);
  assert.match(chapter, /\{% include song-video\.html song=site\.data\.songs\.invest_in_your_stories id="user-stories-song" narration="user_stories-video" %\}/,
    'the final check continues to the song');
  assert.ok(chapter.indexOf('narration.html') < chapter.indexOf('song-video.html'), 'the lesson comes before the song');
  for (const view of ['read', 'print']) {
    const page = frontMatter(`${lesson.views}/${view}.html`);
    assert.equal(page.layout, 'narrated-pattern-reader');
    assert.equal(page.video_narration, true);
    assert.equal(page.topic, topic);
  }
  const stage = frontMatter(lesson.animation.page);
  assert.equal(stage.layout, 'video-narration-stage');
  assert.equal(stage.topic, topic);
  assert.equal(lesson.animation.theme, 'story-wall');
  for (const file of [...lesson.animation.styles, ...lesson.animation.scripts]) assert.ok(existsSync(path.join(root, file)), file);
  const scripts = lesson.animation.scripts.map(file => path.basename(file));
  assert.ok(scripts.indexOf('story-kit.js') < scripts.indexOf('user-stories-kit.js'), 'the topic kit builds on the story kit');
  assert.ok(scripts.indexOf('wall-kit.js') < scripts.indexOf('user-stories-kit.js'), 'the topic kit builds on the wall kit');
  assert.ok(scripts.indexOf('user-stories-art.js') < scripts.indexOf('user-stories-kit.js'), 'the kit places the art');
  assert.equal(scripts.at(-1), 'user-stories.js', 'the choreography\'s entry loads after its kits and its part modules');
});

test('the running example\'s stories have one source, and it says what the narration says', () => {
  const kit = read('js/video-narration/user-stories-kit.js');
  const speech = cues.map(cue => cue.text).join(' ');
  // Each line of a story card that the narrator reads aloud, as the kit writes it.
  for (const line of [
    'student who lost an item', 'to search the found items', 'to get an alert when someone turns it in',
    'I can get it back as soon as possible', 'to pick the drop-off desk from a dropdown list',
    'a script that fills the app with sample items', 'to check that someone claiming an item really owns it',
    'to manage the lost-and-found box', 'reporting it to be quick and easy',
  ]) {
    assert.ok(kit.includes(line), `the kit holds the story line "${line}"`);
    assert.ok(speech.includes(line), `the narration says "${line}"`);
  }
});

test('the printable notes keep every term the narration teaches', () => {
  const notes = yaml.load(read(`_data/explainers/${topic}_notes.yml`));
  assert.deepEqual(Object.keys(notes).sort(), story.scenes.flatMap(scene => scene.cues.map(cue => `${scene.id}-${cue.id}`)).sort());
  const text = Object.values(notes).flat().join(' ').replace(/\*\*/g, '').toLowerCase();
  assert.deepEqual(TAUGHT.filter(term => !text.includes(term)), []);
});
