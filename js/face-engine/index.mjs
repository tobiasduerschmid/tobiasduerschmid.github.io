// Public entry point. All units, ranges and resource lifetimes are
// described in docs/face-engine.md. No game state or global cast list.
export { defineFace } from './profile.mjs';
export { bindHead } from './head.mjs';
export { createFaceRenderer } from './renderer.mjs';
export { gazeArc, headRadians, sightline } from './pose-units.mjs';
export { solvedPose } from './speech.mjs';
export { expressivePose } from './expression.mjs';
export { emotions, createEmotionTrack } from './emotions.mjs';
export { arrived, createFollower, stroke, strokeLead, followed } from './soft-move.mjs';
export { createHeldFeeling } from './held-feeling.mjs';
export { createRestingMouth, createSilentLips } from './resting-mouth.mjs';
export { heldBreath, watchBeats } from './watching.mjs';
export { createBodyTrack } from './body-track.mjs';
export { planGlances } from './glances.mjs';
export { planBlinks } from './blink-plan.mjs';
export { createSpeechTrack } from './speech-track.mjs';
