import { interviewView, motionControl, returnView } from './motion.mjs';
import { interviewMusic, musicControl, setUnderscore } from './score.mjs';
import { interviewVoices } from './sound.mjs';
import { closePanel, element, button } from './console.mjs';

export function interviewCrew(flow, audioSettings) {
  closePanel();
  const room = document.querySelector('#interview-room');
  const frame = element('iframe');
  frame.title = 'Crew interviews';
  frame.src = new URL('interview/', document.baseURI).href;
  interviewMusic();
  setUnderscore(true);
  let release;
  const connecting = element('div', '', 'interview-connecting');
  const status = element('p', 'Connecting to the crew…');
  status.setAttribute('role', 'status');
  const actions = element('div', '', 'actions');
  const settings = button('Audio settings', audioSettings.open);
  settings.setAttribute('aria-haspopup', 'dialog');
  const retry = button('Retry interview', () => { close(); interviewCrew(flow, audioSettings); }, 'action');
  retry.hidden = true;
  actions.append(button('Back to bridge', close), settings, retry);
  connecting.append(status, actions);
  // A frame can finish loading an error page without ever starting its player.
  // Keep a working exit in the parent document until the crew is ready.
  frame.inert = true;
  const timer = setTimeout(trouble, 10000);
  function trouble() {
    if (!frame.inert || !frame.isConnected || !retry.hidden) return;
    status.textContent = 'The crew hasn’t connected. Your pinned quotes are safe.';
    retry.hidden = false;
  }
  frame.addEventListener('load', trouble);
  function close() {
    clearTimeout(timer);
    release?.();
    returnView();
    room.close();
    room.replaceChildren();
    setUnderscore(false);
    flow.refresh();
    // The exercise room stays open beneath an interview started from Listen.
    if (!document.querySelector('#exercise-room').open) document.querySelector('#investigate').focus();
  }
  frame.voidboundInterview = {
    index: flow.content().missionIndex, session: flow.interview, sound: interviewVoices(), motion: motionControl,
    view: interviewView,
    ready() {
      clearTimeout(timer);
      frame.inert = false;
      connecting.remove();
    },
    music(control) { release = musicControl(control); },
    connectInterviewAudio: audioSettings.connectInterview,
    close, openStudio() {
      close();
      flow.open();
    },
    ...flow.interviewLabels(),
  };
  room.oncancel = event => { event.preventDefault(); close(); };
  room.replaceChildren(frame, connecting);
  room.showModal();
  keepAboveFullscreen(room);
}

function keepAboveFullscreen(room) {
  // Skip intro can still be entering fullscreen when the interview opens.
  // The fullscreen root then covers the playing iframe in the top layer.
  // Raise the existing dialog without reloading the conversation.
  const fullscreen = () => document.fullscreenElement ?? document.webkitFullscreenElement;
  if (!fullscreen()) {
    const change = document.documentElement.requestFullscreen ? 'fullscreenchange' : 'webkitfullscreenchange';
    function raiseRoom() {
      if (!room.open || fullscreen() !== document.documentElement || !room.contains(document.activeElement)) return;
      const focus = document.activeElement;
      room.close();
      room.showModal();
      focus.focus({ preventScroll:true });
    }
    document.addEventListener(change, raiseRoom, { once:true });
    room.addEventListener('close', () => document.removeEventListener(change, raiseRoom), { once:true });
  }
}
