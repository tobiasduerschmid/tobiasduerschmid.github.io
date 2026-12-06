// The Code view: one model element as a code skeleton, in place of the diagram, with the files of the code beside it.
// It renders what the code model and the printers give (text, line map, links), colored by the language's syntax
// tokens, and knows no element kind: which lines are in focus comes from `codeFocus`, where a link leads from the line
// map, and where Show in diagram goes from `diagramLocationOf`. The design's code shows at once; the framework classes
// a focus names show when the framework source has loaded.
import { showStudioError } from './assistant-diagnostics.mjs';
import { buildCodeModel, codeFocus } from './code-model.mjs';
import { frameworkClassNames, loadFramework } from './code-framework.mjs';
import { codeLanguages, codeLiteral, codeNames, printUnit, syntaxTokens } from './code-printers/index.mjs';
import { codeTargetKey, codeTargetLabel, diagramLocationOf } from './code-targets.mjs';
import { codeFiles } from './code-files.mjs';
import { mountCodeFiles } from './editor-code-files.mjs';
import { validateArchitecture } from './analysis.mjs';
import { openRunPage } from './run-handover.mjs';

/** @typedef {import('./code-targets.mjs').CodeTarget} CodeTarget */

/** A block longer than this many lines has a Skip code link before it. */
const skipCodeAfterLines = 30;
const goneMessage = 'This element is no longer in the design.';
const loadingMessage = 'Loading the framework source.';
const unloadedMessage = 'The framework source could not be loaded.';
const popupBlockedMessage = 'Allow pop-ups for this site to open the Python tutorial in a new tab.';

// The language chosen in any Code view, kept for this page session only.
let pageLanguage = codeLanguages[0].id;
let nextBlockId = 0;

/**
 * What a Code view opened for `target` shows. Null when the target is not in the design.
 * @returns {{ target: CodeTarget, focus: NonNullable<ReturnType<typeof codeFocus>> }|null}
 */
function shownCode(codeModel, target) {
  const focus = codeFocus(codeModel, target);
  return focus ? { target, focus } : null;
}

/**
 * @typedef {import('./code-printers/line-writer.mjs').Printed
 *   & { tokens: import('./code-printers/syntax.mjs').SyntaxToken[][] }} Highlighted Printed text with the syntax
 *   tokens of each line.
 */

/**
 * Printed text with its syntax tokens, read from the whole text so that a string or comment over several lines is
 * known on each of them.
 * @param {string} language
 * @param {import('./code-printers/line-writer.mjs').Printed} printed
 * @returns {Highlighted}
 */
const highlighted = (language, printed) => ({ ...printed, tokens: syntaxTokens(language, printed.text) });

/**
 * A filtered focus (a host's reading of the system's wiring) keeps only the unit's own lines and the lines in focus.
 * @param {Highlighted} printed
 * @returns {Highlighted}
 */
function filteredLines(printed, focus, inFocus) {
  if (!focus.filter) return printed;
  const texts = printed.text.split('\n');
  const kept = printed.lines.map((line, index) => index).filter(index => inFocus(printed.lines[index])
    || printed.lines[index].member === focus.unit.id);
  return { text: kept.map(index => texts[index]).join('\n'), lines: kept.map(index => printed.lines[index]),
    tokens: kept.map(index => printed.tokens[index]) };
}

function element(document, tag, className, text) {
  const created = document.createElement(tag);
  if (className) created.className = className;
  if (text !== undefined) created.textContent = text;
  return created;
}

/**
 * The characters `from` to `to` of a line, each syntax token in them a span of its kind, the rest plain text.
 * @param {import('./code-printers/syntax.mjs').SyntaxToken[]} tokens The line's tokens, in order.
 */
function syntaxPieces(document, text, tokens, from, to) {
  const pieces = [];
  let position = from;
  for (const token of tokens) {
    const start = Math.max(token.start, from);
    const end = Math.min(token.end, to);
    if (end <= start) continue;
    pieces.push(text.slice(position, start), element(document, 'span', `studio-code-${token.kind}`, text.slice(start, end)));
    position = end;
  }
  pieces.push(text.slice(position, to));
  return pieces;
}

