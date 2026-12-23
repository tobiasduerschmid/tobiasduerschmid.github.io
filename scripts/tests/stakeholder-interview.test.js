const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const yaml = require('js-yaml');

const model = import('../../js/stakeholder-interview/conversation.mjs');
const answer = (id, label, extra = {}) => ({id, kind: 'Open', label, reply: label + ' reply.', ...extra});
function clinic() {
  return {id: 'clinic', title: 'Morning handover', brief: 'A sample went missing.',
    stakeholders: [
      {id: 'nurse', name: 'Lea', role: 'Ward nurse', cast: 'pm', voice: 'sample', intro: 'I sent it.',
        turns: [answer('incident', 'Walk me through yesterday.', {keywords: ['last shift']}),
          answer('sample', 'Which sample went missing?')]},
      {id: 'porter', name: 'Ali', role: 'Porter', cast: 'build', voice: 'sample', intro: 'I collect them.',
        turns: [answer('rounds', 'Describe your rounds.'),
          answer('handoff', 'What happens at handover?', {kind:'Probe', requires: ['incident']})]}],
    goals: [{id:'trace', label:'Handover', requires:['incident','handoff'], feedback:'Check both accounts.'}]};
}
test('a different setting can disclose a follow-up with another person and preserve the sources for a draft', async () => {
  const {Interview} = await model;
  const session = new Interview(clinic());
  assert.deepEqual(session.available('porter').map(t=>t.id), ['rounds']);
  assert.throws(() => session.ask('porter','handoff'));
  assert.throws(() => session.ask('porter','incident'));
  session.ask('nurse','incident');
  assert.deepEqual(session.available('porter').map(t=>t.id), ['rounds','handoff']);
  session.ask('porter','handoff');
  session.pin('handoff');
  assert.equal(session.covered(session.scenario.goals[0]), false);
  session.pin('incident');
  assert.equal(session.covered(session.scenario.goals[0]), true);
  session.notes = 'Check the collection time.';
  const resumed = new Interview(clinic(), session.snapshot());
  assert.deepEqual(resumed.snapshot(), session.snapshot());
  assert.match(resumed.notebookText(), /Ward nurse/);
  assert.match(resumed.notebookText(), /Check the collection time/);
  resumed.unpin('incident');
  assert.equal(resumed.covered(resumed.scenario.goals[0]), false);
});
test('meeting a stakeholder is remembered without earning evidence or spending an opening question', async () => {
  const {Interview} = await model;
  const interview = new Interview(clinic());
  const choices = interview.choices('nurse');
  assert.equal(interview.meet('nurse'), true);
  assert.equal(interview.meet('nurse'), false);
  assert.deepEqual(interview.choices('nurse'), choices);
  assert.deepEqual(interview.history, []);
  assert.deepEqual(interview.leads(), []);
  const resumed = new Interview(clinic(), interview.snapshot());
  assert.equal(resumed.meet('nurse'), false);
  assert.equal(resumed.meet('porter'), true);
});

test('older drafts recognize previously interviewed people, including the selected speaker, but briefing notes alone have met nobody', async () => {
  const {Interview} = await model;
  const old = new Interview(clinic(), {version:1, speaker:'porter', history:['incident']});
  assert.equal(old.meet('nurse'), false);
  assert.equal(old.meet('porter'), false);
  const notes = new Interview(clinic(), {version:1, speaker:'nurse', notes:'Check the handoff', enteredInterview:false});
  assert.equal(notes.meet('nurse'), true);
});

