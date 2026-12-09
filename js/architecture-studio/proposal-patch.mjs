import { showStudioError } from './assistant-diagnostics.mjs';
import { printDesignDsl } from './studio-dsl.mjs';

/** The source on each side comes from the same design objects displayed by the reviewer. */
export function mountProposalPatch(panel) {
  const output = panel.querySelector('[data-review-patch-lines]');
  const notice = panel.querySelector('[data-review-patch-notice]');
  const more = panel.querySelector('[data-review-more]');
  let worker;
  let lines = [];
  let position = 0;
  function stop() {
    worker?.terminate();
    worker = undefined;
  }
  function showMore() {
    const fragment = document.createDocumentFragment();
    const end = Math.min(position + 300, lines.length);
    while (position < end) {
      const line = lines[position++];
      const span = document.createElement('span');
      if (line.startsWith('@@') || position <= 2) span.className = 'studio-patch-context';
      else if (line.startsWith('+')) span.className = 'studio-patch-added';
      else if (line.startsWith('-')) span.className = 'studio-patch-removed';
      span.textContent = line;
      fragment.append(span, '\n');
    }
    output.append(fragment);
    more.hidden = position >= lines.length;
  }
  more.addEventListener('click', showMore);
  function clear() {
    stop();
    more.hidden = true;
    lines = [];
    position = 0;
    output.replaceChildren();
    notice.textContent = '';
  }
  return {
    stop,
    clear,
    show(before, after) {
      clear();
      notice.textContent = 'Preparing DSL patch…';
      try {
        const earlier = printDesignDsl(before), later = printDesignDsl(after);
        if (earlier === later) { notice.textContent = 'The DSL is unchanged.'; return; }
        const current = new Worker(new URL('./proposal-patch-worker.js', import.meta.url));
        worker = current;
        current.onmessage = event => {
          if (worker !== current) return;
          stop();
          lines = event.data.replace(/\n$/, '').split('\n');
          notice.textContent = '';
          showMore();
        };
        current.onerror = () => {
          if (worker !== current) return;
          stop();
          showStudioError(notice, 'The DSL patch could not be generated. Reopen this view to retry.');
        };
        current.postMessage({ before: earlier, after: later });
      } catch {
        stop();
        showStudioError(notice, 'The studio cannot print this combination yet. Review the related changes to resolve it.');
      }
    },
  };
}
