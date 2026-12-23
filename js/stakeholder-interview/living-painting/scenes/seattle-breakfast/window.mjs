/** The part of the painting that lies behind the window: left, top, right, bottom in painting pixels. */
export const WINDOW = [620, 0, 3500, 1240];

/** The same box, for shaders. */
export const WINDOW_BOX = `const vec4 WINDOW = vec4(${WINDOW.join('., ')}.);\n`;