test('matching own words offers only available prompts and never records a question by guessing', async () => {
  const {Interview,matchTurns} = await model;
  const session = new Interview(clinic());
  assert.deepEqual(matchTurns(session.available('nurse'),'tell me about your LAST shift').map(t=>t.id), ['incident']);
  assert.deepEqual(matchTurns(session.available('porter'),'what happened at handover'), []);
  assert.deepEqual(matchTurns(session.available('nurse'),'rainbows'), []);
  assert.deepEqual(session.history, []);
});
test('an earlier exchange can open a question and a later local or remote answer can retire it', async () => {
  const {Interview} = await model;
  for (const [speaker, blocker] of [['porter','rounds'], ['nurse','sample']]) {
    const scenario = clinic();
    scenario.stakeholders[1].turns[1].unless = ['rounds','sample'];
    const session = new Interview(scenario);
    session.ask('nurse','incident');
    assert.equal(session.leads()[0].turn.id, 'handoff');
    session.ask('porter','handoff');
    session.pin('handoff');
    session.ask(speaker,blocker);
    const resumed = new Interview(scenario, session.snapshot());
    assert.equal(resumed.available('porter').some(t => t.id === 'handoff'), false);
    assert.throws(() => resumed.ask('porter','handoff'), /Unavailable/);
    assert.deepEqual(resumed.leads(), []);
    assert.ok(resumed.pins.has('handoff'));
  }
});
test('search puts fresh matching lines ahead of stronger matches already asked', async () => {
  const {Interview} = await model;
  const scenario = clinic();
  scenario.stakeholders[0].turns[1].keywords = ['yesterday morning'];
  const session = new Interview(scenario);
  session.ask('nurse','incident');
  assert.deepEqual(session.choices('nurse', {phrase:'walk yesterday'}).map(t=>t.id), ['sample','incident']);
  assert.deepEqual(session.choices('nurse').map(t=>t.id), ['sample','incident']);
});
test('the suggested next question is the first one not yet asked, and a search suggests none', async () => {
  const {Interview} = await model;
  const scenario = clinic();
  scenario.stakeholders[0].turns.push(answer('ward-log', 'Who signed for that sample?', {kind:'Probe', requires:['incident']}));
  const session = new Interview(scenario);
  assert.equal(session.suggestion('nurse').id, 'incident');
  session.ask('nurse', 'incident');
  // The follow-up to the account just given comes first, ahead of the other opening question.
  assert.equal(session.suggestion('nurse').id, 'ward-log');
  assert.equal(session.suggestion('nurse', {kind:'Open'}).id, 'sample');
  assert.equal(session.suggestion('nurse', {phrase:'sample'}), null);
  session.ask('nurse', 'ward-log');
  session.ask('nurse', 'sample');
  assert.equal(session.suggestion('nurse'), null, 'nothing is left to suggest');
});
test('returning to someone surfaces the follow-up to the account they just gave', async () => {
  const {Interview} = await model;
  const scenario = clinic();
  scenario.stakeholders[0].turns.push(answer('ward-log', 'Who signed for that sample?', {kind:'Probe', requires:['incident']}));
  const interview = new Interview(scenario);
  interview.ask('nurse','incident');
  interview.ask('porter','rounds');
  const resumed = new Interview(scenario, interview.snapshot());
  assert.equal(resumed.choices('nurse')[0].id, 'ward-log');
});
test('a turn has to be reachable in one conversation, respecting the order in which alternatives close', async () => {
  const {Interview} = await model;
  const scenario = clinic();
  const [incident, sample] = scenario.stakeholders[0].turns;
  scenario.stakeholders[1].turns[1].requires = ['incident','sample'];
  incident.unless = ['sample'];
  sample.unless = ['incident'];
  assert.throws(() => new Interview(scenario), /handoff/);
  sample.unless = ['sample']; // This question may be asked once, including after the incident.
  const session = new Interview(scenario);
  session.ask('nurse','incident');
  session.ask('nurse','sample');
  assert.equal(session.ask('porter','handoff').id, 'handoff');
});
test('a changed scenario safely restores surviving interview entries, never accepts an unearned pin', async () => {
  const {Interview} = await model;
  const session = new Interview(clinic(), {version:1,history:['deleted','handoff','incident'],pins:['incident','handoff','sample'],notes:'My draft',speaker:'deleted'});
  assert.deepEqual(session.history,['incident']);
  assert.deepEqual([...session.pins],['incident']);
  assert.equal(session.speaker,'nurse');
  assert.equal(session.notes,'My draft');
});
test('existing notebooks keep answers heard before the interview supported retiring questions', async () => {
  const {Interview} = await model;
  const scenario = clinic();
  scenario.stakeholders[1].turns[1].unless = ['sample'];
  const old = {version:1, history:['incident','sample','handoff'], pins:['handoff'], speaker:'porter'};
  const restored = new Interview(scenario, old);
  assert.equal(restored.lastReply('porter').id, 'handoff');
  assert.ok(restored.notebookText().includes('What happens at handover?'));
  assert.throws(() => restored.ask('porter','handoff'), /Unavailable/);
  const secondVisit = new Interview(scenario, restored.snapshot());
  assert.equal(secondVisit.lastReply('porter').id, 'handoff');
  assert.ok(secondVisit.pins.has('handoff'));
});
test('adding an introductory question preserves a legitimate older notebook without exposing that probe on a new visit', async () => {
  const {Interview} = await model;
  const scenario = clinic();
  const probe = scenario.stakeholders[0].turns[1];
  probe.requires = ['incident'];
  scenario.previousRequirements = {sample:[]};
  const old = {version:1, speaker:'nurse', history:['sample'], pins:['sample'], notes:'Verify the label.'};
  const resumed = new Interview(scenario, old);
  assert.deepEqual(resumed.history,['sample']);
  assert.ok(new Interview(scenario, resumed.snapshot()).pins.has('sample'));
  assert.equal(resumed.notes,old.notes);
  const fresh = new Interview(scenario);
  assert.ok(!fresh.available('nurse').some(t=>t.id==='sample'));
  const modified = {...fresh.snapshot(), history:['sample'], pins:['sample']};
  assert.deepEqual(new Interview(scenario,modified).history,[]);
});
test('author diagnostics identify duplicate, missing, and unreachable turns including cycles across roles', async () => {
  const {Interview} = await model;
  for (const [change, reason] of [
    [s=>s.stakeholders[1].turns[0].id='incident', /incident/],
    [s=>s.goals[0].requires=['elsewhere'], /elsewhere/],
    [s=>s.stakeholders[0].turns[0].requires=['handoff'], /incident|handoff/],
    [s=>s.stakeholders[0].turns[0].evidence='I saw the sample.', /evidence/i],
    [s=>s.stakeholders[0].turns[0].id='intro', /intro/],
    [s=>s.stakeholders[0].turns[0].id='repeat', /repeat/],
    [s=>s.stakeholders[0].turns[0].unless=['unknown-source'], /unless.*unknown-source/],
    [s=>s.stakeholders[0].turns[0].gesture='typo', /gesture/],
    [s=>s.stakeholders[0].face={appearance:'round'}, /nurse.*appearance/],
    [s=>s.stakeholders[0].face={accessories:'glasses'}, /nurse.*accessories/],
    [s=>s.stakeholders[0].face={hairColour:'#191720'}, /nurse.*hairColour/],
  ]) {
    const scenario = clinic(); change(scenario);
    assert.throws(()=>new Interview(scenario), reason);
  }
});
test('a clarification is offered only straight after the answer it asks about', async () => {
  const {Interview} = await model;
  const scenario = clinic();
  scenario.stakeholders[0].turns.push(answer('meaning', 'What do you mean by missing?', {kind:'Probe', follows:['incident']}));
  const offered = visit => visit.available('nurse').some(turn => turn.id === 'meaning');
  const visit = new Interview(scenario);
  assert.equal(offered(visit), false);
  visit.ask('nurse', 'incident');
  assert.equal(offered(visit), true);
  assert.equal(visit.choices('nurse')[0].id, 'meaning');
  assert.equal(offered(new Interview(scenario, visit.snapshot())), true, 'a reload keeps the moment');
  visit.ask('porter', 'rounds');
  assert.equal(offered(visit), false, 'any other exchange ends the moment');
  assert.throws(() => visit.ask('nurse', 'meaning'), /Unavailable/);

  const asked = new Interview(scenario);
  asked.ask('nurse', 'incident');
  asked.ask('nurse', 'meaning');
  asked.ask('nurse', 'sample');
  assert.deepEqual(new Interview(scenario, asked.snapshot()).history, ['incident', 'meaning', 'sample']);
  assert.deepEqual(new Interview(scenario, {version:1, history:['meaning'], pins:['meaning']}).history, []);
});
test('a clarification has to follow an answer from the same person', async () => {
  const {Interview} = await model;
  for (const follows of [['rounds'], ['elsewhere'], [], 'incident']) {
    const scenario = clinic();
    scenario.stakeholders[0].turns.push(answer('meaning', 'What do you mean?', {follows}));
    assert.throws(() => new Interview(scenario), /meaning.*follows/);
  }
});
test('every published interview has reachable conversations and reviewable evidence', async () => {
  const {Interview} = await model;
  const path = require('node:path');
  const dir = path.join(__dirname,'../../_data/stakeholder_interviews');
  for (const file of require('node:fs').readdirSync(dir).filter(f=>f.endsWith('.yml'))) {
    const scenario = yaml.load(readFileSync(path.join(dir,file),'utf8'));
    assert.equal(file, scenario.id+'.yml');
    const session = new Interview(scenario);
    let count;
    do {
      count = session.history.length;
      for (const person of scenario.stakeholders) {
        const turn = session.available(person.id).find(turn => !session.heard.has(turn.id));
        if (turn) { session.ask(person.id, turn.id); session.pin(turn.id); }
      }
    } while (session.history.length > count);
    assert.ok(scenario.goals.every(goal=>session.covered(goal)));
  }
});
test('evidence opens leads across stakeholders in sequence, including after reload', async () => {
  const {Interview} = await model;
  const scenario = clinic();
  scenario.stakeholders[0].turns.push(answer('verify','Does that match your log?',{kind:'Confirm',requires:['sample','handoff']}));
  const session = new Interview(scenario);
  assert.deepEqual(session.leads(), []);
  session.ask('nurse','incident');
  assert.deepEqual(session.leads().map(e=>[e.person.id,e.turn.id]), [['porter','handoff']]);
  session.ask('porter','handoff');
  assert.deepEqual(session.leads(), []);
  session.ask('nurse','sample');
  assert.deepEqual(new Interview(scenario,session.snapshot()).leads().map(e=>e.turn.id), ['verify']);
  session.ask('nurse','verify');
  assert.deepEqual(session.leads(), []);
});
test('equivalent sourced observations can satisfy a review goal', async () => {
  const {Interview} = await model;
  const scenario = clinic();
  scenario.goals[0].requires = [['sample','incident'],'rounds'];
  const session = new Interview(scenario);
  session.ask('porter','rounds'); session.pin('rounds');
  assert.equal(session.covered(scenario.goals[0]), false);
  session.ask('nurse','sample'); session.pin('sample');
  assert.equal(session.covered(scenario.goals[0]), true);
});
test('either of two questions can uncover a clue for another stakeholder', async () => {
  const {Interview} = await model;
  const scenario = clinic();
  scenario.stakeholders[1].turns[1].requires = [['incident','sample']];
  for (const question of ['sample','incident']) {
    const session = new Interview(scenario);
    assert.deepEqual(session.leads(), []);
    session.ask('nurse',question);
    assert.deepEqual(session.leads().map(e=>e.turn.id), ['handoff']);
    session.ask('porter','handoff');
    assert.deepEqual(session.leads(), []);
  }
});

