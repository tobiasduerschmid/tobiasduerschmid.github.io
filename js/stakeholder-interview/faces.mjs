import { withArtworkTimeout } from './scene-image.mjs';

/** Adapt authored appearance traits to the same wearable Gym heads as the SE songs. */
function avatarState(gym, descriptor) {
  const state = { ...gym.DEFAULTS, appearance: {...gym.DEFAULTS.appearance}, outfit: {...gym.DEFAULTS.outfit} };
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
  const drawn = {state:'drawn'};
  const fallback = {state:'fallback'};

  function ready(face) {
    return !face || typeof face !== 'object' ? drawn : heads.get(face)?.result;
  }

  function prepare(face) {
    const result = ready(face);
    if (result) return Promise.resolve(result);
    if (!heads.has(face)) {
      const entry = {};
      heads.set(face, entry);
      const loading = import('../song-video/student-avatar.js')
        .then(() => window.SongStudentAvatar.createCastHead(host.dataset, gym => avatarState(gym, face), lifetime.signal));
      entry.pending = withArtworkTimeout(loading)
        .then(head => {
          if (!head) throw new Error('The Gym face template could not be rendered.');
          return (entry.result = {state:'ready', head});
        }).catch(() => {
          heads.delete(face); // A later visit can retry a network or template failure.
          return fallback;
        });
    }
    return heads.get(face).pending;
  }

  function dress(actor, {head, state}) {
    if (head) actor.wear(head);
    host.dataset.faceState = state;
  }

  function destroy() {
    lifetime.abort();
  }
  return { prepare, ready, dress, destroy };
}
