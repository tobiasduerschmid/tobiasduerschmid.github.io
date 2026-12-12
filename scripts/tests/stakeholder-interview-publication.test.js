const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const yaml = require('js-yaml');

const root = path.resolve(__dirname, '../..');
const digest = text => createHash('sha256').update(text).digest('hex');
const read = filename => readFileSync(filename, 'utf8');

function fixture(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'interview-publication-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  function write(file, content) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), content);
  }
  const index = 'SEBook/interviews/index.html';
  write(index, read(path.join(root, index)));
  write('_plugins/stakeholder_interviews.rb', read(path.join(root, '_plugins/stakeholder_interviews.rb')));
  write('_config.yml', 'baseurl: /book\n');
  write('_data/interview_prompts.yml', 'intro: Hi\nrepeat: Would you repeat that?\n');
  write('_data/interview_student_voices.yml', read(path.join(root, '_data/interview_student_voices.yml')));
  write('_layouts/sebook.html', '{{ content }}');
  write('_layouts/stakeholder-interview.html', '{{ page.title }} / {{ page.interview_id }} / {{ page.stakeholder_interview }}');
  function build() {
    return spawnSync('bundle', ['exec', 'ruby', '-rjekyll', '-e', `
      Dir.chdir(ARGV.fetch(0))
      site = Jekyll::Site.new(Jekyll.configuration('quiet' => true, 'incremental' => true))
      site.process
    `, dir], {
      cwd: root, encoding: 'utf8',
    });
  }
  return { write, build, output: name => read(path.join(dir, '_site', 'SEBook/interviews', name)) };
}

function scenario(id, name) {
  const turns = ['incident', 'deadline', 'exception'].map(topic => ({
    id: topic, kind: 'Probe', label: 'Tell me about ' + topic, reply: name + ' recalls ' + topic,
  }));
  return { id, title: name + ' interview', brief: 'Collect evidence.', stakeholders: [
    { id: 'guide', name, role: 'Operator', cast: 'build', voice: 'voice-a', intro: 'Keep {{ this }} literal.', turns },
  ] };
}

test('an incremental Jekyll build publishes independent scenario pages, catalog links and only current recordings', t => {
  const site = fixture(t);
  const museum = scenario('museum', 'Curator');
  const person = museum.stakeholders[0];
  const source = text => digest(person.voice + '\n' + text);
  const name = digest('recording') + '.mp3';
  site.write('assets/stakeholder-interviews/speech/' + name, 'recording');
  site.write('_data/stakeholder_interview_audio/museum.json', JSON.stringify({
    version: 1,
    rhythm: { [name]: '00HH00', [digest('absent') + '.mp3']: '00UU00' },
    clips: { 'guide/intro': name, 'guide/incident': name, 'guide/deadline': digest('absent') + '.mp3',
      'guide/exception': '../wrong.mp3', 'guide/retired': name },
    sources: { 'guide/intro': source(person.intro), 'guide/incident': source('old script'),
      'guide/deadline': source(person.turns[1].reply), 'guide/exception': source(person.turns[2].reply),
      'guide/retired': source('retired text') },
  }));
  site.write('_data/stakeholder_interviews/museum.yml', yaml.dump(museum));
  let build = site.build();
  assert.equal(build.status, 0, build.stderr);
  assert.equal(site.output('museum/index.html').trim(), 'Curator interview / museum / true');
  assert.deepEqual(JSON.parse(site.output('museum/scenario.json')), {
    scenario: museum, clips: { 'guide/intro': name }, rhythm: { [name]: '00HH00' },
  });

  const ferry = scenario('ferry', 'Captain');
  site.write('_data/stakeholder_interviews/ferry.yml', yaml.dump(ferry));
  person.voice = 'voice-b';
  site.write('_data/stakeholder_interviews/museum.yml', yaml.dump(museum));
  build = site.build();
  assert.equal(build.status, 0, build.stderr);
  assert.deepEqual(JSON.parse(site.output('museum/scenario.json')), { scenario: museum, clips: {}, rhythm: {} });
  assert.deepEqual(JSON.parse(site.output('ferry/scenario.json')), { scenario: ferry, clips: {} });
  assert.equal(site.output('ferry/index.html').trim(), 'Captain interview / ferry / true');
  const catalog = site.output('index.html');
  for (const config of [museum, ferry]) {
    assert.ok(catalog.includes('href="/book/SEBook/interviews/' + config.id + '/"'));
    assert.ok(catalog.includes(config.title));
  }
});

