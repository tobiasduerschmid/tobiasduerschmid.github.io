/**
 * The book page's chrome around the Studio. The workspace fills the window below the site's top bar, so the page
 * header the SEBook layout renders above it moves inside: the book's display switches and *Book contents* go to the
 * Menu's Book section, and the page heading stays first in the outline but is visually hidden on screen, the design
 * name being the visible title (css/architecture-studio-workspace.css hides the header's other parts from the first
 * paint, so nothing jumps when they move, and prints the heading). The moved elements keep the listeners the layout
 * bound to them.
 *
 * The page itself does not scroll (css/architecture-studio-workspace.css), so the site footer and the privacy notice
 * below the workspace move into the Menu too, folded under *About this site*.
 *
 * The section's `--studio-frame-top` follows the bottom edge of the site bar, so its height can leave the bar room.
 */
/**
 * In the site bar the author's name gives way to the tool's: "Architecture Studio", plain text for the page you are on.
 * The book link before it (SE Book) stays, so the way back is unchanged.
 */
function nameTheTool(siteBar) {
  const home = [...(siteBar?.querySelectorAll('a.navbar-brand') ?? [])].find(link => link.getAttribute('href') === '/');
  if (!home) return;
  const name = siteBar.ownerDocument.createElement('span');
  name.className = 'navbar-brand studio-site-tool-name';
  name.textContent = 'Architecture Studio';
  home.replaceWith(name);
}

export function mountStudioPageChrome(root) {
  const document = root.ownerDocument;
  const header = document.querySelector('.studio-page-header');
  const bookSlot = root.querySelector('[data-studio-menu-book]');
  // The short row of switches comes first, so the long contents list does not push it out of sight when it opens.
  const bookParts = [document.getElementById('togglesContainer'), header?.querySelector('.studio-book-menu')];
  bookSlot.append(...bookParts.filter(Boolean));
  const siteParts = [document.querySelector('body > footer'), document.querySelector('body > .privacy-notice-region')].filter(Boolean);
  if (siteParts.length) {
    const about = document.createElement('details');
    about.className = 'studio-book-menu studio-site-about';
    const summary = document.createElement('summary');
    summary.textContent = 'About this site';
    about.append(summary, ...siteParts);
    bookSlot.append(about);
  }

  const siteBar = document.getElementById('navnav');
  nameTheTool(siteBar);
  const placeBelowSiteBar = () => {
    const top = siteBar ? siteBar.getBoundingClientRect().bottom : 0;
    root.style.setProperty('--studio-frame-top', `${Math.max(0, top)}px`);
  };
  placeBelowSiteBar();
  if (siteBar) new ResizeObserver(placeBelowSiteBar).observe(siteBar);
}
