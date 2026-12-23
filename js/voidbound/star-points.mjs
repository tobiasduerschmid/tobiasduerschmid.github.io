// A star in space is a point of constant light. The camera drifts, so its
// point lies now on a pixel, now between four of them. A spot narrower than
// this loses light between them and the star flickers. The screen adds up
// light, not the numbers of a picture, which makes a spot look a third
// narrower than it was drawn. SPOT is the radius at which the drawn number
// falls to half, in pixels.
export const starSpot = 1.7;

// Needs nothing. WIDTH is at least starSpot pixels, in the units of D.
export const starPoint = `
const float starSpot = ${starSpot};
float starPoint(vec2 d, float width) { return exp2(-dot(d,d)/(width*width)); }
`;
