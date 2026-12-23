/** What the wind does on the plain: the dust devil, sheets of running dust, and night haze at the foot of the cliffs. */
import {drift} from '../../motion.mjs';

export function setGroundUniforms(gl, uniforms, time) {
  // The dust devil wanders off to the left, not in a straight line.
  gl.uniform1f(uniforms.uWander, -1.5 * drift(time) + 13 * Math.sin(time * .31) - 5 * Math.sin(time * .83));
}

export const GROUND = `
uniform sampler2D uPlain;          // the plain behind the painted dust devil
uniform float uWander;
const vec4 DEVIL_BOX = vec4(2400., 470., 2660., 670.);
const vec2 DEVIL_FOOT = vec2(2493., 643.);

/* The middle of the painted column at each height, from the foot up. */
float devilColumn(float y) {
  const vec2 bends[8] = vec2[8](vec2(643., 2493.), vec2(620., 2498.), vec2(606., 2495.), vec2(591., 2487.), vec2(575., 2492.), vec2(555., 2503.), vec2(530., 2519.), vec2(480., 2523.));
  float x = bends[0].y;
  for (int i = 1; i < 8; i++) x = mix(x, bends[i].y, smoothstep(bends[i - 1].x, bends[i].x, y));
  return x;
}

vec3 withoutDevil(vec2 p, vec3 seen) { return mix(seen, plate(uPlain, p, DEVIL_BOX), within(p, DEVIL_BOX, 14.)); }

/* The dust the painting has here beyond the plain. */
vec3 devilDust(vec2 q) {
  float shown = within(q, DEVIL_BOX, 14.);
  return shown > 0. ? shown * (painting(q) - plate(uPlain, q, DEVIL_BOX)) : vec3(0.);
}

/* The same, averaged a little along the column, so ledges of the plain behind it leave no stripes in the moving dust. */
vec3 smoothDevilDust(vec2 q, float up) {
  float reach = 5. * smoothstep(.06, .22, up);
  vec3 dust = vec3(0.);
  for (int i = -2; i <= 2; i++) {
    float y = q.y + reach * float(i);
    dust += .2 * devilDust(vec2(q.x + devilColumn(y) - devilColumn(q.y), y));
  }
  return max(dust, 0.);
}

/* The painted dust devil, taken off the plain and set going: it wanders, writhes and spins. */
vec3 dustDevil(vec2 p, vec3 seen) {
  float settled = smoothstep(0., 1.5, uTime), up = clamp((DEVIL_FOOT.y - p.y) / 150., 0., 1.);
  float writhe = 9. * up * (sin(up * 4.4 - uTime * 1.45) - sin(up * 4.4)) + 3.5 * up * (sin(up * 8. - uTime * 2.3) - sin(up * 8.));
  vec2 q = p - vec2(writhe + uWander + 11. * up * sin(uTime * .37), 0.);
  if (within(q, DEVIL_BOX, 14.) <= 0.) return seen;
  float across = (q.x - devilColumn(q.y)) / (7. + 9. * up);
  float spin = sin(across * 1.7 + up * 17. - uTime * 6.2) - sin(across * 1.7 + up * 17.);
  float strength = 1. + settled * up * (.3 * spin + .25 * (noise(vec2(up * 6. - uTime * 1.4, 3.)) - .5));
  return seen + mix(devilDust(q), smoothDevilDust(q, up) * strength, settled);
}

/* What dust in the air looks like here: the light around it, warmed by the sun behind it. */
vec3 litDust(vec2 p, float across, float brightness) { return softPainting(p, across) * brightness + vec3(.17, .068, .03); }

/* Dust runs low over the plain in winding streamers, thin where the wind combs it and wider where it piles up. On the
   ground they are all alike, so far ones look small and slow. */
vec3 runningDust(vec2 p, vec3 seen, float open) {
  float near = max(p.y - HORIZON, 6.);
  vec2 ground = vec2((p.x - 2500.) / near + uTime * .26, log(near) * 7.);
  ground.y += .6 * noise(vec2(ground.x * 1.7 + uTime * .05, ground.y * .35));
  float gusts = smoothstep(.34, .66, noise(ground * vec2(.5, .3) + vec2(uTime * .04, 4.)));
  float reach = gusts * open * smoothstep(130., 280., near) * smoothstep(0., 2., uTime);
  if (reach <= 0.) return seen;
  float paths = noise(ground * vec2(.9, 1.1) + vec2(uTime * .06, 11.)), fine = noise(ground * vec2(3.4, 3.1) + 7.);
  // Gusts tear the streamers into wisps; whole ones would look like wires stretched over the plain.
  float streamer = pow(1. - abs(2. * paths - 1.), 3.) * smoothstep(.38, .75, fine) * 1.15;
  // The finest noise tears the edges of the wider sheets, or they would look like patches of lighter ground.
  float torn = smoothstep(.3, .6, noise(ground * vec2(6., 7.) + 3.));
  float sheet = smoothstep(.4, .85, .7 * paths + .4 * fine) * torn * .45;
  // The dust devil keeps the air around it to itself.
  reach *= 1. - exp(-pow((p.x - DEVIL_FOOT.x - uWander) / 90., 2.)) * smoothstep(690., 650., p.y);
  reach *= mix(.72, 1., smoothstep(690., 760., p.y));
  // Nearer the sill the averaged light would take in the window frame.
  vec3 lit = litDust(vec2(p.x, min(p.y, 785.)), 70., 1.3) + vec3(.06, .05, .03);
  return mix(seen, lit, reach * min(streamer + sheet, 1.) * .52);
}

/* Where the cliffs meet the plain, from left to right. */
float cliffFoot(float x) { return 704. - 78. * smoothstep(1500., 2150., x) + 6. * sin(x * .013); }

/* Banks of night haze lie at the foot of the cliffs and slide off to the left, with clear gaps between them. */
vec3 cliffHaze(vec2 p, vec3 seen) {
  float up = cliffFoot(p.x) - p.y;
  if (up < -14. || up > 90.) return seen;
  float along = p.x + uTime * 21.;
  float bank = smoothstep(.42, .72, noise(vec2(along / 230., 3.4 + uTime * .015)));
  float height = 26. + 52. * noise(vec2(along / 95., 8. + uTime * .06));
  float wisps = .65 + .7 * (noise(vec2(along / 60. + up * .03, up / 15. - uTime * .12)) - .3);
  float dense = bank * wisps * smoothstep(-14., 6., up) * smoothstep(height, height * .25, up) * smoothstep(940., 1100., p.x) * smoothstep(2330., 2150., p.x);
  return mix(seen, litDust(p, 160., 1.25), clamp(dense, 0., 1.) * .55 * smoothstep(0., 2.5, uTime));
}
`;
