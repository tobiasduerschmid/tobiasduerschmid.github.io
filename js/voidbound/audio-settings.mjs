import { music, voices } from './mixer.mjs';

function bindSlider(input, channel) {
  const percentage = input.labels[0].querySelector('span');
  function update() {
    channel.level = input.valueAsNumber / 100;
    percentage.textContent = input.value + '%';
    input.style.setProperty('--volume', percentage.textContent);
    input.setAttribute('aria-valuetext', percentage.textContent);
  }
  input.addEventListener('input', update);
  update();
}

// A single top-layer dialog keeps the active scene and its audio in place,
// including when the button belongs to the embedded interview document.
export function mountAudioSettings() {
  const dialog = document.getElementById('audio-settings');
  bindSlider(dialog.querySelector('#music-volume'), music);
  bindSlider(dialog.querySelector('#voice-volume'), voices);
  function open(event) {
    const trigger = event.currentTarget;
    dialog.showModal();
    dialog.addEventListener('close', () => trigger.focus({ preventScroll: true }), { once: true });
  }
  for (const trigger of document.querySelectorAll('[data-audio-settings]')) {
    trigger.addEventListener('click', open);
  }
  function connectInterview(trigger, player) {
    voices.connect(player);
    trigger.hidden = false;
    trigger.addEventListener('click', open);
  }
  return { open, connectInterview };
}