test('publishing a soundtrack requires an existing MP3 for a known scene', t => {
  const site = fixture(t);
  const setting = scenario('museum', 'Curator');
  const file = 'assets/stakeholder-interviews/music/gallery.mp3';
  const source = '_data/stakeholder_interviews/museum.yml';
  setting.music = { guide: '/' + file };
  site.write(source, yaml.dump(setting));

  const missing = site.build();
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /museum.*guide.*existing local MP3/);

  site.write(file, 'background music');
  const published = site.build();
  assert.equal(published.status, 0, published.stderr);
  assert.deepEqual(JSON.parse(site.output('museum/scenario.json')).scenario.music, setting.music);

  setting.music = { misspelled: '/' + file };
  site.write(source, yaml.dump(setting));
  const unknown = site.build();
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.stderr, /museum.*misspelled.*unknown music scene/);
});

test('publishes each student recording for its selected voice and drops only outdated lines after edits', t => {
  const site = fixture(t);
  const setting = scenario('rail', 'Dispatcher');
  const person = setting.stakeholders[0];
  const question = person.turns[0];
  const voices = yaml.load(read(path.join(root, '_data/interview_student_voices.yml')));
  const recordings = [[person.id + '/' + question.id, person.voice, question.reply]];
  for (const {id} of voices) {
    recordings.push(['student/' + id + '/' + question.id, id, question.label]);
    recordings.push(['student/' + id + '/intro', id, 'Hi']);
    recordings.push(['student/' + id + '/repeat', id, 'Would you repeat that?']);
  }
  const manifest = {version:1, clips:{}, sources:{}};
  for (const [key, voice, words] of recordings) {
    const file = digest(key) + '.mp3';
    manifest.clips[key] = file;
    manifest.sources[key] = digest(voice + '\n' + words);
    site.write('assets/stakeholder-interviews/speech/' + file, key);
  }
  site.write('_data/stakeholder_interview_audio/rail.json', JSON.stringify(manifest));
  site.write('_data/stakeholder_interviews/rail.yml', yaml.dump(setting));
  let build = site.build();
  assert.equal(build.status, 0, build.stderr);
  assert.deepEqual(JSON.parse(site.output('rail/scenario.json')).clips, manifest.clips);
  question.label = 'Could you walk me through yesterday?';
  site.write('_data/stakeholder_interviews/rail.yml', yaml.dump(setting));
  build = site.build();
  assert.equal(build.status, 0, build.stderr);
  const remaining = Object.fromEntries(Object.entries(manifest.clips).filter(([key]) =>
    !key.startsWith('student/') || !key.endsWith('/' + question.id)));
  assert.deepEqual(JSON.parse(site.output('rail/scenario.json')).clips, remaining);

  site.write('_data/interview_prompts.yml', 'intro: Hello\nrepeat: Would you repeat that?\n');
  build = site.build();
  assert.equal(build.status, 0, build.stderr);
  const withoutGreetings = Object.fromEntries(Object.entries(remaining).filter(([key]) => !key.endsWith('/intro')));
  assert.deepEqual(JSON.parse(site.output('rail/scenario.json')).clips, withoutGreetings);
  site.write('_data/interview_prompts.yml', 'intro: Hello\nrepeat: Could you run that by me again?\n');
  build = site.build();
  assert.equal(build.status, 0, build.stderr);
  const replyKey = person.id + '/' + question.id;
  assert.deepEqual(JSON.parse(site.output('rail/scenario.json')).clips, {[replyKey]: manifest.clips[replyKey]});
});

