// Interviews and tutorials share this switch. Each interview keeps its own notebook.
const preference = 'tutorial-autosave';
const unavailable = 'Browser storage is unavailable. Download your notebook to keep it.';
const off = 'Autosave is off. Download your notebook to keep it.';

export function interviewProgress(scenarioId) {
  const key = 'tutorial-progress-interview-' + scenarioId;
  let suspended = false;
  function enabled() {
    if (suspended) return false;
    try { return localStorage.getItem(preference) !== 'false'; }
    catch { return null; }
  }
  return {
    enabled,
    setEnabled(value) {
      try {
        localStorage.setItem(preference, String(value));
        suspended = false;
        return '';
      } catch {
        suspended = !value;
        return unavailable;
      }
    },
    read() {
      try { return JSON.parse(localStorage.getItem(key)); }
      catch { return null; }
    },
    status() {
      const state = enabled();
      return state === null ? unavailable : state ? '' : off;
    },
    write(snapshot) {
      try {
        if (suspended || localStorage.getItem(preference) === 'false') return off;
        localStorage.setItem(key, JSON.stringify(snapshot));
        return '';
      } catch { return unavailable; }
    },
    reset(snapshot) {
      if (enabled()) return this.write(snapshot);
      // With autosave off, clear saved progress but only retain previously saved writing.
      try {
        const saved = this.read();
        if (saved) {
          const {debrief, notesHtml, ...cleared} = snapshot;
          if (saved.debrief) cleared.debrief = saved.debrief;
          if (saved.notesHtml) cleared.notesHtml = saved.notesHtml;
          localStorage.setItem(key, JSON.stringify({...cleared, notes: saved.notes ?? ''}));
        }
        return this.status();
      } catch { return unavailable; }
    },
    observe(listener) {
      window.addEventListener('storage', event => {
        if (event.key === preference || event.key === null) listener();
      });
    },
  };
}
