// Keep the interview and My Settings on the same registered Drama 3 student voice.
const preference = 'sebook-interview-student-voice';
export function bindStudentVoice(select, changed = () => {}) {
  const firstVoice = select.options[0].value;
  function restore(value) {
    const registered = [...select.options].some(option => option.value === value);
    const voice = registered ? value : firstVoice;
    if (select.value !== voice) {
      select.value = voice;
      changed(voice);
    }
  }
  try { restore(localStorage.getItem(preference)); }
  catch { /* The selection still works for this visit when storage is disabled. */ }
  select.addEventListener('change', () => {
    try { localStorage.setItem(preference, select.value); }
    catch { /* Playback uses the selected value immediately. */ }
    changed(select.value);
  });
  window.addEventListener('storage', event => {
    if (event.key === preference || event.key === null) restore(event.newValue);
  });
}

for (const select of document.querySelectorAll('[data-default-interview-voice]')) bindStudentVoice(select);