test('a setting can choose its own scenery and a bad backdrop gets an author diagnostic', t => {
  const site = fixture(t);
  const setting = scenario('theater','Stagehand');
  function buildWith(backdrop) {
    setting.scene = {location:'Control booth', backdrop};
    site.write('_data/stakeholder_interviews/theater.yml', yaml.dump(setting));
    return site.build();
  }
  site.write('assets/theater-booth.svg','<svg xmlns="http://www.w3.org/2000/svg"/>');
  let build = buildWith('/assets/theater-booth.svg');
  assert.equal(build.status,0,build.stderr);
  assert.equal(JSON.parse(site.output('theater/scenario.json')).scenario.scene.location,'Control booth');
  for (const invalid of ['//external.invalid/scene.svg','/assets/missing-scene.svg','/assets/../_config.yml']) {
    build = buildWith(invalid);
    assert.notEqual(build.status,0);
    assert.match(build.stderr,/theater.*backdrop/);
  }
});

test('opening recordings follow the voice and spoken text independently of scene titles and framing', t => {
  const site = fixture(t);
  const setting = scenario('hall', 'Stagehand');
  const line = {id:'incident', title:'At rehearsal', text:'A performer saw a different cue.'};
  setting.opening = {voice:'narrator-a', beats:[line]};
  const key = 'opening/incident';
  const file = digest('intro recording') + '.mp3';
  site.write('assets/stakeholder-interviews/speech/' + file, 'intro recording');
  site.write('_data/stakeholder_interview_audio/hall.json', JSON.stringify({
    version:1, clips:{[key]:file}, sources:{[key]:digest('narrator-a\n' + line.text)},
  }));
  function published() {
    site.write('_data/stakeholder_interviews/hall.yml', yaml.dump(setting));
    const build = site.build();
    assert.equal(build.status, 0, build.stderr);
    return JSON.parse(site.output('hall/scenario.json'));
  }
  assert.deepEqual(published().clips, {[key]:file});
  line.title = 'A different cue';
  line.view = 'stage';
  assert.deepEqual(published(), {scenario:setting, clips:{[key]:file}});
  setting.opening.voice = 'narrator-b';
  assert.deepEqual(published().clips, {});
  setting.opening.voice = 'narrator-a';
  line.text += ' Who could confirm it?';
  assert.deepEqual(published().clips, {});
});

test('a malformed opening fails publication even before any audio has been rendered', t => {
  const site = fixture(t);
  const setting = scenario('hall', 'Stagehand');
  const beat = {id:'setting', title:'At the desk', text:'The desk flashed green.'};
  for (const opening of [
    {voice:'reader', beats:[]}, {voice:'', beats:[beat]}, {voice:'reader', beats:[beat, beat]},
    {voice:'reader', beats:[{...beat, text:'  '}]}, {voice:'reader', beats:[{...beat, title:''}]},
    {voice:'reader', beats:[{...beat, view:'missing'}]}, {voice:'reader', beats:[{...beat, id:'../desk'}]},
  ]) {
    setting.opening = opening;
    site.write('_data/stakeholder_interviews/hall.yml', yaml.dump(setting));
    const result = site.build();
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /hall.*opening/);
  }
});

test('an illustrated shot diagnoses a missing vector drawing and disallows artwork outside the site', t => {
  const site = fixture(t);
  const hall = scenario('hall', 'Stagehand');
  const beat = {id:'booth', title:'In the booth', text:'The signal arrives.'};
  hall.opening = {voice:'narrator', beats:[beat]};
  site.write('assets/booth/motion.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
  for (const directory of ['/assets/booth', '/absent', '/assets/../booth', '//external.test/booth']) {
    beat.artwork = directory;
    site.write('_data/stakeholder_interviews/hall.yml', yaml.dump(hall));
    const result = site.build();
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /hall\/booth: opening artwork/);
  }
});

test('an unsafe or mismatched scenario name stops publication and reports the offending file', t => {
  const site = fixture(t);
  for (const [filename, id] of [['station', '../station'], ['station', 'ferry'], ['bad.name', 'badname']]) {
    site.write('_data/stakeholder_interviews/' + filename + '.yml', yaml.dump(scenario(id, 'Pilot')));
    const result = site.build();
    assert.notEqual(result.status, 0);
    assert.ok(result.stderr.includes(filename + '.yml'), result.stderr);
    if (filename === 'station') site.write('_data/stakeholder_interviews/station.yml', yaml.dump(scenario('station', 'Pilot')));
  }
});
