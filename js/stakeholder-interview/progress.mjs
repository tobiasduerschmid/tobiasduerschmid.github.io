// Reuse the SEBook tutorial autosave preference and its per-exercise deletion controls.
export function interviewProgress(scenarioId) {
  const key = 'tutorial-progress-interview-' + scenarioId;
  return {
    read() {
      try {
        if (localStorage.getItem('tutorial-autosave') !== 'false') return JSON.parse(localStorage.getItem(key));
      } catch { /* Private browsing or an obsolete draft can start a fresh session. */ }
      return null;
    },
    write(snapshot) {
      try {
        if (localStorage.getItem('tutorial-autosave') === 'false') return 'Autosave is off. Download your notebook to keep it.';
        localStorage.setItem(key, JSON.stringify(snapshot));
        return '';
      } catch { return 'Browser storage is unavailable. Download your notebook to keep it.'; }
    }
  };
}
