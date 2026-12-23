/** What the figures are made of, and how the light of the greenhouse falls on them. */

/** The shader for a figure in these `clothes`: a piece of shader that knows their seams, its hair and its face. */
export const lookOf = clothes => `
const int TROUSERS = 0, JACKET = 1, SKIN = 2, HAIR = 3, CAP = 4, BOOT = 5, SOLE = 6, LEATHER = 7, CUFF = 8, COLLAR = 9, STEEL = 10;
uniform vec3 uCloth, uCap, uBar, uSkin, uBoots;      // colours: overalls, cap, the bar he holds, skin, and boots
uniform vec3 uGlow;                      // the light that comes from behind and catches edges
uniform vec3 uLampFrom, uLamp, uOpenSky, uFloor;         // where the lamps are, and the light of lamps, sky and floor
uniform vec3 uEye;

uniform sampler2D uPeopleCloth;          // the painter's folds: on a leg, and on a back
/* Light and dark of one panel of painted cloth. Panels are cut like real ones and meet at the seams. */
float painted(vec2 at, int which, float strength) {
  vec2 seen = textureGrad(uPeopleCloth, clamp(at, .02, .98), dFdx(at) * .7, dFdy(at) * .7).rg * 255. / 128.;
  return pow(which == 0 ? seen.r : seen.g, 2.2 * strength);
}
float line(float away, float half_) { return exp(-away * away / (half_ * half_)); }
float ridges(vec2 p) { return 1. - abs(2. * noise(p) - 1.); }
/* Distance to the outline of a rounded box, negative inside. */
float patchOf(vec2 p, vec2 size, float corner) { vec2 q = abs(p) - size + corner; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - corner; }
float stitches(float along) { return smoothstep(.2, .45, abs(fract(along * 95.) - .5)); }

/* How far round a limb a point lies, in radians, and how far along it, in metres. */
vec2 roundLimb(vec3 p, vec3 from, vec3 along, vec3 ahead) {
  vec3 away = p - from;
  float far = -dot(away, along);
  away += along * far;
  return vec2(atan(dot(away, cross(along, ahead)), dot(away, ahead)), far);
}

${clothes}
/* Threads and wear, at the size they still show. */
void woven(vec3 p, inout vec3 tone, inout float rise) {
  vec2 a = vec2(p.x + p.z, p.y);
  float worn = noise(a * 9. + 3.) * .6 + noise(a * 23.) * .4, fine = noise(a * vec2(420., 160.)) + noise(a * vec2(170., 430.) + 9.);
  tone *= .8 + .4 * worn; tone *= .975 + .025 * fine;
  rise += .0016 * (.6 * noise(a * 15.) + .4 * noise(a * 34.) - .5) + .00004 * fine;
}

/* Brows, eyes and lips, on a head of the usual size. */
void face(vec3 p, inout vec3 colour) {
  if (p.z < .05 || p.y > .1 || p.y < -.06) return;
  float x = abs(p.x);
  float brow = smoothstep(.0044, .002, abs(p.y - .0705 - .004 * sin((x - .012) * 90.))) * smoothstep(.009, .015, x) * smoothstep(.046, .036, x);
  float open_ = .0044 * sqrt(max(0., 1. - pow((x - .0305) / .0128, 2.))), eye = smoothstep(.0012, -.0006, abs(p.y - .0505) - open_) * step(abs(x - .0305), .0128);
  float iris = smoothstep(.0052, .0044, length(vec2(x - .0305, p.y - .0507))), lash = smoothstep(.0021, .0008, abs(p.y - .0508 - open_)) * step(abs(x - .0305), .0135);
  float lips = smoothstep(.0088, .0062, abs(p.y + .0198)) * smoothstep(.0205, .0145, x), slit = smoothstep(.0013, .0005, abs(p.y + .0198)) * smoothstep(.0195, .017, x);
  colour = mix(colour, vec3(.02, .012, .009), .75 * brow);
  colour = mix(colour, mix(vec3(.5, .44, .4), vec3(.03, .016, .01), iris), .85 * eye);
  colour = mix(colour, vec3(.015, .01, .008), .9 * lash);
  colour = mix(colour, colour * vec3(1.02, .62, .6), .75 * lips);
  colour *= 1. - .7 * slit;
}

struct Stuff { vec3 colour; float rise; float gloss; float soft; };

Stuff stuffOf(int material, vec3 p) {
  Stuff s = Stuff(uCloth, 0., .05, 1.);
  vec3 tone = vec3(1.);
  if (material == STEEL) { s.colour = uBar; s.gloss = .3; }
  else if (material <= JACKET || material >= CUFF) {
    if (material == TROUSERS) trousers(p, tone, s.rise);
    if (material == JACKET) jacket(p, tone, s.rise);
    if (material == CUFF) { s.rise += .0016 * ridges(vec2(p.y * 130., atan(p.x, p.z) * 1.2)); tone *= 1.06; }
    if (material == COLLAR) { float edge = line(length(p.xz) - .092, .003); tone *= 1. - .14 * edge; }
    woven(p, tone, s.rise);
    s.colour = uCloth * tone;
  } else if (material == SKIN) {
    s.colour = uSkin * (.93 + .14 * fbm(p.xy * 60. + p.z * 40.));
    s.gloss = .16; s.soft = .6;
    s.rise = .0005 * (fbm(p.xy * 130. + p.z * 90.) - .5);
    face(p, s.colour);
  } else if (material == HAIR) {
    hair(p, s.colour, s.rise, s.gloss);
  } else if (material == CAP) {
    // Six panels that meet in the button, rows of stitching, and the eyelets.
    float around = atan(p.x, p.z), panel = abs(fract(around / 1.0472 + .5) - .5) * 1.0472 * length(p.xz);
    float dome = smoothstep(.084, .096, p.y) * step(p.z, .105);
    float seam = line(panel, .0022) * dome;
    tone *= 1. - .16 * seam; s.rise -= .0011 * seam; tone *= 1. - .1 * line(panel - .006, .0016) * dome;
    float eyelet = length(vec2(abs(fract(around / 1.0472) - .5) * 1.0472 * length(p.xz), p.y - .152));
    tone *= 1. - .4 * smoothstep(.0045, .003, eyelet) * dome;
    float brim = step(.1, p.z);
    tone *= 1. - .1 * brim * step(.5, fract(length(p.xz - vec2(0., .06)) * 150.));
    woven(p * 1.6, tone, s.rise);
    s.colour = uCap * tone * (.86 + .28 * fbm(p.xy * 22. + p.z * 17.)); s.gloss = .2;
  } else if (material == BOOT) {
    float worn = fbm(p.xy * 26. + p.z * 31.);
    s.colour = uBoots * (.62 + .8 * worn);
    s.colour = mix(s.colour, uBoots * vec3(2.4, 3.3, 4.6), .5 * smoothstep(.55, .8, worn) * smoothstep(.02, -.07, p.y));      // scuffed below
    // Creases where the ankle bends, laces over the instep, and the seams of toe cap and heel.
    float ankle = exp(-pow((p.y - .03 - .35 * p.z) / .07, 2.));
    // Leather folds across the ankle, a few deep ones.
    float creased = ankle * (2. * noise(vec2(p.x * 9. + p.z * 5., p.y * 58. + p.z * 24.)) - 1.);
    s.rise = .0011 * (worn - .5) + .0036 * creased; s.colour *= 1. + .3 * creased;
    float instep = smoothstep(.026, .02, abs(p.x)) * smoothstep(.02, .035, p.z + max(0., p.y) * .1) * smoothstep(.115, .1, p.z);
    float lace = instep * line(abs(fract((p.y - p.z * .55) * 62.) - .5) - .25, .09);
    s.colour = mix(s.colour, vec3(.05, .034, .022), .75 * lace); s.rise += .0022 * lace;
    float seam = line(p.z - .128 + .5 * abs(p.x), .0026) + line(p.z + .03 + .25 * p.y, .0026) * step(p.y, .03) + line(p.y - .094, .003);
    s.colour *= 1. - .45 * min(seam, 1.); s.rise -= .0011 * min(seam, 1.); s.gloss = .3;
  } else if (material == SOLE) {
    s.colour = vec3(.021, .0115, .0075); s.rise = .001 * step(.5, fract(p.z * 60.)); s.gloss = .05;
  } else {
    float worn = fbm(p.xy * 30. + p.z * 40.);
    s.colour = vec3(.135, .062, .018) * (.65 + .7 * worn); s.rise = .0008 * (worn - .5); s.gloss = .22;
  }
  return s;
}

/* Tilt a direction by the slope of small forms, seen from the screen. */
vec3 carved(vec3 n, vec3 p, float rise) {
  vec3 px = dFdx(p), py = dFdy(p);
  vec3 a = cross(py, n), b = cross(n, px);
  float whole = dot(px, a);
  vec3 tilt = sign(whole) * (dFdx(rise) * a + dFdy(rise) * b);
  return normalize(abs(whole) * n - tilt);
}

/* Light from the whole sky, from the lamps, back from the floor, and the low sun behind the beds, which only catches edges. */
const vec3 SUN = normalize(vec3(.46, .42, .74));
/* What falls on something white, without what depends on the eye. The lamps are to one side: that is what shows the folds. */
vec3 lightOn(vec3 n, float sky) {
  float up = .5 + .5 * n.y, open = sky * sky * (3. - 2. * sky);
  float side = .5 + .5 * dot(n, uLampFrom);
  return (uOpenSky * (.07 + .5 * up * up) + uLamp * 1.5 * pow(side, 3.4)) * mix(.1, 1., open) + uFloor * (1. - up) * (.35 + .65 * open);
}
/* 'smooth_' is the direction of the surface without its small forms: edges are where the figure ends, not where a crease turns away. */
vec3 litBy(Stuff s, vec3 n, vec3 smooth_, vec3 p, float sky) {
  vec3 eye = normalize(uEye - p);
  float up = .5 + .5 * n.y, facing = clamp(dot(smooth_, eye), 0., 1.);
  float open = sky * sky * (3. - 2. * sky);
  vec3 light = lightOn(n, sky);
  float edge = pow(1. - facing, 3.);
  float sun = max(0., dot(n, SUN)) * smoothstep(.25, .75, sky);
  // The painter's darks are deeper than light alone would leave them.
  light *= mix(1., clamp(pow(dot(light, vec3(.35, .5, .15)) / .72, .45), .45, 1.35), s.soft);
  // From behind and from the left the bright beds draw a thin line along him.
  float thin = pow(1. - facing, 5.) * smoothstep(-.35, .6, dot(smooth_, vec3(-.8, .5, .3)));
  light += uGlow * (1.5 * sun + edge * (.25 + .75 * up) * open * .9 + 7. * thin * open);
  vec3 half_ = normalize(eye + vec3(-.25, .93, -.2));
  float shine = pow(max(0., dot(n, half_)), mix(14., 42., s.gloss * 3.)) * s.gloss * open;
  return s.colour * light + vec3(.75, .8, .78) * shine * .16 + uGlow * (edge * up * .03 + thin * .55) * open;
}
`;
