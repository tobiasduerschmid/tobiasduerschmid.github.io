import {element, button} from './controls.mjs';
import {describeControl, toggleControlDescription} from './control-help.mjs';

export function showCastButtons(container, people, {select, siteRoot, actors}) {
  for (const person of people) {
    const item = button('', () => select(person));
    const thumbnail = person.portrait ?? actors.get(person).thumbnail;
    if (thumbnail) {
      const image = document.createElement('img');
      image.className = 'interview-person__portrait';
      image.alt = '';
      image.width = image.height = 128;
      image.decoding = 'async';
      image.src = siteRoot.replace(/\/$/, '') + thumbnail;
      item.append(image);
    }
    item.append(element('strong', person.name), element('span', person.role));
    item.dataset.person = person.id;
    container.append(describeControl(item, 'Show ' + person.name + '’s interview and available questions.'));
  }
}

export function markSpeaker(container, speaker) {
  for (const item of container.children) item.setAttribute('aria-pressed', String(item.dataset.person === speaker));
}

export function showChoices(session, {list, count, ask}, {phrase = '', kind = ''} = {}) {
  const choices = session.choices(session.speaker, {phrase, kind});
  const openLeadIds = new Set(session.leads().map(({turn}) => turn.id));
  const previousScroll = list.scrollTop;
  const suggested = session.suggestion(session.speaker, {phrase, kind});
  list.replaceChildren(...choices.map((turn, index) => {
    const choice = button(turn.label, () => ask(turn, index));
    choice.dataset.turn = turn.id;
    if (session.heard.has(turn.id)) choice.append(element('small', 'Asked'));
    else if (openLeadIds.has(turn.id)) toggleControlDescription(choice, 'interview-open-lead', true);
    if (turn === suggested) {
      choice.dataset.suggested = '';
      toggleControlDescription(choice, 'interview-next-question', true);
    }
    return choice;
  }));
  list.scrollTop = previousScroll;
  if (choices.length) count.textContent = choices.length === 1 ? '1 choice' : choices.length + ' choices';
  else count.textContent = phrase ? 'No matching lines. Try another phrase.' : 'No choices for this move yet.';
}

export function showLeads(session, {people, panel, list}, followLead) {
  const leads = session.leads();
  const peopleWithLeads = new Set(leads.map(({person}) => person.id));
  for (const tile of people.children) {
    toggleControlDescription(tile, 'interview-open-lead', peopleWithLeads.has(tile.dataset.person));
  }
  panel.hidden = !leads.length;
  list.replaceChildren(...leads.map(entry => {
    const {person, turn} = entry;
    const sourceNames = new Set(turn.requires.flat().filter(id => session.heard.has(id)).map(id => session.entries.get(id).person.name));
    const clue = turn.lead || ('Follow up on what you heard from ' + [...sourceNames].join(' and ') + '.');
    const item = element('li','');
    const follow = button('Follow lead with ' + person.name, () => followLead(entry));
    item.append(element('span', clue), describeControl(follow, 'Show the newly available question for ' + person.name + '.'));
    return item;
  }));
}

export function showHistory(session, list, revisitExchange) {
  const items = session.history.map(id => {
    const entry = session.entries.get(id);
    const {person, turn} = entry;
    const item = element('li','');
    const recall = button('Revisit reply', () => revisitExchange(entry));
    item.append(element('strong', turn.label), element('p', person.name + ' · ' + turn.reply),
      describeControl(recall, 'Return to this exchange in the interview.'));
    return item;
  });
  list.replaceChildren(...(items.length ? items : [element('li','Your first exchange will appear here.')]));
}
