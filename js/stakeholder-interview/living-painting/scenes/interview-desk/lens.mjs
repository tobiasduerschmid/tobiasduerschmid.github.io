/** How water on the glass bends the view of the city. Needs `CITY`. */
export const LENS = `
const vec3 SKY = vec3(.72, .81, .92);     // the bright sky above the painted view
/* The left pane and the near end of the right one are out of focus. */
float unfocus(float x) { return x < 2700. ? 1. : 1. - smoothstep(2900., 3330., x); }
/*
 * A drop is a small wide lens that turns the view upside down: dark ground above, bright sky below, and the lamp
 * beside it on the other side. \`slope\` says where in the drop we look, from -1 to 1 each way.
 */
vec3 throughWater(vec2 p, vec2 slope, float blur) {
  vec2 seen = vec2(clamp(p.x - slope.x * 130., 1980., 3820.), mix(400., 25., smoothstep(-.75, .55, slope.y)));
  vec3 light = textureLod(uCity, boxed(seen, CITY_BOX), blur).rgb;
  // A lamp is far brighter than paint can show, so even a small picture of it glows.
  return light + max(0., light.r - light.b - .04) * vec3(1.5, .8, .2);
}
/* In focus the rim is dark above and lit from below, and the sky glints in the upper left. */
vec3 sharpDrop(vec2 p, vec2 d) {
  float reach = length(d);
  vec3 light = throughWater(p, d, 4.);
  light = mix(light * (1. - .3 * smoothstep(.2, -.8, d.y)), SKY, .7 * smoothstep(-.05, .6, d.y));
  light *= 1. - .55 * smoothstep(.55, 1., reach) * (.75 - .25 * d.y);
  return mix(light, vec3(.86, .92, 1.), .5 - .5 * smoothstep(.12, .34, length(d - vec2(-.24, -.3))));
}
/* Out of focus a drop spreads into a soft disc of the same light, and the view behind it shows through. */
vec3 softDrop(vec2 p, vec2 d, vec3 behind) {
  vec3 light = throughWater(p, d * .8, 5.);
  light = mix(light, max(light, vec3(.6, .75, .93)), .42 + .4 * smoothstep(-.8, .6, d.y));
  return mix(behind, light, .86);
}
vec3 drop(vec2 p, vec2 d, vec3 behind, float vague) {
  // In front of a lamp its light comes straight through.
  float lit = .85 * smoothstep(.06, .3, behind.r - behind.b);
  return mix(mix(sharpDrop(p, d), softDrop(p, d, behind), vague), behind * (1.06 + .1 * d.y), lit);
}
/* How far a drop melts into its disc: with the lens, or when it is smaller than the screen can show. */
float melted(vec2 p, float radius) { return max(unfocus(p.x), smoothstep(.45, 1.3, uPixel / radius)); }
`;
