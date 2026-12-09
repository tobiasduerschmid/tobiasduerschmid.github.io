/**
 * The parts a view's palette offers, arranged for the build bar: one category per palette group, in order of first
 * appearance. A category's tools sit on the bar itself when there are at most two and nothing else; otherwise the bar's
 * button opens a parts box, which shows the category's choices first and each menu's tools in a nested box. A box
 * that holds only nested rows can carry a note that says why (the Components box of a design without types).
 */

const ungrouped = 'Elements';
// The bar's button is short; the box heading keeps the group's full name.
const barLabels = Object.freeze({ 'Public ports': 'Ports' });
// What a box says above its nested rows while it holds no part of its own to place.
const emptyNotes = Object.freeze({ Components: 'No component types yet.' });
const mostDirectTools = 2;

const categoryId = group => group.toLowerCase().replace(/[^a-z0-9]+/g, '-');

function newCategory(group) {
  return { id: categoryId(group), label: barLabels[group] ?? group, heading: group, direct: false, choices: [], entries: [] };
}

/** The category's note, when it has one and nothing of its own to place yet. */
function withNote(category, group) {
  const empty = !category.entries.some(entry => entry.kind === 'tool');
  return empty && emptyNotes[group] ? { ...category, note: emptyNotes[group] } : category;
}

/** Places one palette item: a choice at the top, a menu item in its menu's nested box, any other item as a tool. */
function place(category, item) {
  if (item.choices) {
    category.choices.push(item);
    return;
  }
  if (!item.menu) {
    category.entries.push({ kind: 'tool', tool: item });
    return;
  }
  const nested = category.entries.find(entry => entry.kind === 'nested' && entry.label === item.menu);
  if (nested) nested.tools.push(item);
  else category.entries.push({ kind: 'nested', label: item.menu, tools: [item] });
}

const isDirect = category => !category.choices.length
  && category.entries.length <= mostDirectTools && category.entries.every(entry => entry.kind === 'tool');

/** @returns {{ categories: Array<{ id, label, heading, direct, choices, entries, note? }> }} */
export function partsHierarchy(palette) {
  const categories = new Map();
  for (const item of palette) {
    const group = item.group ?? ungrouped;
    if (!categories.has(group)) categories.set(group, newCategory(group));
    place(categories.get(group), item);
  }
  return { categories: [...categories].map(([group, category]) => withNote({ ...category, direct: isDirect(category) }, group)) };
}

/** Where a tool sits: its category and the nested box holding it (null on the box's top level), or null if it is absent. */
export function locatePart(hierarchy, toolId) {
  for (const category of hierarchy.categories) {
    if (category.choices.some(item => item.id === toolId)) return { categoryId: category.id, nested: null };
    for (const entry of category.entries) {
      if (entry.kind === 'tool' && entry.tool.id === toolId) return { categoryId: category.id, nested: null };
      if (entry.kind === 'nested' && entry.tools.some(item => item.id === toolId)) return { categoryId: category.id, nested: entry.label };
    }
  }
  return null;
}
