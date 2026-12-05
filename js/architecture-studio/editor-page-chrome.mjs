/**
 * The book page's chrome around the Studio. The workspace fills the window below the site's top bar, so the page
 * header the SEBook layout renders above it moves inside: the book's display switches and *Book contents* go to the
 * Menu's Book section, and the page heading stays first in the outline but is visually hidden on screen, the design
 * name being the visible title (css/architecture-studio-workspace.css hides the header's other parts from the first
 * paint, so nothing jumps when they move, and prints the heading). The moved elements keep the listeners the layout
 * bound to them.
 *
 * The section's `--studio-frame-top` follows the bottom edge of the site bar, so its height can leave the bar room.
 */
export function mountStudioPageChrome(root) {
  const document = root.ownerDocument;
  const header = document.querySelector('.studio-page-header');
  const bookSlot = root.querySelector('[data-studio-menu-book]');
  // The short row of switches comes first, so the long contents list does not push it out of sight when it opens.
  const bookParts = [document.getElementById('togglesContainer'), header?.querySelector('.studio-book-menu')];
  bookSlot.append(...bookParts.filter(Boolean));

  const siteBar = document.getElementById('navnav');
  const placeBelowSiteBar = () => {
    const top = siteBar ? siteBar.getBoundingClientRect().bottom : 0;
    root.style.setProperty('--studio-frame-top', `${Math.max(0, top)}px`);
  };
  placeBelowSiteBar();
  if (siteBar) new ResizeObserver(placeBelowSiteBar).observe(siteBar);
}
