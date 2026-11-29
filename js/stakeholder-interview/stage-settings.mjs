import {loadSceneImage} from './scene-image.mjs';

/** Keep each decoded still in its own reusable setting. */
export function createStageSettings(host, templates) {
  const byPerson = new Map(Array.from(templates, template => [template.dataset.settingFor, template]));
  const prepared = new Map();
  let current;

  function setting(person) {
    return byPerson.get(person.id) ?? byPerson.get('');
  }

  function prepare(person, priority) {
    const template = setting(person);
    if (!prepared.has(template)) {
      const fragment = host.ownerDocument.importNode(template.content, true);
      const image = fragment.querySelector('[data-stage-src]');
      const entry = {};
      prepared.set(template, entry);
      entry.pending = (async () => {
        if (image) {
          image.fetchPriority = priority;
          if (!await loadSceneImage(image, image.dataset.stageSrc)) {
            image.remove();
            fragment.querySelector('template[data-scenery-layer]')?.remove();
            prepared.delete(template);
          }
        }
        entry.nodes = Array.from(fragment.childNodes);
        return entry.nodes;
      })();
    }
    return prepared.get(template).pending;
  }

  function ready(person) {
    return prepared.get(setting(person))?.nodes;
  }

  function show(nodes) {
    if (current === nodes) return false;
    current = nodes;
    host.replaceChildren(...nodes);
    return true;
  }

  return {prepare, ready, show};
}
