/**
 * The notebook as a dialog (notebook.mjs gives its pages): a list of pages as buttons, one page on screen at a time,
 * and "Print the notebook", which prints every page on white paper as the study sheet, without the dialog's chrome
 * (voidbound-notebook.css). Escape closes it, and focus goes back to what opened it.
 *
 * mountNotebook({ getPages() → pages, stillUrl?(pictureId) → url, signal })
 *   → { open(pageId?), close(), update(), element }
 * `stillUrl` gives the address of a concept picture's settled still; without it, a concept shows its picture's
 * description alone (plan decision D6).
 */
import { element, button } from './console.mjs';
import { tableElement } from './quality-table-view.mjs';
import { qualitySheetTable } from './quality-sheet-view.mjs';

const EMPTY = {
  clues: 'Nothing yet. What the crew tells you, and what your runs show, is written here.',
  alarm: 'Nothing yet. The alarm you set is written here.',
  designs: 'Nothing yet. Your design’s row of the quality table and the quality sheet are written here.',
  record: 'Nothing yet. Your decision record is written here.',
  concepts: 'Nothing yet. Each background you open with Kite is written here.',
};

let notebookCount = 0;

function definitions(items) {
  const list = element('dl', '', 'notebook-lines');
  for (const { label, text } of items) list.append(element('dt', label), element('dd', text));
  return list;
}

const renderers = {
  clues(items) {
    const list = element('ol', '', 'notebook-clues');
    for (const { speaker, text } of items) {
      const item = element('li');
      const quote = element('blockquote');
      quote.append(element('p', '“' + text + '”'), element('cite', speaker));
      item.append(quote);
      list.append(item);
    }
    return [list];
  },
  alarm: items => [definitions(items)],
  designs: items => items.flatMap(item => {
    if (item.kind === 'table') return [tableElement(item.table)];
    return item.rows.length ? [qualitySheetTable(item.rows)] : [];
  }),
  record: items => [definitions(items)],
  concepts(items, { stillUrl, id }) {
    return items.map(item => {
      const article = element('article', '', 'notebook-concept');
      article.append(element('h4', item.name), element('p', item.text));
      if (item.picture) {
        const description = element('p', item.picture.description, 'notebook-picture-description');
        description.id = id + '-picture-' + item.id;
        const url = stillUrl?.(item.picture.id);
        if (url) {
          const still = element('iframe', '', 'notebook-still');
          still.src = url;
          still.title = 'Picture: ' + item.name;
          still.loading = 'lazy';
          still.setAttribute('aria-describedby', description.id);
          article.append(still);
        }
        article.append(description);
      }
      return article;
    });
  },
};

export function mountNotebook({ getPages, stillUrl, signal }) {
  const id = 'notebook-' + ++notebookCount;
  const dialog = element('dialog', '', 'notebook');
  dialog.setAttribute('aria-labelledby', id + '-title');
  const top = element('div', '', 'notebook-top');
  const title = element('h2', 'Notebook', 'notebook-title');
  title.id = id + '-title';
  title.tabIndex = -1;
  const print = button('Print the notebook', () => window.print(), 'notebook-print');
  const close = button('Close', () => dialog.close(), 'notebook-close');
  top.append(title, print, close);
  const nav = element('nav', '', 'notebook-nav');
  nav.setAttribute('aria-label', 'Notebook pages');
  const navList = element('ul');
  nav.append(navList);
  const pagesArea = element('div', '', 'notebook-pages');
  const body = element('div', '', 'notebook-body');
  body.append(nav, pagesArea);
  dialog.append(top, body);

  let current = 'clues';
  let opener = null;
  dialog.addEventListener('close', () => {
    if (opener?.isConnected) opener.focus();
    opener = null;
  }, { signal });

  function render() {
    const pages = getPages();
    if (!pages.some(page => page.id === current)) current = pages[0].id;
    navList.replaceChildren(...pages.map(page => {
      const item = element('li');
      const control = button(page.title, () => show(page.id), 'notebook-page-button');
      if (page.id === current) control.setAttribute('aria-current', 'page');
      item.append(control);
      return item;
    }));
    pagesArea.replaceChildren(...pages.map(page => {
      const section = element('section', '', 'notebook-page');
      section.dataset.page = page.id;
      section.setAttribute('aria-labelledby', id + '-' + page.id);
      if (page.id !== current) section.classList.add('notebook-page--away');
      const heading = element('h3', page.title);
      heading.id = id + '-' + page.id;
      heading.tabIndex = -1;
      section.append(heading);
      if (page.items.length) section.append(...renderers[page.id](page.items, { stillUrl, id }));
      else section.append(element('p', EMPTY[page.id], 'notebook-empty'));
      return section;
    }));
  }

  function show(pageId) {
    current = pageId;
    render();
    pagesArea.querySelector(`[data-page="${pageId}"] h3`).focus();
  }

  return {
    element: dialog,
    open(pageId = current) {
      opener = document.activeElement;
      current = pageId;
      // In the element shown full screen, so it is seen; the whole page full screen is the body's.
      const full = document.fullscreenElement;
      const host = full && full !== document.documentElement ? full : document.body;
      if (dialog.parentElement !== host) host.append(dialog);
      render();
      if (!dialog.open) dialog.showModal();
      title.focus();
    },
    close: () => dialog.close(),
    update() { if (dialog.open) render(); },
  };
}
