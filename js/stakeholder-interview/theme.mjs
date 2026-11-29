/** Use the same display preference as SEBook and My Settings. */
export function bindInterviewTheme(button) {
  if (!button) return;
  const page = document.documentElement;
  button.addEventListener('click', () => {
    const dark = page.classList.toggle('dark-mode');
    document.cookie = 'dark-mode=' + dark + ';Max-Age=' + (300 * 86400) + ';Path=/;SameSite=Lax';
    window.frameElement?.ownerDocument.defaultView.__sebookApplyDisplayPreferences?.();
  });
}