test('every authored face can be built with the current SE Gym catalog', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const context = {window: {addEventListener() {}}, document: {readyState:'loading', addEventListener() {}}};
  require('node:vm').runInNewContext(fs.readFileSync(require.resolve('../../js/se-gym-hero-avatar.js'),'utf8'), context);
  const gym = context.window.HeroAvatar;
  const dir = path.join(__dirname, '../../_data/stakeholder_interviews');
  for (const file of fs.readdirSync(dir).filter(name => name.endsWith('.yml'))) {
    const scenario = yaml.load(fs.readFileSync(path.join(dir, file), 'utf8'));
    for (const {id, face} of scenario.stakeholders) {
      if (!face || typeof face !== 'object') continue;
      const state = structuredClone(gym.DEFAULTS);
      for (const field of Object.keys(face.appearance ?? {})) {
        assert.ok(Object.hasOwn(state.appearance, field), file + ': ' + id + ': unknown Gym appearance field ' + field);
      }
      Object.assign(state.appearance, face.appearance);
      state.outfit.accessories = face.accessories ?? [];
      const result = gym.validateAvatar(state);
      assert.ok(result.ok, file + ': ' + id + ': ' + result.error);
    }
  }
});

test('a scenario may name a dialogue speed that every narration player offers', async () => {
  const {Interview} = await model;
  const scenario = clinic();
  for (const speed of [0.5, 1, 1.25, 2]) {
    scenario.dialogueSpeed = speed;
    assert.doesNotThrow(() => new Interview(scenario));
  }
  for (const speed of [1.2, '1.25', 3, 0]) {
    scenario.dialogueSpeed = speed;
    assert.throws(() => new Interview(scenario), /dialogueSpeed/, String(speed));
  }
});

