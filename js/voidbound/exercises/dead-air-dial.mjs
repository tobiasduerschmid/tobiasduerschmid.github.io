// The heartbeat timeout dial's range in Dead Air, in ticks: the values the controller rack's dial offers and the
// design recognises (dead-air-design.mjs). A module of its own, so the panels' words can name it without loading the
// design and the Studio's engine with them.
export const TIMEOUT_RANGE = Object.freeze({ min: 2, max: 8 });
