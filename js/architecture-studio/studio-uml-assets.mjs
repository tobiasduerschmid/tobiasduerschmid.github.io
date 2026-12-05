const pending = new Map();

/** Sequence results and chat figures may request the same local bundle concurrently. Failed loads can be retried. */
function loadScript(path, available) {
  if (available()) return Promise.resolve();
  if (!pending.has(path)) {
    const script = document.createElement('script');
    script.src = new URL(path, import.meta.url).href;
    const load = new Promise((resolve, reject) => {
      script.onload = () => available() ? resolve() : reject(new Error('The diagram library did not initialize.'));
      script.onerror = () => reject(new Error('The diagram library could not load.'));
      document.head.append(script);
    }).catch(error => {
      pending.delete(path);
      script.remove();
      throw error;
    });
    pending.set(path, load);
  }
  return pending.get(path);
}

export function loadStudioUml() {
  return loadScript('../ArchUML/uml-bundle.js', () => window.UMLShared && window.UMLSequenceDiagram);
}

export function loadAssistantDiagramAssets() {
  return Promise.all([
    loadStudioUml().then(() => loadScript('../uml-auto-describe.js', () => window.UMLAutoDescribe?.describe)),
    loadScript('../vendor/dompurify/3.4.17/purify.min.js', () => window.DOMPurify?.sanitize),
  ]);
}