test('an optional actor direction is checked for introductions and individual replies', async () => {
  const {Interview} = await model;
  for (const field of ['introEmotion', 'emotion']) {
    const scenario = clinic();
    const actor = scenario.stakeholders[0];
    const owner = field === 'emotion' ? actor.turns[0] : actor;
    owner[field] = 'concerned';
    assert.doesNotThrow(() => new Interview(scenario));
    owner[field] = 'unknown';
    assert.throws(() => new Interview(scenario), /unknown emotion/);
  }
});

test('visual directions require unambiguous words, a recognized face, a degree and an optional focus', async () => {
  const {Interview} = await model;
  const scenario = clinic();
  const person = scenario.stakeholders[0], turn = person.turns[0];
  const cue = {face:'wistful',strength:.3,focus:'recall'};
  person.introExpressions = {'I sent it.':cue};
  turn.reply = 'I was there. I saw it.';
  turn.expressions = {'I was':cue,'I saw':{face:'earnest',strength:1.5}};
  assert.doesNotThrow(() => new Interview(scenario));
  for (const bad of [null, [], {'I':cue}, {'absent':cue}, {'I was':cue,'was there':cue},
    ...[{face:'unknown'},{focus:'missing'},{strength:.29},{strength:1.51},{strength:'1'},{strength:NaN},
      {strength:undefined},{face:null},{strenght:1}].map(change => ({'I was':{...cue,...change}}))]) {
    turn.expressions = bad;
    assert.throws(() => new Interview(scenario), /incident: expression/);
  }
  delete turn.expressions;
  person.introExpressions = {'Not in this greeting':cue};
  assert.throws(() => new Interview(scenario), /nurse: expression/);
});

