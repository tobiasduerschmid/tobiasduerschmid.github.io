/** Adapt authored appearance traits to the same wearable Gym heads as the SE songs. */
function avatarState(gym, descriptor) {
  const state = structuredClone(gym.DEFAULTS);
  Object.assign(state.appearance, descriptor.appearance);
  state.outfit.accessories = [...(descriptor.accessories ?? [])];
  state.outfit.accessory = state.outfit.accessories[0] ?? 'none';
  const validation = gym.validateAvatar(state);
  if (!validation.ok) throw new Error(validation.error);
  return gym.normalizeAvatar(state);
}

export function createFaceWardrobe(host) {
  const heads = new WeakMap();
  const lifetime = new AbortController();
  let selection = 0;

  function prepare(face) {
    if (!heads.has(face)) {
      const look = import('../song-video/student-avatar.js')
        .then(() => window.SongStudentAvatar.createCastHead(host.dataset, gym => avatarState(gym, face), lifetime.signal))
        .then(head => {
          if (!head) throw new Error('The Gym face template could not be rendered.');
          return head;
        }).catch(error => {
          heads.delete(face); // A later visit can retry a network or template failure.
          throw error;
        });
      heads.set(face, look);
    }
    return heads.get(face);
  }

  async function dress(actor, face, repaint) {
    const ticket = ++selection;
    if (!face || typeof face !== 'object') {
      host.dataset.faceState = 'drawn';
      return;
    }
    host.dataset.faceState = 'loading';
    try {
      const head = await prepare(face);
      if (ticket !== selection) return;
      actor.wear(head);
      repaint();
      host.dataset.faceState = 'ready';
    } catch {
      if (ticket === selection) host.dataset.faceState = 'fallback';
    }
  }

  function destroy() {
    selection++;
    lifetime.abort();
  }
  return { dress, destroy };
}
