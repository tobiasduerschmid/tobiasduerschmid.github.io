/** Incoming replies follow the current exchange while a reader browsing older messages keeps their place. */
export function mountAssistantTranscript(chat) {
  const log = chat.querySelector('[data-chat-log]');
  const viewport = chat.querySelector('[data-chat-transcript]');
  const latest = chat.querySelector('[data-chat-latest]');
  let pending;
  let unreadEntry;

  function markRead() {
    unreadEntry = undefined;
    latest.hidden = true;
  }
  function reveal(entry) {
    if (!chat.getClientRects().length) return;
    viewport.scrollTop += entry.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
    markRead();
  }
  latest.addEventListener('click', () => {
    if (!unreadEntry) return;
    const entry = unreadEntry;
    entry.tabIndex = -1;
    entry.focus({ preventScroll: true });
    reveal(entry);
  });
  viewport.addEventListener('scroll', () => {
    if (!unreadEntry || !chat.getClientRects().length || latest === chat.ownerDocument.activeElement) return;
    const y = unreadEntry.getBoundingClientRect().top;
    const bounds = viewport.getBoundingClientRect();
    if (y >= bounds.top - 2 && y < bounds.bottom - 16) markRead();
  });

  function addMessage(label, content, fromUser = false) {
    const entry = document.createElement('div');
    entry.className = fromUser ? 'studio-chat-message studio-chat-message-user' : 'studio-chat-message';
    const author = document.createElement('strong');
    author.textContent = label;
    entry.append(author);
    if (content !== undefined) {
      const body = document.createElement('p');
      body.textContent = content;
      entry.append(body);
    }
    log.append(entry);
    if (fromUser || label === 'Studio') reveal(entry);
    return entry;
  }

  function beginReply(previous) {
    const entry = previous?.entry ?? addMessage('Assistant');
    const body = previous?.body ?? document.createElement('div');
    body.className = 'studio-chat-reply';
    if (!previous) entry.append(body);
    const indicator = document.createElement('p');
    indicator.className = 'studio-chat-waiting';
    indicator.setAttribute('role', 'status');
    indicator.textContent = 'Waiting for the assistant…';
    body.replaceChildren(indicator);
    pending = { entry, body, indicator };
    if (!chat.hidden) {
      const bottom = viewport.getBoundingClientRect().bottom;
      viewport.scrollTop += Math.max(0, indicator.getBoundingClientRect().bottom - bottom + 4);
    }
  }

  function interrupt(notice) {
    if (!pending) return;
    const { entry, body } = pending;
    pending = undefined;
    if (notice) {
      const message = document.createElement('p');
      message.textContent = notice;
      body.replaceChildren(message);
    } else entry.remove();
    return { entry, body };
  }

  async function showReply(text, signal) {
    const turn = pending;
    signal.throwIfAborted();
    let reading;
    try {
      const { renderAssistantReply } = await import('./assistant-reply.mjs');
      signal.throwIfAborted();
      turn.body.replaceChildren();
      reading = await renderAssistantReply(turn.body, text, signal);
    } catch (error) {
      if (signal.aborted) throw error;
      const paragraph = document.createElement('p');
      paragraph.textContent = text;
      turn.body.replaceChildren(paragraph);
      reading = { source: text };
    }
    signal.throwIfAborted();
    pending = undefined;
    const y = turn.body.getBoundingClientRect().top;
    const bounds = viewport.getBoundingClientRect();
    if (chat.hidden || y < bounds.top - 2 || y > bounds.bottom - 4) {
      unreadEntry = turn.entry;
      latest.hidden = false;
    } else markRead();
    return reading;
  }

  return {
    addMessage, beginReply, showReply, interrupt,
    progress(text) { if (pending) pending.indicator.textContent = text; },
    hasUnread: () => Boolean(unreadEntry),
    reopen() { if (unreadEntry) reveal(unreadEntry); },
    moveTo(move) {
      const scroll = viewport.scrollTop;
      move();
      viewport.scrollTop = scroll;
    },
    clear() { pending = undefined; log.replaceChildren(); markRead(); },
  };
}
