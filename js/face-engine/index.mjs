// Public entry point. All units, ranges and resource lifetimes are
// described in docs/face-engine.md. No game state or global cast list.
export { defineFace } from './profile.mjs';
export { bindHead } from './head.mjs';
export { createFaceRenderer } from './renderer.mjs';
export { solvedPose } from './speech.mjs';
export { expressivePose } from './expression.mjs';
export { emotions, createEmotionTrack } from './emotions.mjs';
export { createSpeechTrack } from './speech-track.mjs';
