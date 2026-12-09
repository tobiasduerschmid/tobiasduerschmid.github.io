import { messageTime, timedMessage } from './assistant-chat-reader.mjs';
import { mountAssistantEvidence } from './assistant-evidence.mjs';
import { mountAssistantTranscript } from './assistant-transcript.mjs';

async function startAnalysis(options) {
  const { optimizeArchitecture } = await import('./assistant-session.mjs');
  return optimizeArchitecture(options);
}

// Each turn closes over its own controls and model context, even if another chat is selected mid-request.
export function createConversation({ viewport, compose }, studio) {
  const { host, chat, credentials, review, speech, openOptions, showActivity, opener } = studio;
  const find = name => viewport.querySelector('[data-chat-' + name + ']') ?? compose.querySelector('[data-chat-' + name + ']');
  const transcript = mountAssistantTranscript(viewport, find('latest'));
  const evidence = mountAssistantEvidence(find('evidence'));
  const moreChanges = find('more-changes');
  const status = find('status');
  const message = compose.elements.message;
  const continueButton = find('continue');
  const pending = document.createElement('div');
  pending.className = 'studio-actions studio-pending-errors';
  compose.prepend(pending);
  const addPrompt = document.createElement('button');
  addPrompt.type = 'button';
  addPrompt.textContent = 'Add suggested prompt to draft';
  const history = [];
  const memory = {};
  let usage;
  let lastRequest;
  let chatContextUsage;
  function measureContext() {
    usage = chatContextUsage(history, memory.notedTurns);
  }
  let request;
  let continuation;
  let retryButton;
  let proposal;
  let reading;
  let scroll = 0;
  const active = () => viewport.isConnected;

  function setContinuation(next) {
    continuation = next;
    continueButton.hidden = !next;
  }

  function endRequest(notice = '', { failed = false } = {}) {
    request?.abort();
    request = undefined;
    find('cancel').hidden = true;
    find('send').hidden = false;
    find('send').disabled = false;
    continueButton.disabled = false;
    find('review').disabled = false;
    if (active()) review.busy(false);
    find('discard').disabled = false;
    const interrupted = transcript.interrupt(notice, failed);
    status.textContent = interrupted ? '' : notice;
    showActivity();
    return interrupted;
  }

  function dropProposal() {
    proposal = undefined;
    if (active()) review.clear();
    find('proposal').hidden = true;
    find('changes').replaceChildren();
    moreChanges.querySelector('ul').replaceChildren();
    evidence.clear();
    find('dsl').textContent = '';
    find('reason').textContent = '';
  }

  // Use the same granularity, field names and units as the editor's ordered review.
  function presentProposal() {
    const { base, draft, progress } = proposal;
    const summaries = review.offer(base, draft, progress, find('review'));
    const items = summaries.map(text => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    });
    // Keep evidence in reach on a small screen, even for a substantial redesign.
    const previewSize = 3;
    find('changes').replaceChildren(...items.slice(0, previewSize));
    const rest = items.slice(previewSize);
    moreChanges.hidden = !rest.length;
    moreChanges.querySelector('summary').textContent = rest.length + (rest.length === 1 ? ' more change' : ' more changes');
    moreChanges.querySelector('ul').replaceChildren(...rest);
  }

  function showProposal(base, draft) {
    // A follow-up can return the same DSL with updated evidence. Keep its review decisions.
    if (proposal?.base === base && proposal.draft.dsl === draft.dsl) draft = { ...draft, design: proposal.draft.design };
    const progress = proposal?.draft.design === draft.design ? proposal.progress : undefined;
    if (proposal?.draft.design !== draft.design) moreChanges.open = false;
    proposal = { base, draft, progress };
    if (active()) presentProposal();
    find('reason').textContent = draft.reason;
    find('dsl').textContent = draft.dsl;
    evidence.show(draft);
    find('proposal').hidden = false;
  }

  async function runTurn({ prompt, retry, resume, preserveDraft = false }) {
    if (!active() || request || !host.enabled() || chat.hidden) return;
    if (!resume && !prompt) { message.focus(); return; }
    let account;
    try { account = credentials.get(); }
    catch (error) {
      openOptions(resume ? continueButton : retry ? retryButton : message, true);
      studio.keyStatus.textContent = error.message;
      return;
    }

    const { design, result } = host.snapshot();
    if (resume && (resume !== continuation || resume.design !== design ||
        resume.model !== account.model || resume.provider !== account.provider)) {
      setContinuation();
      status.textContent = 'The design or model changed. Send a new message to use the current settings.';
      return;
    }
    const view = host.selectedView();
    // Capture the originating chat's draft before any await can switch the shared review panel.
    let pendingProposal;
    if (!resume && proposal?.base === design) {
      const { design, dsl, reason } = proposal.draft;
      pendingProposal = { design, dsl, reason, decisions: review.progress().decisions };
    }
    const sent = retry?.sent ?? messageTime();
    const controller = new AbortController();
    request = controller;
    speech.stop();
    if (!resume) {
      setContinuation();
      if (!retry) {
        studio.titleFromPrompt(prompt);
        transcript.addMessage('You', prompt, true);
        if (!preserveDraft) {
          message.value = '';
          addPrompt.remove();
        }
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
      // Load the tokenizer only when someone actually uses the assistant.
      chatContextUsage ??= (await import('./assistant-context.mjs')).chatContextUsage;
      controller.signal.throwIfAborted();
      const spending = studio.spending.begin();
      const turn = {
        spending,
        apiKey: account.apiKey, signal: controller.signal, view,
        inputLimit: account.inputLimit, effort: account.effort,
        onUsage(value) {
          if (request !== controller) return;
          lastRequest = value;
          if (active()) showActivity();
        },
        onStatus(text) {
          if (request !== controller) return;
          transcript.progress(text);
          if (memory.notedTurns && usage?.notedTurns !== memory.notedTurns) {
            measureContext();
            showActivity();
          }
        },
      };
      const reply = resume
        ? await resume.run(turn)
        : await startAnalysis({ ...turn, provider: account.provider, model: account.model, prompt, history, memory,
          design, result, pendingProposal, chats: studio.reader });
      if (controller.signal.aborted || request !== controller || !host.enabled() || host.snapshot().design !== design) return;
      const response = await transcript.showReply(reply.text, controller.signal, spending);
      if (controller.signal.aborted || request !== controller) return;
      if (resume) history[history.length - 1] = timedMessage('assistant', history.at(-1).content + '\n\n' + reply.text);
      else history.push(timedMessage('user', prompt, sent), timedMessage('assistant', reply.text));
      measureContext();
      if (reply.proposal) showProposal(design, reply.proposal);
      const selected = credentials.selection();
      setContinuation(reply.continueAnalysis && selected.provider === account.provider && selected.model === account.model
        ? { design, provider: account.provider, model: account.model, run: reply.continueAnalysis } : undefined);
      endRequest();
      reading = { ...response, spending };
      if (active()) { speech.reply(reading); transcript.fitReply(); }
    } catch (error) {
      if (controller.signal.aborted || request !== controller) return;
      const failed = endRequest(error.message || 'The request could not finish.', { failed: true });
      if (!failed) return;
      failed.sent = sent;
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
    if (chat.ownerDocument !== document) window.focus();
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
        measureContext();
        showActivity();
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

  function suggest(prompt) {
    addPrompt.remove();
    if (!message.value.trim()) message.value = prompt;
    else if (!message.value.includes(prompt.trim())) {
      addPrompt.title = prompt;
      addPrompt.onclick = () => {
        const combined = message.value.trim() ? message.value + '\n\n' + prompt : prompt;
        if (combined.length > message.maxLength) {
          status.textContent = 'Shorten your draft to make room for the suggested prompt.';
        } else {
          message.value = combined;
          addPrompt.remove();
          status.textContent = '';
        }
        message.focus();
      };
      pending.append(addPrompt);
    }
    message.focus();
  }

  function ask(prompt, draftOnly = false) {
    if (!host.enabled()) return;
    review.back(false);
    opener.click();
    if (draftOnly) return suggest(prompt);
    if (!request && !studio.connected.hidden) {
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
        if (request || studio.connected.hidden) return;
        send.remove();
        void runTurn({ prompt, preserveDraft: true });
      });
      pending.append(send);
    }
    if (studio.connected.hidden) openOptions(message, true);
    else message.focus();
  }

  function changed() {
    addPrompt.remove();
    if (continuation) {
      setContinuation();
      status.textContent = 'The design changed. Send a new message to analyze the current version.';
    }
    if (request) endRequest('The design changed. Send your message again to use the current version.');
    if (proposal) {
      dropProposal();
      status.textContent = 'The design changed. Ask for a new proposal.';
    }
  }

  const conversation = {
    spending: studio.spending, message, transcript, history, ask, changed, applyReviewed, discardProposal,
    get usage() { return usage; },
    get lastRequest() { return lastRequest; },
    get request() { return request; },
    cancel() {
      evidence.cancel();
      if (request) endRequest('Request cancelled.');
    },
    checkModel() {
      if (continuation && credentials.selection().model !== continuation.model) {
        setContinuation();
        status.textContent = 'The model changed. Send a new message to use it.';
      }
    },
    detach() {
      scroll = viewport.scrollTop;
      if (proposal) proposal.progress = review.progress();
      review.clear();
      document.adoptNode(viewport);
      document.adoptNode(compose);
    },
    attach(playback) {
      compose.querySelector('.studio-chat-secondary').append(playback);
      chat.append(viewport, compose);
      if (proposal) presentProposal();
      review.busy(Boolean(request));
      speech.reply(reading, { autoplay: false });
      viewport.scrollTop = scroll;
      transcript.reopen();
    },
  };
  return conversation;
}