test('a counting gesture names one unambiguous phrase and uses one to four fingers', async () => {
  const {Interview} = await model;
  const scenario = clinic();
  const turn = scenario.stakeholders[0].turns[0];
  turn.reply = 'One sample here and four samples there.';
  turn.counts = {'One sample': 1, 'four samples': 4};
  assert.doesNotThrow(() => new Interview(scenario));
  for (const counts of [null, ['One'], {missing:1}, {sample:1}, {One:0}, {One:1.5}, {One:5}]) {
    turn.counts = counts;
    assert.throws(() => new Interview(scenario), /count/);
  }
});

const debriefed = () => ({...clinic(), debrief: [
  {id: 'checked', question: 'Whose account did you check?'},
  {id: 'next', question: 'What would you ask next?', probe: 'Why that?'}]});
test('debrief answers travel with the notebook, and answers to retired questions are dropped', async () => {
  const {Interview} = await model;
  const session = new Interview(debriefed());
  session.answerDebrief('checked', 'The porter’s.');
  session.answerDebrief('next', '   ');
  assert.deepEqual(session.snapshot().debrief, {checked: 'The porter’s.'});
  assert.throws(() => session.answerDebrief('retired', 'Old.'));
  const restored = new Interview(debriefed(), {...session.snapshot(), debrief: {checked: 'The porter’s.', retired: 'Old.', next: 7}});
  assert.deepEqual(restored.debriefAnswers, {checked: 'The porter’s.'});
  assert.ok(restored.notebookText().includes('Debrief\n\nWhose account did you check?\nThe porter’s.\n\nWhat would you ask next?'));
  restored.answerDebrief('checked', '');
  assert.equal('debrief' in restored.snapshot(), false);
  assert.equal(new Interview(clinic()).notebookText().includes('Debrief'), false);
});
test('the debrief waits until every stakeholder has answered a question, and a reset keeps what was written', async () => {
  const {Interview} = await model;
  const session = new Interview(debriefed());
  const waiting = () => session.uninterviewed().map(person => person.name);
  session.meet('porter');
  assert.deepEqual(waiting(), ['Lea', 'Ali']);
  session.ask('nurse', 'incident');
  assert.deepEqual(waiting(), ['Ali']);
  session.ask('porter', 'rounds');
  assert.deepEqual(waiting(), []);
  session.answerDebrief('checked', 'Both.');
  session.reset();
  assert.deepEqual(waiting(), ['Lea', 'Ali']);
  assert.deepEqual(session.debriefAnswers, {checked: 'Both.'});
});
test('a debrief question needs a unique id and its wording', async () => {
  const {Interview} = await model;
  const broken = [
    [{id: 'checked', question: 'One?'}, {id: 'checked', question: 'Two?'}],
    [{id: 'checked'}],
    [{id: 'checked', question: 'One?', probe: ' '}],
    {id: 'checked', question: 'One?'}];
  for (const debrief of broken) assert.throws(() => new Interview({...clinic(), debrief}), /[Dd]ebrief/);
});

