/**
 * The run panel's *Dark mode* button. It drives the site's own dark-mode switch (`#darkModeToggle`, which sits in the
 * Menu's Book section): it sets the switch and announces the change to it, so the site's cookie and theme transition
 * stay the only storage and logic. The button is pressed while the page is dark, however the theme changed: from this
 * button, from the switch, or from the site on load. A page without the site switch shows no button.
 */
export function mountStudioThemeButton(root, request) {
  const document = root.ownerDocument;
  const button = root.querySelector('[data-studio-theme-toggle]');
  const siteSwitch = document.getElementById('darkModeToggle');
  if (!siteSwitch) {
    button.hidden = true;
    return;
  }
  const page = document.documentElement;
  const isDark = () => page.classList.contains('dark-mode');
  const showTheme = () => button.setAttribute('aria-pressed', String(isDark()));

  showTheme();
  new MutationObserver(showTheme).observe(page, { attributes: true, attributeFilter: ['class'] });
  function setTheme(dark) {
    siteSwitch.checked = dark;
    siteSwitch.dispatchEvent(new Event('change', { bubbles: true }));
  }
  button.addEventListener('click', () => (request ?? setTheme)(!isDark()));
  return setTheme;
}
