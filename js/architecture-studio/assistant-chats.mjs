import { showContextMeter } from './assistant-usage.mjs';
import { chatReader } from './assistant-chat-reader.mjs';
import { activityChats } from './assistant-activities.mjs';

/** A chat owns its entire conversation. Only the selected chat is mounted in the dock or pop-out. */
export function mountAssistantChats(chat, { provider, create, activate }) {
  const find = name => chat.querySelector('[data-chat-' + name + ']');
  const picker = find('picker');
  const pin = find('pin');
  const context = find('context');
  const details = find('context-details');
  let activity = 'topology';
  const description = find('description');
  const unread = find('unread');
  const manager = find('manager');
  const edit = find('edit');
  const rename = find('rename');
  const topic = rename.elements.topic;
  const confirmation = find('confirmation');
  const warning = manager.querySelector('#studio-chat-warning');
  const confirm = find('confirm');
  const dismiss = find('dismiss');
  const groups = new Map();
  let group;
  let serial = 0;
  let deleting = false;

  function uniqueName(text, except) {
    const names = new Set(group.chats.filter(item => item !== except).map(item => item.name.toLowerCase()));
    let name = text;
    for (let n = 2; names.has(name.toLowerCase()); n++) {
      const suffix = ' (' + n + ')';
      name = text.slice(0, topic.maxLength - suffix.length) + suffix;
    }
    return name;
  }

  function fresh(id, name, description = '', skills = []) {
    const option = new Option('', String(++serial));
    return { id, name: name ?? uniqueName('New chat'), named: Boolean(name), description, skills, option };
  }

  function preload() {
    const { skills } = group.current;
    if (!chat.hidden && skills.length) {
      // Only public guides are warmed. The first question retries missing files.
      void import('./assistant-skills.mjs').then(module => module.preloadSkills(skills)).catch(() => {});
    }
  }

  const sessions = set => set.chats.map(item => item.session).filter(Boolean);
  const nextUnread = () => group.chats.find(item => item !== group.current && item.session?.transcript.hasUnread());

  context.addEventListener('click', () => {
    details.hidden = !details.hidden;
    context.setAttribute('aria-expanded', String(!details.hidden));
  });

  function refresh() {
    showContextMeter(context, details, group.current.session);
    for (const item of group.chats) {
      const waiting = item !== group.current && item.session?.transcript.hasUnread();
      const suffix = item.session?.request ? ' · Working' : waiting ? ' · New reply' : '';
      const label = item.name + suffix;
      if (item.option.text !== label) item.option.text = label;
    }
    description.textContent = group.current.description;
    const waiting = nextUnread();
    unread.hidden = !waiting;
    unread.textContent = waiting ? 'New reply in ' + waiting.name : '';
    pin.setAttribute('aria-pressed', String(group.pinned));
  }

  function select(next, focus = false) {
    if (manager.open) closeManager();
    group.current = next;
    preload();
    next.session ??= create(chatReader(group.chats, next, group.experiments));
    activate(next.session);
    refresh();
    picker.replaceChildren(...group.chats.map(item => item.option));
    picker.value = next.option.value;
    if (focus) next.session.message.focus();
  }

  function followActivity() {
    const next = group.chats.find(item => item.id === activity);
    if (!group.pinned && next && next !== group.current) select(next);
  }

  function useProvider(key) {
    group = groups.get(key);
    if (!group) {
      group = { chats: activityChats.map(entry => fresh(...entry)), pinned: false, experiments: new Map() };
      groups.set(key, group);
    }
    select(group.pinned ? group.current : group.chats.find(item => item.id === activity) ?? group.chats[0]);
  }

  function titleFromPrompt(prompt) {
    const item = group.current;
    if (item.named || item.started) return;
    item.started = true;
    const letters = Array.from(prompt.replace(/\s+/g, ' ').trim());
    const text = letters.length > 48 ? letters.slice(0, 47).join('').trimEnd() + '…' : letters.join('');
    item.name = uniqueName(text, item);
  }

  picker.addEventListener('change', () => select(group.chats[picker.selectedIndex]));
  find('new').addEventListener('click', () => {
    const item = fresh();
    group.chats.push(item);
    select(item, true);
  });
  pin.addEventListener('click', () => {
    group.pinned = !group.pinned;
    followActivity();
    refresh();
  });
  unread.addEventListener('click', () => select(nextUnread(), true));
  find('manage').addEventListener('click', () => {
    topic.value = group.current.name;
    rename.elements.description.value = group.current.description;
    edit.hidden = false;
    confirmation.hidden = true;
    find('delete').hidden = Boolean(group.current.id);
    manager.showModal();
    topic.select();
    topic.focus();
  });
  function closeManager() {
    manager.close();
    rename.reset();
    warning.textContent = '';
    dismiss.removeAttribute('aria-describedby');
  }
  manager.addEventListener('cancel', event => {
    event.preventDefault();
    closeManager();
  });
  dismiss.addEventListener('click', closeManager);
  rename.addEventListener('submit', event => {
    event.preventDefault();
    const item = group.current;
    item.name = uniqueName(topic.value.trim(), item);
    item.named = true;
    item.description = rename.elements.description.value.trim();
    refresh();
    closeManager();
  });

  function askToRemove(removeChat) {
    deleting = removeChat;
    edit.hidden = true;
    confirmation.hidden = false;
    const name = '“' + group.current.name + '”';
    warning.textContent =
      (deleting ? 'Delete ' + name + '?' : 'Clear the history of ' + name + '?') +
      ' This stops any request and removes the messages, draft and unapplied proposal. Other chats and applied changes stay intact.';
    confirm.textContent = deleting ? 'Delete chat' : 'Clear chat history';
    dismiss.setAttribute('aria-describedby', warning.id);
    dismiss.focus();
  }
  find('clear').addEventListener('click', () => askToRemove(false));
  find('delete').addEventListener('click', () => askToRemove(true));
  confirm.addEventListener('click', () => {
    const item = group.current;
    const index = group.chats.indexOf(item);
    closeManager();
    item.session.cancel();
    group.experiments.clear();
    group.chats.splice(index, 1);
    if (!deleting) {
      const replacement = fresh(item.id, item.named ? item.name : undefined, item.description, item.skills);
      group.chats.splice(index, 0, replacement);
    }
    const fallback = group.chats.find(entry => entry.id === activity) ?? group.chats[0];
    if (deleting) group.pinned = false;
    select(deleting ? fallback : group.chats[index], true);
  });

  const all = () => [...groups.values()].flatMap(sessions);
  useProvider(provider());
  return {
    all, refresh, titleFromPrompt, closeManager, preload,
    visible: () => sessions(group),
    visit(id) {
      activity = id;
      followActivity();
    },
    switchProvider: () => useProvider(provider()),
    reset() {
      closeManager();
      for (const item of all()) item.cancel();
      groups.clear();
      serial = 0;
      useProvider(provider());
    },
  };
}
