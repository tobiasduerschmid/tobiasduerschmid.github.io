import { mountSpending } from './assistant-spending.mjs';
import { mountAssistantConnection } from './assistant-connection.mjs';
import { mountAssistantWindowSize } from './assistant-window-size.mjs';
import { mountAssistantChats } from './assistant-chats.mjs';
import { createConversation } from './assistant-conversation.mjs';
import { mountAssistantSpeech } from './assistant-speech.mjs';
import { mountProposalReview } from './editor-proposal-review.mjs';

/** Project-scoped chat. Each request reads the current version and each accepted edit uses the editor's undo history. */
export function mountStudioAssistant(root, host) {
  const enabled = root.querySelector('[data-assistant-enabled]');
  const opener = root.querySelector('[data-assistant-open]');
  const chat = root.querySelector('[data-assistant-chat]');
  const options = root.querySelector('[data-assistant-options]');
  const dock = chat.parentElement;
  const optionsParent = options.parentElement;
  const afterOptions = options.nextSibling;
  const optionsButtons = root.querySelectorAll('[data-assistant-options-open]');
  const find = name => chat.querySelector('[data-chat-' + name + ']') ?? options.querySelector('[data-chat-' + name + ']');
  mountAssistantWindowSize(root);
  const spending = mountSpending(find, host.projectTitle, showActivity);
  const speech = mountAssistantSpeech(root, async (text, signal, receipt) => {
    const account = credentials.get();
    const { summarizeForSpeech } = await import('./assistant-session.mjs');
    return summarizeForSpeech({ ...account, text, signal, spending: receipt });
  });
  let optionsInvoker;
  let unlockingForChat = false;
  let detached = false;
  let current;
  let wasEnabled = false;
  const review = mountProposalReview(root, host, {
    onApply: (...args) => current.applyReviewed(...args),
    onDiscard: () => current.discardProposal(),
  });
  const credentials = mountAssistantConnection(options, {
    onProviderChange: () => chats.switchProvider(),
    onLock() {
      find('connected').hidden = true;
      speech.stop();
      for (const item of chats.all()) item.cancel();
    },
    ready() {
      const label = credentials.selection().provider === 'free' ? 'Connected to free models' : 'API key ready';
      find('connected').setAttribute('aria-label', label);
      find('connected').title = label;
      find('connected').hidden = false;
      if (unlockingForChat) closeOptions();
      else find('options-done').focus();
    },
  });

  const playback = find('playback');
  playback.remove();
  const viewport = find('transcript');
  const compose = find('compose');
  viewport.remove();
  compose.remove();
  const chats = mountAssistantChats(chat, {
    provider: () => credentials.selection().provider,
    create: reader => createConversation({
      viewport: viewport.cloneNode(true), compose: compose.cloneNode(true),
    }, {
      host, chat, credentials, review, spending: spending.newChat(), speech, openOptions, showActivity, opener, reader,
      connected: find('connected'), keyStatus: find('key-status'),
      titleFromPrompt: prompt => chats.titleFromPrompt(prompt),
    }),
    activate(item) {
      if (current === item) return;
      current?.detach();
      current = item;
      current.attach(playback);
    },
  });

  enabled.addEventListener('change', () => host.setEnabled(enabled.checked));

  function showActivity() {
    chats.refresh();
    spending.render();
    const items = chats.visible();
    const unread = items.find(item => item.transcript.unreadLabel());
    const activity = chat.hidden && (items.some(item => item.request) ? 'waiting' : unread ? 'unread' : '');
    if (activity) opener.dataset.chatActivity = activity;
    else delete opener.dataset.chatActivity;
    const notice = activity === 'waiting' ? 'Analysis in progress' : unread?.transcript.unreadLabel();
    opener.title = notice || 'Open ThinkMate chat';
    if (notice) opener.setAttribute('aria-description', notice);
    else opener.removeAttribute('aria-description');
  }

  function showControls() {
    showActivity();
    enabled.checked = host.enabled();
    opener.hidden = !enabled.checked || (!chat.hidden && !detached);
    opener.setAttribute('aria-expanded', String(!chat.hidden && !detached));
    for (const button of optionsButtons) button.hidden = !enabled.checked;
  }

  function openOptions(trigger, unlock = false) {
    if (!host.enabled() || options.open) return;
    optionsInvoker = trigger;
    unlockingForChat = unlock;
    spending.open();
    options.showModal();
    speech.refresh();
    void credentials.checkSaved({ focusPassphrase: unlock });
  }

  function closeOptions() {
    if (!options.open) return;
    credentials.dismiss();
    options.close();
    unlockingForChat = false;
    for (const item of chats.visible()) item.checkModel();
    if (optionsInvoker?.getClientRects().length) optionsInvoker.focus({ preventScroll: true });
    optionsInvoker = undefined;
  }
  for (const button of optionsButtons) button.addEventListener('click', () => openOptions(button));
  find('options-done').addEventListener('click', closeOptions);
  options.addEventListener('cancel', event => {
    event.preventDefault();
    closeOptions();
  });

  opener.addEventListener('click', () => {
    if (host.focusChat?.()) return;
    if (!host.enabled() || !chat.hidden) return;
    chat.hidden = false;
    chats.preload();
    showControls();
    speech.refresh();
    current.transcript.reopen();
    current.message.focus({ preventScroll: true });
    void credentials.promptForSavedKey(() => {
      if (chat.getClientRects().length && !options.open && host.enabled()) openOptions(current.message, true);
    });
  });

  function minimizeChat() {
    const returnFocus = chat.contains(root.ownerDocument.activeElement);
    chat.hidden = true;
    showControls();
    if (returnFocus && !opener.hidden) opener.focus({ preventScroll: true });
  }
  function reset() {
    closeOptions();
    if (!detached) minimizeChat();
    credentials.lock();
    chats.reset();
    showActivity();
  }
  find('popout').addEventListener('click', () => host.popOutChat());
  find('minimize').addEventListener('click', minimizeChat);
  chat.addEventListener('keydown', event => {
    if (detached || event.target.closest('dialog[open]') || event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
    event.preventDefault();
    minimizeChat();
  });
  window.addEventListener('pagehide', reset);
  return {
    replaceSpendingProject: spending.replace, reset, ask: (...args) => current.ask(...args),
    visit(activity) {
      chats.visit(activity);
      showActivity();
    },
    attachToWindow(slot) {
      closeOptions();
      detached = true;
      current.transcript.moveTo(() => slot.append(chat, options));
      showControls();
      current.message.focus({ preventScroll: true });
      return () => {
        closeOptions();
        chats.closeManager();
        detached = false;
        current.transcript.moveTo(() => {
          dock.append(chat);
          optionsParent.insertBefore(options, afterOptions);
        });
        chat.hidden = !host.enabled();
        showControls();
      };
    },
    changed() {
      for (const item of chats.all()) item.changed();
    },
    update() {
      const active = host.enabled();
      if (!active && wasEnabled) {
        if (detached) host.closeChat();
        reset();
      } else showControls();
      wasEnabled = active;
    },
  };
}
