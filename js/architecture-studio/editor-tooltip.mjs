/**
 * Give `element` the tooltip `text`. In the book the site turns every title attribute into an accessible tooltip and
 * keeps its text in data-original-title, which it fills only while that is empty; clearing it first lets a changed
 * title through. Elsewhere the title attribute is the tooltip.
 */
export function setTooltip(element, text) {
  element.removeAttribute('data-original-title');
  element.title = text;
}
