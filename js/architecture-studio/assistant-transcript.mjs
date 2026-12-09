/** Incoming replies follow the current exchange while a reader browsing older messages keeps their place. */
export function mountAssistantTranscript(viewport, latest) {
  const log = viewport.querySelector('[data-chat-log]');
  let pending;
  let unread;

  function markRead() {
    unread = undefined;
    latest.hidden = true;
  }
  function reveal(entry) {
    if (!viewport.getClientRects().length) return;
    viewport.scrollTop += entry.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
    markRead();
  }
  latest.addEventListener('click', () => {
    if (!unread) return;
    const { entry } = unread;
    entry.tabIndex = -1;
    entry.focus({ preventScroll: true });
    reveal(entry);
  });
  viewport.addEventListener('scroll', () => {
    if (!unread || !viewport.getClientRects().length || latest === viewport.ownerDocument.activeElement) return;
    const y = unread.entry.getBoundingClientRect().top;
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
    const entry = previous?.entry ?? addMessage('ThinkMate');
    const body = previous?.body ?? document.createElement('div');
    body.className = 'studio-chat-reply';
    if (!previous) entry.append(body);
    const indicator = document.createElement('p');
    indicator.className = 'studio-chat-waiting';
    indicator.setAttribute('role', 'status');
    indicator.textContent = 'Gathering your project context…';
    body.replaceChildren(indicator);
    pending = { entry, body, indicator, notes: new Set() };
    if (viewport.getClientRects().length) {
      const bottom = viewport.getBoundingClientRect().bottom;
      viewport.scrollTop += Math.max(0, indicator.getBoundingClientRect().bottom - bottom + 4);
    }
  }

  function trackUnread({ entry, body }, label) {
    const y = body.getBoundingClientRect().top;
    const bounds = viewport.getBoundingClientRect();
    if (!viewport.getClientRects().length || y < bounds.top - 2 || y > bounds.bottom - 4) {
      unread = { entry, label };
      latest.textContent = label === 'New reply' ? 'Latest reply' : label;
      latest.hidden = false;
    } else markRead();
  }

  function interrupt(notice, failed) {
    if (!pending) return;
    const { entry, body } = pending;
    pending = undefined;
    if (notice) {
      const message = document.createElement('p');
      message.textContent = notice;
      body.replaceChildren(message);
      if (failed) trackUnread({ entry, body }, 'Request failed');
    } else entry.remove();
    return { entry, body };
  }

  async function showReply(text, signal, spending) {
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
    const receipt = turn.entry.ownerDocument.createElement('span');
    spending.attach(receipt);
    turn.entry.append(receipt);
    trackUnread(turn, 'New reply');
    return reading;
  }

  return {
    addMessage, beginReply, showReply, interrupt,
    fitReply() {
      // Playback controls can wrap after the first reply on a short screen.
      if (unread || !viewport.getClientRects().length) return;
      const entry = log.lastElementChild;
      const body = entry?.querySelector('.studio-chat-reply');
      if (body && body.getBoundingClientRect().top + 24 > viewport.getBoundingClientRect().bottom) reveal(entry);
    },
    note(text) {
      if (!pending || pending.notes.has(text)) return;
      pending.notes.add(text);
      const source = document.createElement('p');
      source.className = 'studio-notice';
      source.textContent = text;
      pending.entry.append(source);
    },
    progress(text) { if (pending) pending.indicator.textContent = text; },
    unreadLabel: () => unread?.label,
    reopen() { if (unread) reveal(unread.entry); },
    moveTo(move) {
      const scroll = viewport.scrollTop;
      move();
      viewport.scrollTop = scroll;
    },
  };
}