test('upcoming exchanges come nearest first: what can be asked now, then what those answers open', async () => {
  const {Interview} = await model;
  const scenario = {id: 'lab', title: 'Lab', brief: 'A lost sample.', stakeholders: [
    {id: 'nurse', name: 'Lea', role: 'Nurse', cast: 'pm', voice: 'sample', intro: 'Hello.', turns: [
      answer('incident', 'What happened?'),
      answer('label', 'What was on the label?', {requires: ['incident']}),
      answer('fridge', 'Where was it kept?', {requires: ['label']}),
      answer('means-label', 'What do you mean by label?', {follows: ['label']})]},
    {id: 'porter', name: 'Ali', role: 'Porter', cast: 'build', voice: 'sample', intro: 'Hi.', turns: [
      answer('round', 'Walk me through your round.'),
      answer('handover', 'Who took it from you?', {requires: ['round', 'incident']})]}]};
  const visit = new Interview(scenario);
  const ids = limit => visit.upcoming('nurse', limit).map(({person, turn}) => turn?.id ?? 'greet ' + person.id);
  // A question for the nurse is one step. Turning to the porter is a step and a half, and his questions follow from there.
  assert.deepEqual(ids(), ['incident', 'greet porter', 'label', 'round', 'fridge', 'means-label', 'handover']);
  assert.deepEqual(ids(3), ['incident', 'greet porter', 'label']);
  visit.ask('nurse', 'incident');
  assert.deepEqual(ids(), ['label', 'greet porter', 'fridge', 'means-label', 'round', 'handover'],
    'an answer already heard needs no preparing');
  visit.ask('porter', 'round');
  assert.deepEqual(ids(), ['label', 'fridge', 'means-label', 'handover'], 'someone already spoken with has no greeting to prepare');
});

test('the preloader fetches in the planned order, a few at a time, and a new plan replaces what was waiting', async () => {
  const {createSpeechPreloader} = await import('../../js/stakeholder-interview/speech-preload.mjs');
  const started = [];
  const finish = new Map();
  const load = url => new Promise(resolve => { started.push(url); finish.set(url, resolve); });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const preloader = createSpeechPreloader(load, 2);
  preloader.plan(['a', 'b', 'c', 'd']);
  assert.deepEqual(started, ['a', 'b']);
  preloader.plan(['e', 'b', 'c']);
  finish.get('a')();
  await settle();
  assert.deepEqual(started, ['a', 'b', 'e'], 'the new plan comes first and nothing is fetched twice');
  finish.get('b')();
  finish.get('e')();
  await settle();
  assert.deepEqual(started, ['a', 'b', 'e', 'c'], 'd was dropped with the old plan');
  preloader.stop();
  finish.get('c')();
  preloader.plan(['f']);
  await settle();
  assert.deepEqual(started, ['a', 'b', 'e', 'c'], 'a stopped preloader stays quiet until it is planned again after start');
});
