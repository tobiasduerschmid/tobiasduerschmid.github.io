import { unusedId } from './diagram-edit-utils.mjs';
import { editRows, node, readFields, textEntry, wrapField } from './editor-forms.mjs';
import { criterionParts, storyParts } from './review-schema.mjs';
import { requirementText, richDescription } from './requirement-text.mjs';

const examples = {
  asA: 'mission operator', iWant: 'to retrieve an archived frame', soThat: 'I can investigate a signal loss',
  given: 'a frame has been archived', when: 'I search for its identifier', then: 'I see the original frame and its timestamp',
};

function formatChoice(label, first, second, useSecond) {
  const control = node('select');
  control.append(new Option(first, 'first'), new Option(second, 'second'));
  control.selectedIndex = useSecond ? 1 : 0;
  return wrapField(label, control, () => control.selectedIndex === 1);
}

function phraseFields(parts, values) {
  const wrapper = node('div', null, 'studio-requirement-phrases');
  const fields = {};
  for (const { key, label } of parts) {
    const field = textEntry(label, values?.[key], examples[key], true);
    fields[key] = field;
    wrapper.append(field.wrapper);
  }
  return {
    wrapper,
    show(on) {
      wrapper.hidden = !on;
      for (const { control } of Object.values(fields)) control.disabled = !on;
    },
    read: () => readFields(fields),
  };
}

function complete(phrases) {
  return Object.values(phrases).every(Boolean);
}

function criterionEditor(group, item) {
  const mode = formatChoice('Criterion format', 'Given / When / Then', 'Free text', Boolean(item.markdown));
  const steps = phraseFields(criterionParts, item);
  const prose = richDescription(item.markdown, 'Acceptance criterion');
  function display() {
    steps.show(!mode.read());
    prose.wrapper.hidden = !mode.read();
    prose.control.removeAttribute('aria-invalid');
  }
  mode.control.addEventListener('change', () => {
    const values = steps.read();
    if (mode.read() && complete(values) && !prose.control.textContent.trim()) {
      const text = criterionParts.map(({ key, label }) => label + ' ' + values[key]).join(' ');
      prose.control.replaceChildren(node('p', text));
      prose.control.dispatchEvent(new Event('input'));
    }
    display();
  });
  group.append(mode.wrapper, steps.wrapper, prose.wrapper);
  display();
  return {
    id: item.id,
    read() {
      if (!mode.read()) return { id: item.id, ...steps.read() };
      const markdown = prose.read();
      if (markdown?.trim()) return { id: item.id, markdown };
      prose.control.setAttribute('aria-invalid', 'true');
      prose.control.focus();
      return null;
    },
  };
}

export function functionalEditor(form, item, title) {
  const mode = formatChoice('Requirement format', 'Free text', 'User story', Boolean(item.story));
  const story = phraseFields(storyParts, item.story);
  const description = richDescription(item.markdown);
  const details = node('details');
  details.append(node('summary', 'Additional details'));
  const criteria = node('div', null, 'studio-acceptance-criteria');
  criteria.append(node('h4', 'Acceptance criteria'));
  const initial = item.criteria ?? [];
  const editor = editRows(criteria, {
    label: 'criterion', initial, make: criterionEditor,
    createDefault: rows => ({ id: unusedId('Criterion-', [...initial, ...rows].map(row => row.id)) }),
    onChange() {
      editor.add.disabled = editor.rows.length >= 64;
      form.dispatchEvent(new Event('input'));
    },
  });
  editor.add.disabled = editor.rows.length >= 64;
  form.append(mode.wrapper, story.wrapper, description.wrapper, details, criteria);
  function display() {
    const structured = mode.read();
    title.required = !structured;
    title.placeholder = structured ? 'Uses your goal if left blank' : 'What the system must do, in one sentence';
    story.show(structured);
    details.hidden = !structured;
    if (structured) {
      details.open = Boolean(description.control.textContent.trim());
      details.append(description.wrapper);
    } else details.before(description.wrapper);
  }
  // A format switch carries the story into the prose. Switching back removes only the untouched copy.
  let copiedStory;
  mode.control.addEventListener('change', () => {
    const values = story.read();
    if (complete(values)) {
      const sentence = storyText(values);
      if (!mode.read()) {
        copiedStory = sentence;
        description.control.prepend(sentence);
      } else if (copiedStory?.isEqualNode(sentence)) copiedStory.remove();
      description.control.dispatchEvent(new Event('input'));
    }
    display();
  });
  display();
  return {
    read() {
      const rows = [];
      for (const entry of editor.rows) {
        const criterion = entry.read();
        if (!criterion) return null;
        rows.push(criterion);
      }
      return { story: mode.read() ? story.read() : undefined, markdown: description.read(), criteria: rows.length ? rows : undefined };
    },
  };
}

function storyText({ asA, iWant, soThat }) {
  const article = /^(an?|the)\s/i.test(asA) ? '' : /^[aeiou]/i.test(asA) && !/^user/i.test(asA) ? 'an ' : 'a ';
  const benefit = soThat.replace(/[.?!]$/, '');
  const line = node('p', null, 'studio-scenario-sentence');
  line.append(node('strong', 'As ' + article), asA + ', ', node('strong', 'I want '), iWant + ' ',
    node('strong', 'so that '), benefit + '.');
  return line;
}

export function functionalText(item) {
  const body = node('div', null, 'studio-functional-text');
  if (item.story) body.append(storyText(item.story));
  if (item.markdown) body.append(requirementText(item.markdown));
  if (!item.criteria?.length) return body;
  const list = node('ol');
  for (const criterion of item.criteria) {
    const entry = node('li');
    if (criterion.markdown) entry.append(requirementText(criterion.markdown));
    else {
      const steps = node('dl', null, 'studio-criterion-steps');
      for (const { key, label } of criterionParts) steps.append(node('dt', label), node('dd', criterion[key]));
      entry.append(steps);
    }
    list.append(entry);
  }
  body.append(node('h4', 'Acceptance criteria'), list);
  return body;
}
