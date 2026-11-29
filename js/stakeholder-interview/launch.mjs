import {plainActivation} from './fullscreen.mjs';

const dialog = document.querySelector('[data-interview-launch]');
const chooserTitle = document.title;
let opener;

// Keep the chooser document alive so the click can make the interview frame
// fullscreen immediately, even while the scenario is loading.
document.addEventListener('click', event => {
  const link = event.target.closest('[data-launch-interview]');
  if (!link || !plainActivation(event) || !document.fullscreenEnabled || link.origin !== location.origin) return;
  event.preventDefault();
  opener = link;
  const frame = document.createElement('iframe');
  frame.title = link.textContent.trim();
  frame.src = link.href;
  frame.dataset.interviewLaunchFrame = '';
  frame.addEventListener('interview-exit', () => history.back(), {once:true});
  dialog.append(frame);
  dialog.showModal();
  history.pushState({interviewLaunch:true}, '', link.href);
  document.title = frame.title;
  void frame.requestFullscreen().catch(() => {
    if (frame.isConnected) location.reload();
  });
});

dialog.addEventListener('cancel', event => {
  event.preventDefault();
  if (!document.fullscreenElement) history.back();
});

window.addEventListener('popstate', event => {
  if (event.state?.interviewLaunch) {
    if (!dialog.open) location.reload();
    return;
  }
  if (!dialog.open) return;
  dialog.close();
  dialog.replaceChildren();
  document.title = chooserTitle;
  opener.focus();
});

// Print the interview's own notebook and debrief in the parent document so
// long notes can paginate instead of being clipped by the live frame.
let printCopy;
let printingWindow;
window.addEventListener('beforeprint', () => {
  const frame = dialog.querySelector('iframe');
  const source = frame?.contentDocument?.querySelector('[data-interview]');
  if (!source || printCopy) return;
  printingWindow = frame.contentWindow;
  printingWindow.dispatchEvent(new Event('beforeprint'));
  printCopy = document.createElement('div');
  printCopy.className = 'interview-launch-print interview-page';
  const interview = document.createElement('main');
  interview.className = 'interview';
  for (const part of source.querySelectorAll('.interview-header, .interview-notebook, .interview-debrief')) {
    interview.append(document.importNode(part, true));
  }
  printCopy.append(interview);
  document.body.append(printCopy);
});

window.addEventListener('afterprint', () => {
  printCopy?.remove();
  printCopy = undefined;
  printingWindow?.dispatchEvent(new Event('afterprint'));
  printingWindow = undefined;
});