/**
 * Mount the Code view in its section.
 * @param {HTMLElement} root The `[data-studio-code]` section.
 * @param {{ getModel: () => object, getInspection: () => object|null, showInDiagram: (location: object) => void,
 *   restoreFocus: () => void }} host
 */
export function mountCodeView(root, host) {
  const document = root.ownerDocument;
  const get = name => root.querySelector(`[data-studio-code-${name}]`);
  const heading = get('title');
  const language = get('language');
  const copyButton = get('copy');
  const showButton = get('show');
  const backButton = get('back');
  const runButton = get('run');
  const runReason = get('run-reason');
  const status = get('status');
  const blocks = get('blocks');
  const files = mountCodeFiles(get('files'), { open: target => follow(target) });
  const linkTargets = new WeakMap();
  const history = [];
  // Each language's framework classes, once its source has loaded.
  const frameworks = new Map();
  let current = null;
  let copyParts = [];
  let derived = {};
  let rendering = 0;

  /** The framework class of a concept: as the loaded framework names it, else by the names every framework uses. */
  const conceptName = concept => frameworks.get(pageLanguage)?.get(concept)?.name ?? frameworkClassNames[concept] ?? concept;

  language.replaceChildren(...codeLanguages.map(({ id, label }) => new Option(label, id)));

  /** The code model of the current design, rebuilt only when the design or its inspection changed. */
  function design() {
    const model = host.getModel();
    const inspection = host.getInspection() ?? null;
    if (derived.model !== model || derived.inspection !== inspection) {
      derived = { model, inspection, codeModel: buildCodeModel(model, inspection), names: new Map(), files: new Map() };
    }
    return derived;
  }

  /** The files of the design's code and of the framework in a language. */
  function filesIn(languageId) {
    if (!derived.files.has(languageId)) {
      const { codeModel, model } = derived;
      derived.files.set(languageId, codeFiles(codeModel, { language: languageId, naming: namingIn(languageId), model,
        shows: target => Boolean(shownCode(codeModel, target)) }));
    }
    return derived.files.get(languageId);
  }

  function namingIn(languageId) {
    if (!derived.names.has(languageId)) derived.names.set(languageId, codeNames(languageId, derived.codeModel));
    return derived.names.get(languageId);
  }

  /** One line: its links, and the syntax tokens of the text between and in names that lead nowhere else. */
  function lineContent(line, text, tokens, shownKeys, model) {
    const pieces = [];
    let position = 0;
    for (const link of [...line.links].sort((left, right) => left.start - right.start)) {
      pieces.push(...syntaxPieces(document, text, tokens, position, link.start));
      const name = text.slice(link.start, link.end);
      position = link.end;
      const target = link.target ?? { kind: 'concept', id: link.concept };
      const leadsElsewhere = !shownKeys.has(codeTargetKey(target)) && shownCode(derived.codeModel, target);
      if (!leadsElsewhere) {
        pieces.push(...syntaxPieces(document, text, tokens, link.start, link.end));
        continue;
      }
      const anchor = element(document, 'a', 'studio-code-link', name);
      anchor.href = '#';
      anchor.setAttribute('aria-label', `${name}: Code for ${codeTargetLabel(target, model)}`);
      linkTargets.set(anchor, target);
      pieces.push(anchor);
    }
    pieces.push(...syntaxPieces(document, text, tokens, position, text.length));
    return pieces.filter(piece => piece !== '');
  }

  /** @param {Highlighted} printed */
  function codeLines(printed, inFocus, shownKeys, model) {
    const texts = printed.text.split('\n');
    const own = printed.lines.map(inFocus);
    // A blank line between two lines in focus belongs to the same run, so the run is not split in two.
    const focused = own.map((value, index) => value || (texts[index] === '' && own[index - 1] && own[index + 1]) || false);
    return printed.lines.map((line, index) => {
      const row = element(document, 'span', 'studio-code-line');
      row.classList.toggle('is-focus', focused[index]);
      if (focused[index] && !focused[index - 1]) row.append(element(document, 'span', 'sr-only', 'selected element starts '));
      row.append(...lineContent(line, texts[index], printed.tokens[index], shownKeys, model));
      if (focused[index] && !focused[index + 1]) row.append(element(document, 'span', 'sr-only', ' selected element ends'));
      return row;
    });
  }

  /**
   * One labeled block: its heading, a note when given, a Skip code link when it is long, and the code in a scrolling
   * region.
   */
  function codeBlock(title, printed, lines, note) {
    const id = `architecture-studio-code-block-${++nextBlockId}`;
    const blockHeading = element(document, 'h4', 'studio-code-block-title', title);
    blockHeading.id = `${id}-title`;
    const region = element(document, 'div', 'studio-code-scroll');
    region.setAttribute('role', 'region');
    region.setAttribute('aria-labelledby', blockHeading.id);
    region.tabIndex = 0;
    const pre = element(document, 'pre', 'studio-code-text');
    const code = element(document, 'code');
    code.append(...lines);
    pre.append(code);
    region.append(pre);
    const parts = [blockHeading, region];
    if (note) {
      const described = element(document, 'p', 'studio-help', note);
      described.id = `${id}-note`;
      region.setAttribute('aria-describedby', described.id);
      parts.splice(1, 0, described);
    }
    if (printed.lines.length > skipCodeAfterLines) {
      const end = element(document, 'p', 'studio-help studio-code-end', `End of ${title}.`);
      end.id = `${id}-end`;
      end.tabIndex = -1;
      const skip = element(document, 'a', 'studio-code-skip', 'Skip code');
      skip.href = `#${end.id}`;
      skip.addEventListener('click', event => {
        event.preventDefault();
        end.focus();
      });
      parts.splice(1, 0, skip);
      parts.push(end);
    }
    const block = element(document, 'div', 'studio-code-block');
    block.append(...parts);
    return block;
  }

  /** The design's values for a framework class, in the language's names and literals. */
  function valuesNote(parameters) {
    if (!parameters || !Object.keys(parameters).length) return undefined;
    const { local } = namingIn(pageLanguage);
    const values = Object.entries(parameters).map(([key, value]) => `${local.memberName(key)} = ${codeLiteral(pageLanguage, value)}`);
    return `Values in this design: ${values.join(', ')}.`;
  }

  /**
   * The framework classes a focus names, in blocks that wait for the framework source and then show each class,
   * with the parts in focus marked. A render that a later one replaced fills nothing.
   */
  function frameworkBlocks(shownFramework, shownKeys, model) {
    if (!shownFramework.length) return [];
    const slots = shownFramework.map(({ concept }) => {
      const slot = element(document, 'div', 'studio-code-block');
      // Whether the source arrived is the result of opening the view: a status message (WCAG 4.1.3).
      const progress = element(document, 'p', 'studio-help', loadingMessage);
      progress.setAttribute('role', 'status');
      slot.append(element(document, 'h4', 'studio-code-block-title', `Framework: ${conceptName(concept)}`), progress);
      return slot;
    });
    const language = pageLanguage;
    const shownIn = rendering;
    loadFramework(language).then(regions => {
      frameworks.set(language, regions);
      if (shownIn !== rendering) return;
      shownFramework.forEach((shownClass, index) => {
        const region = regions.get(shownClass.concept);
        if (!region) {
          showStudioError(slots[index].lastChild, unloadedMessage);
          return;
        }
        const inFocus = line => Boolean(line.part && shownClass.focus?.includes(line.part));
        const printed = highlighted(language, { text: region.text, lines: region.lines });
        copyParts.push(region.text);
        slots[index].replaceWith(codeBlock(`Framework: ${region.name}`, printed,
          codeLines(printed, inFocus, shownKeys, model), valuesNote(shownClass.parameters)));
      });
    }, () => {
      if (shownIn !== rendering) return;
      for (const slot of slots) showStudioError(slot.lastChild, unloadedMessage);
    });
    return slots;
  }

  /** Write and run is offered for a design the engine accepts for a run; otherwise it says what to fix first. */
  function offerRun(model) {
    const runnable = validateArchitecture(model, { forRun: true }).length === 0;
    runReason.hidden = runnable;
    if (runnable) {
      runButton.removeAttribute('aria-disabled');
      runButton.removeAttribute('aria-describedby');
    } else {
      runButton.setAttribute('aria-disabled', 'true');
      runButton.setAttribute('aria-describedby', runReason.id);
    }
  }

  function render({ focusHeading = false } = {}) {
    rendering += 1;
    const { model, codeModel } = design();
    offerRun(model);
    const shown = shownCode(codeModel, current);
    heading.textContent = `Code for ${codeTargetLabel(shown?.target ?? current, model)}`;
    language.value = pageLanguage;
    status.textContent = '';
    copyButton.hidden = !shown;
    showButton.hidden = !shown || !diagramLocationOf(current, model);
    copyParts = [];
    if (!shown) {
      blocks.replaceChildren(element(document, 'p', 'studio-code-gone', goneMessage));
    } else {
      const { unit, title, members, also = [], framework = [] } = shown.focus;
      const shownKeys = new Set([current, shown.target].map(codeTargetKey));
      const focusOn = ids => {
        const focusIds = new Set(ids);
        return line => focusIds.has(line.member) || focusIds.has(line.part);
      };
      /** A block of the design's code: the unit printed, with the lines of `ids` in focus. */
      const designBlock = (title, shownUnit, ids, filtered) => {
        const inFocus = focusOn(ids);
        const raw = highlighted(pageLanguage, printUnit(pageLanguage, shownUnit, { naming: namingIn(pageLanguage) }));
        const printed = filtered ? filteredLines(raw, shown.focus, inFocus) : raw;
        copyParts.push(printed.text);
        return codeBlock(title, printed, codeLines(printed, inFocus, shownKeys, model));
      };
      // A block has the title its focus gives it; further units are otherwise named by their unit, so that no two
      // regions share a name.
      const designBlocks = [
        ...(unit ? [designBlock(title ?? 'Your design', unit, members, true)] : []),
        ...also.map(related => designBlock(related.title ?? `Your design: ${related.unit.name}`, related.unit,
          related.members, false)),
      ];
      blocks.replaceChildren(...designBlocks, ...frameworkBlocks(framework, shownKeys, model));
    }
    files.render(filesIn(pageLanguage), shown?.target ?? current);
    if (focusHeading) heading.focus();
  }

  function show(target) {
    current = target;
    render({ focusHeading: true });
  }

  /** Move to `target` as a link or a file entry does, with a step back to the element shown now. */
  function follow(target) {
    history.push(current);
    show(target);
  }

  function close() {
    rendering += 1;
    root.hidden = true;
    current = null;
    history.length = 0;
    blocks.replaceChildren();
  }

  blocks.addEventListener('click', event => {
    const anchor = event.target.closest('a.studio-code-link');
    if (!anchor || !linkTargets.has(anchor)) return;
    event.preventDefault();
    follow(linkTargets.get(anchor));
  });
  backButton.addEventListener('click', () => {
    if (history.length) {
      show(history.pop());
      return;
    }
    close();
    host.restoreFocus();
  });
  showButton.addEventListener('click', () => {
    const location = diagramLocationOf(current, host.getModel());
    close();
    host.showInDiagram(location);
  });
  copyButton.addEventListener('click', async () => {
    status.textContent = '';
    try {
      await navigator.clipboard.writeText(copyParts.join('\n\n'));
      status.textContent = 'Code copied.';
    } catch {
      showStudioError(status, 'The code could not be copied. Select it in the code block and copy it there.');
    }
  });
  runButton.addEventListener('click', () => {
    if (runButton.getAttribute('aria-disabled') === 'true') return;
    status.textContent = '';
    const opened = openRunPage(host.getModel(), {
      url: runButton.dataset.studioCodeRunUrl,
      dark: document.documentElement.classList.contains('dark-mode'),
      onError: message => showStudioError(status, message),
    });
    if (!opened) showStudioError(status, popupBlockedMessage);
  });
  language.addEventListener('change', () => {
    pageLanguage = language.value;
    render();
  });

  return {
    /** Show the code of `target`, starting a new Back history; focus moves to the view's heading. */
    open(target) {
      history.length = 0;
      root.hidden = false;
      show(target);
    },
    /** Hide the view without moving focus; the caller decides where focus goes. */
    close,
    isOpen: () => !root.hidden,
    target: () => root.hidden ? null : current,
    /** Recompute the open view from the current design, as after undo or redo. */
    refresh() {
      if (root.hidden) return;
      const hadFocus = blocks.contains(document.activeElement);
      render({ focusHeading: hadFocus });
    },
    /** Whether a Code view for `target` would show code, so that its Code button is offered. */
    canShow: target => Boolean(shownCode(design().codeModel, target)),
  };
}
