const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const yaml = require('js-yaml');

const scenario = yaml.load(readFileSync('_data/stakeholder_interviews/mars-friends.yml', 'utf8'));
const model = import('../../js/stakeholder-interview/conversation.mjs');

// One visit driven by turn ID. The model refuses a question that is not on offer.
async function interview() {
  const {Interview} = await model;
  const visit = new Interview(scenario);
  const speaker = id => visit.entries.get(id).person.id;
  return {
    ask: (...ids) => { for (const id of ids) visit.ask(speaker(id), id); },
    offered: id => visit.available(speaker(id)).some(turn => turn.id === id),
    leads: () => visit.leads().map(lead => lead.turn.id),
  };
}

test('each new acquaintance offers open questions and each opening gives the learner a local follow-up', async () => {
  const {Interview} = await model;
  for (const person of scenario.stakeholders) {
    const openers = new Interview(scenario).available(person.id);
    assert.ok(openers.length >= 2 && openers.length <= 3, person.name);
    assert.ok(openers.every(turn => turn.kind === 'Open'), person.name);
    for (const opener of openers) {
      const visit = new Interview(scenario);
      visit.ask(person.id, opener.id);
      assert.ok(visit.available(person.id).some(turn => turn.kind !== 'Open'), opener.id);
      for (const stranger of scenario.stakeholders.filter(other => other !== person)) {
        assert.ok(visit.available(stranger.id).every(turn => turn.kind === 'Open'), stranger.name);
      }
    }
  }
});

test('the pilot review opens once the friends agree on an invitation, Noor says what Ari may learn, and Val says how mornings count', async () => {
  const {ask, offered} = await interview();
  ask('ari-breakfast', 'ari-clock', 'noor-breakfast', 'noor-meant', 'ari-invite', 'noor-night', 'noor-quiet', 'noor-signal');
  ask('val-shift', 'val-travel', 'val-clock', 'noor-trial', 'noor-tolerance', 'val-boundary');
  assert.equal(offered('val-handoff'), false, 'agree how mornings are counted before reviewing the pilot');
  ask('val-count');
  assert.equal(offered('val-handoff'), true);
});

test('putting Ari’s read-receipt wish to Noor withdraws the open question, and asking what she would share leads back to Ari', async () => {
  const {ask, offered} = await interview();
  ask('ari-breakfast', 'ari-silence', 'noor-breakfast', 'noor-felt');
  assert.equal(offered('noor-signal'), true);
  ask('noor-watch');
  assert.equal(offered('noor-signal'), false);
  ask('noor-repair');
  assert.equal(offered('ari-respect'), true, 'her choice can be taken back to Ari');
});

test('asking Noor what Ari should know withdraws the question about Ari’s read-receipt wish', async () => {
  const {ask, offered} = await interview();
  ask('ari-wishlist', 'noor-breakfast', 'noor-felt');
  assert.equal(offered('noor-watch'), true);
  ask('noor-signal');
  assert.equal(offered('noor-watch'), false);
  assert.equal(offered('ari-respect'), true);
});

test('telling Noor which morning Ari pictured reveals her breakfast without asking what she meant', async () => {
  const {ask, offered, leads} = await interview();
  ask('ari-breakfast', 'ari-clock', 'noor-breakfast');
  assert.ok(leads().includes('noor-two-breakfasts'));
  ask('noor-two-breakfasts');
  assert.equal(offered('noor-meant'), false, 'she has already said which breakfast she meant');
  assert.ok(leads().includes('ari-invite'));
});

test('telling Ari what Noor meant reveals the Saturday breakfast without asking which morning Ari pictured', async () => {
  const {ask, offered, leads} = await interview();
  ask('noor-breakfast', 'noor-meant', 'ari-breakfast');
  assert.ok(leads().includes('ari-invite'));
  ask('ari-invite');
  assert.equal(offered('ari-clock'), false, 'Ari has already named the morning');
  assert.ok(leads().includes('noor-two-breakfasts'));
});

test('a requirement written down too early is withdrawn once Ari says what would have helped', async () => {
  const {ask, offered} = await interview();
  ask('ari-wishlist');
  assert.equal(offered('ari-read-receipt'), true);
  ask('ari-reassurance');
  assert.equal(offered('ari-read-receipt'), false);
});

test('after proposing one clock for both planets the learner can still agree an invitation with Noor', async () => {
  const {ask, offered} = await interview();
  ask('noor-breakfast', 'noor-meant', 'noor-convert', 'ari-breakfast', 'ari-clock');
  assert.equal(offered('noor-two-breakfasts'), true);
  ask('noor-two-breakfasts');
  assert.equal(offered('noor-convert'), false);
});

for (const [friend, clue] of [['Ari', ['ari-breakfast', 'ari-checked']], ['Noor', ['noor-breakfast', 'noor-night']]]) {
  test('the message that went out twice can be traced with Val from what ' + friend + ' noticed', async () => {
    const {ask, leads} = await interview();
    ask('val-shift');
    assert.ok(!leads().includes('val-two'));
    ask(...clue);
    assert.ok(leads().includes('val-two'));
  });
}

test('the debrief asks about every lesson without naming a person or handing over an answer', () => {
  const people = [...scenario.stakeholders.map(person => person.name), 'Tess', 'Elon'];
  const giveaways = /read receipt|seen|resen[dt]|sent twice|time zone|sol\b|lookup|log\b|lock screen|tablet/i;
  assert.ok(scenario.debrief.length);
  for (const item of scenario.debrief) {
    const words = item.question + ' ' + item.probe;
    for (const name of people) assert.equal(words.includes(name), false, item.id + ' names ' + name);
    assert.doesNotMatch(words, giveaways, item.id);
    assert.match(item.question, /\?$/, item.id);
  }
});
