'use strict';

// The Studio's colour tokens meet its contrast targets in both themes: text and muted text at 7:1, every panel, box,
// card and field edge at 3:1 against what it sits on, connector lines at 4.5:1 on the canvas, the focus ring at 3:1,
// and the canvas grid quiet (1.4:1 to 2:1) so the structure stands out from it.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const cssDir = path.join(__dirname, '..', '..', 'css');
/** The stylesheets that define the Studio's colour tokens: its own and the diagram canvas's. */
const tokenSheets = ['architecture-studio.css', 'architecture-studio-diagram.css']
  .map(name => fs.readFileSync(path.join(cssDir, name), 'utf8'));

/** The custom properties declared in the first top-level rule for exactly `selector` in `css`. */
function declarations(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const block = new RegExp(`^${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css);
  if (!block) return {};
  return Object.fromEntries([...block[1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]));
}

/** The tokens in force in a theme: the base rule's, then the dark rule's on top of them for dark. */
function theme(dark) {
  const tokens = {};
  for (const css of tokenSheets) {
    Object.assign(tokens, declarations(css, '.architecture-studio'));
    if (dark) Object.assign(tokens, declarations(css, 'html.dark-mode .architecture-studio'));
  }
  return tokens;
}

/** The hex colour a token resolves to, following `var(--other)` references. */
function colour(tokens, name) {
  const value = tokens[name];
  assert.ok(value, `${name} is defined`);
  const reference = /^var\((--[\w-]+)\)$/.exec(value);
  if (reference) return colour(tokens, reference[1]);
  assert.match(value, /^#[0-9a-f]{3}([0-9a-f]{3})?$/i, `${name} is an opaque hex colour`);
  return value;
}

/** WCAG relative luminance of an opaque hex colour. */
function luminance(hex) {
  const digits = hex.length === 4 ? [...hex.slice(1)].map(c => c + c).join('') : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map(i => Number.parseInt(digits.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two opaque hex colours. */
function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const canvas = '--diagram-paper';
const pairsAtLeast = [
  ['text on the page background', '--studio-text', '--studio-bg', 7],
  ['text on the surface', '--studio-text', '--studio-surface', 7],
  ['muted text on the page background', '--studio-muted', '--studio-bg', 7],
  ['muted text on the surface', '--studio-muted', '--studio-surface', 7],
  ['accent-coloured text on the accent', '--studio-accent-text', '--studio-accent', 7],
  ['emphasis text on the emphasis fill', '--studio-emphasis-text', '--studio-emphasis', 7],
  ['the panel edge against the page background', '--studio-panel-edge', '--studio-bg', 3],
  ['the panel edge against the surface', '--studio-panel-edge', '--studio-surface', 3],
  ['the panel edge against the canvas', '--studio-panel-edge', canvas, 3],
  ['a connector line against the canvas', '--studio-line', canvas, 4.5],
  ['the focus ring against the page background', '--studio-focus', '--studio-bg', 3],
  ['the focus ring against the surface', '--studio-focus', '--studio-surface', 3],
  ['the focus ring against the canvas', '--studio-focus', canvas, 3],
  ['the focus ring against the emphasis fill', '--studio-focus', '--studio-emphasis', 3],
];

for (const [themeName, dark] of [['light', false], ['dark', true]]) {
  const tokens = theme(dark);

  for (const [what, foreground, background, minimum] of pairsAtLeast) {
    test(`${themeName}: ${what} is at least ${minimum}:1`, () => {
      const ratio = contrast(colour(tokens, foreground), colour(tokens, background));
      assert.ok(ratio >= minimum, `${foreground} on ${background} is ${ratio.toFixed(2)}:1`);
    });
  }

  test(`${themeName}: the canvas grid is visible but quiet, between 1.4:1 and 2:1`, () => {
    const ratio = contrast(colour(tokens, '--diagram-grid'), colour(tokens, canvas));
    assert.ok(ratio >= 1.4 && ratio <= 2, `--diagram-grid on ${canvas} is ${ratio.toFixed(2)}:1`);
  });
}

test('the focus ring is drawn at 2 px or more', () => {
  const rule = /^\.architecture-studio :focus-visible\s*\{([^}]*)\}/m.exec(tokenSheets[0]);
  assert.ok(rule, 'the Studio has a focus-visible rule');
  const width = /outline:\s*([\d.]+)px solid var\(--studio-focus\)/.exec(rule[1]);
  assert.ok(width && Number(width[1]) >= 2, `the outline is ${width ? width[1] : 'not'} px`);
});

// The Code view's syntax colours are text: at 7:1 like the Studio's text, on the code block (the surface) and on a
// line in focus (the emphasis fill), in both themes.
const codeSheet = fs.readFileSync(path.join(cssDir, 'architecture-studio-code.css'), 'utf8');
const syntaxKinds = ['keyword', 'type', 'string', 'number', 'comment', 'meta'];

/** The custom properties of every top-level rule for exactly `selector` in `css` (the code sheet has several). */
function allDeclarations(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const blocks = [...css.matchAll(new RegExp(`^${escaped}\\s*\\{([^}]*)\\}`, 'gm'))];
  return Object.fromEntries(blocks.flatMap(([, body]) => [...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)]
    .map(([, name, value]) => [name, value.trim()])));
}

for (const [themeName, dark] of [['light', false], ['dark', true]]) {
  const tokens = { ...theme(dark), ...allDeclarations(codeSheet, '.architecture-studio .studio-code-text'),
    ...(dark ? allDeclarations(codeSheet, 'html.dark-mode .architecture-studio .studio-code-text') : {}) };
  for (const kind of syntaxKinds) {
    for (const background of ['--studio-surface', '--studio-emphasis']) {
      test(`${themeName}: ${kind} syntax colour on ${background} is at least 7:1`, () => {
        const ratio = contrast(colour(tokens, `--studio-code-${kind}`), colour(tokens, background));
        assert.ok(ratio >= 7, `--studio-code-${kind} on ${background} is ${ratio.toFixed(2)}:1`);
      });
    }
  }
}
