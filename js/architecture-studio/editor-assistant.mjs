import { mountAssistantConnection } from './assistant-connection.mjs';
import { mountAssistantWindowSize } from './assistant-window-size.mjs';
import { mountAssistantTranscript } from './assistant-transcript.mjs';
import { mountAssistantSpeech } from './assistant-speech.mjs';
import { designDifferences, differenceText } from './design-differences.mjs';
import { mountProposalReview } from './editor-proposal-review.mjs';

async function startAnalysis(options) {
  const { optimizeArchitecture } = await import('./assistant-session.mjs');
  return optimizeArchitecture(options);
}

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
  const transcript = mountAssistantTranscript(chat);
  mountAssistantWindowSize(root);
  const status = find('status');
  const compose = find('compose');
  const message = compose.elements.message;
  const continueButton = find('continue');
  const pending = document.createElement('div');
  pending.className = 'studio-actions studio-pending-errors';
  compose.prepend(pending);
  const speech = mountAssistantSpeech(root, async (text, signal) => {
    const account = credentials.get();
    const { summarizeForSpeech } = await import('./assistant-session.mjs');
    return summarizeForSpeech({ ...account, text, signal });
  });
  const history = [];
  let memory = {};
  let request;
  let continuation;
  let retryButton;
  let proposal;
  let optionsInvoker;
  let unlockingForChat = false;
  let detached = false;
  const review = mountProposalReview(root, host, { onApply: applyReviewed, onDiscard: discardProposal });

  function setContinuation(next) {
    continuation = next;
    continueButton.hidden = !next;
  }

  function endRequest(notice = '') {
    request?.abort();
    request = undefined;
    find('cancel').hidden = true;
    find('send').hidden = false;
    find('send').disabled = false;
    continueButton.disabled = false;
    find('review').disabled = false;
    review.busy(false);
    find('discard').disabled = false;
    const interrupted = transcript.interrupt(notice);
    status.textContent = interrupted ? '' : notice;
    showActivity();
    return interrupted;
  }

  function dropProposal() {
    proposal = undefined;
    review.clear();
    find('proposal').hidden = true;
    find('changes').replaceChildren();
    find('evidence').replaceChildren();
    find('dsl').textContent = '';
    find('reason').textContent = '';
  }

  function clearConversation({ keepDraft = false } = {}) {
    endRequest();
    setContinuation();
    dropProposal();
    history.length = 0;
    memory = {};
    retryButton = undefined;
    pending.replaceChildren();
    transcript.clear();
    showActivity();
    if (!keepDraft) message.value = '';
    speech.stop();
    speech.reply(null);
  }

  const credentials = mountAssistantConnection(options, {
    onProviderChange: () => clearConversation({ keepDraft: true }),
    onLock() {
      find('connected').hidden = true;
      speech.stop();
      if (request) endRequest('Request cancelled.');
    },
    ready() {
      find('connected').hidden = false;
      if (unlockingForChat) closeOptions();
      else find('options-done').focus();
    },
  });

  function showProposal(base, draft) {
    // A follow-up can return the same DSL with updated evidence. Keep its review decisions.
    if (proposal?.base === base && proposal.draft.dsl === draft.dsl) draft = { ...draft, design: proposal.draft.design };
    proposal = { base, draft };
    review.offer(base, draft);
    find('reason').textContent = draft.reason;
    find('dsl').textContent = draft.dsl;
    const changes = designDifferences(base, draft.design).map(change => {
      const item = document.createElement('li');
      item.textContent = differenceText(change);
      return item;
    });
    find('changes').replaceChildren(...changes);
    const evidence = [];
    for (const [label, run] of [['Baseline', draft.baseline], ['Candidate', draft.candidate]]) {
      const readings = run.available ? run.outcomes.map(({ id, headline }) => id + ' — ' + headline) : [];
      for (const check of run.checks ?? []) readings.push(check.id + ' · ' + check.target + ' · ' + check.status);
      for (const reading of readings.length ? readings : [run.available ? 'No workload outcomes.' : 'No completed run.']) {
        const item = document.createElement('li');
        item.textContent = label + ' · ' + reading;
        evidence.push(item);
      }
    }
    find('evidence').replaceChildren(...evidence);
    find('proposal').hidden = false;
  }

  async function runTurn({ prompt, retry, resume, preserveDraft = false }) {
    if (request || !host.enabled() || chat.hidden) return;
    if (!resume && !prompt) { message.focus(); return; }
    let account;
    try { account = credentials.get(); }
    catch (error) {
      openOptions(resume ? continueButton : retry ? retryButton : message, true);
      find('key-status').textContent = error.message;
      return;
    }

    const { design, result } = host.snapshot();
    if (resume && (resume !== continuation || resume.design !== design ||
        resume.model !== account.model || resume.provider !== account.provider)) {
      setContinuation();
      status.textContent = 'The design or model changed. Send a new message to use the current settings.';
      return;
    }
    const controller = new AbortController();
    request = controller;
    speech.stop();
    if (!resume) {
      setContinuation();
      if (!retry) {
        transcript.addMessage('You', prompt, true);
        if (!preserveDraft) message.value = '';
      }
    }
    message.focus({ preventScroll: true });
    retryButton?.remove();
    retryButton = undefined;
    find('send').disabled = true;
    find('send').hidden = true;
    continueButton.disabled = true;
    find('review').disabled = true;
    review.busy(true);
    find('discard').disabled = true;
    find('cancel').hidden = false;
    status.textContent = '';
    transcript.beginReply(retry || resume?.retry);
    showActivity();
    try {
      const active = {
        apiKey: account.apiKey, signal: controller.signal,
        onStatus(text) { if (request === controller) transcript.progress(text); },
      };
      const reply = resume
        ? await resume.run(active)
        : await startAnalysis({ ...active, provider: account.provider, model: account.model, prompt, history, memory, design, result });
      if (request !== controller || !host.enabled() || host.snapshot().design !== design) return;
      const reading = await transcript.showReply(reply.text, controller.signal);
      if (request !== controller) return;
      if (resume) history.at(-1).content += '\n\n' + reply.text;
      else history.push({ role: 'user', content: prompt }, { role: 'assistant', content: reply.text });
      if (reply.proposal) showProposal(design, reply.proposal);
      const selected = credentials.selection();
      setContinuation(reply.continueAnalysis && selected.provider === account.provider && selected.model === account.model
        ? { design, provider: account.provider, model: account.model, run: reply.continueAnalysis } : undefined);
      endRequest();
      speech.reply(reading);
    } catch (error) {
      if (request !== controller) return;
      const failed = endRequest(error.message || 'The request could not finish.');
      if (!failed) return;
      if (resume) { resume.retry = failed; return; }
      retryButton = document.createElement('button');
      retryButton.type = 'button';
      retryButton.textContent = 'Retry message';
      retryButton.addEventListener('click', () => runTurn({ prompt, retry: failed }));
      failed.body.append(retryButton);
    }
  }
  message.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey ||
        event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!event.repeat && !request && message.value.trim()) compose.requestSubmit();
  });
  compose.addEventListener('submit', event => {
    event.preventDefault();
    void runTurn({ prompt: message.value.trim() });
  });
  continueButton.addEventListener('click', () => { if (continuation) void runTurn({ resume: continuation }); });
  find('cancel').addEventListener('click', () => {
    endRequest('Request cancelled.');
    message.focus();
  });
  find('review').addEventListener('click', event => {
    if (detached) root.ownerDocument.defaultView.focus();
    review.open(event.currentTarget);
  });
  function applyReviewed(design, accepted, total) {
    const current = proposal;
    if (!current || !host.enabled()) return false;
    if (host.hasDraft()) {
      status.textContent = 'Apply or discard your unapplied source text or requirement edits before applying this proposal.';
      return false;
    }
    if (host.snapshot().design !== current.base) {
      dropProposal();
      status.textContent = 'The design changed. Ask for a new proposal.';
      return false;
    }
    if (host.apply(design)) {
      const notice = 'Changes applied to this version. Accepted ' + accepted + ' of ' + total + '. Use Undo to restore the previous design.';
      transcript.addMessage('Studio', notice);
      if (history.at(-1)?.role === 'assistant') {
        history.at(-1).content += '\n[Studio: the user applied ' + accepted + ' of ' + total + ' proposed changes. Refer to the current DSL for the applied design.]';
      }
      dropProposal();
      status.textContent = '';
      (chat.hidden ? opener : message).focus({ preventScroll: true });
      return true;
    }
    status.textContent = 'The studio rejected the proposed design.';
    return false;
  }
  function discardProposal() {
    dropProposal();
    setContinuation();
    status.textContent = 'Proposal discarded.';
    (chat.hidden ? opener : message).focus({ preventScroll: true });
  }
  find('discard').addEventListener('click', discardProposal);
  enabled.addEventListener('change', () => host.setEnabled(enabled.checked));

  function showActivity() {
    const activity = chat.hidden && (request ? 'waiting' : transcript.hasUnread() ? 'unread' : '');
    if (activity) opener.dataset.chatActivity = activity;
    else delete opener.dataset.chatActivity;
    opener.title = activity === 'waiting' ? 'Analysis in progress' : activity === 'unread' ? 'New assistant reply' : 'Open assistant chat';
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
    options.showModal();
    speech.refresh();
    void credentials.checkSaved({ focusPassphrase: unlock });
  }

  function closeOptions() {
    if (!options.open) return;
    credentials.dismiss();
    options.close();
    unlockingForChat = false;
    const selected = credentials.selection();
    if (continuation && (selected.provider !== continuation.provider || selected.model !== continuation.model)) {
      setContinuation();
      status.textContent = 'The model changed. Send a new message to use it.';
    }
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
    showControls();
    speech.refresh();
    transcript.reopen();
    message.focus({ preventScroll: true });
    void credentials.promptForSavedKey(() => {
      if (chat.getClientRects().length && !options.open && host.enabled()) openOptions(message, true);
    });
  });

  function ask(prompt, draftOnly = false) {
    if (!host.enabled()) return;
    review.back(false);
    opener.click();
    if (draftOnly) {
      if (!message.value.trim()) message.value = prompt;
      message.focus();
      return;
    }
    if (!request && !find('connected').hidden) {
      void runTurn({ prompt, preserveDraft: true });
      return;
    }
    // Preserve an in-flight turn and anything already typed. Let the user send after unlocking or finishing.
    if (!message.value) message.value = prompt;
    else if (message.value !== prompt) {
      const send = document.createElement('button');
      send.type = 'button';
      send.textContent = 'Send reported error';
      send.addEventListener('click', () => {
        if (request || find('connected').hidden) return;
        send.remove();
        void runTurn({ prompt, preserveDraft: true });
      });
      pending.append(send);
    }
    if (find('connected').hidden) openOptions(message, true);
    else message.focus();
  }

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
    clearConversation();
  }
  find('popout').addEventListener('click', () => host.popOutChat());
  find('minimize').addEventListener('click', minimizeChat);
  chat.addEventListener('keydown', event => {
    if (detached || event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
    event.preventDefault();
    minimizeChat();
  });
  window.addEventListener('pagehide', reset);
  return {
    reset, ask,
    attachToWindow(slot) {
      closeOptions();
      detached = true;
      transcript.moveTo(() => slot.append(chat, options));
      showControls();
      message.focus({ preventScroll: true });
      return () => {
        closeOptions();
        detached = false;
        transcript.moveTo(() => {
          dock.append(chat);
          optionsParent.insertBefore(options, afterOptions);
        });
        chat.hidden = !host.enabled();
        showControls();
      };
    },
    changed() {
      if (continuation) {
        setContinuation();
        status.textContent = 'The design changed. Send a new message to analyze the current version.';
      }
      if (request) endRequest('The design changed. Send your message again to use the current version.');
      if (proposal) {
        dropProposal();
        status.textContent = 'The design changed. Ask for a new proposal.';
      }
    },
    update() {
      if (host.enabled()) showControls();
      else {
        if (detached) host.closeChat();
        reset();
      }
    },
  };
}
