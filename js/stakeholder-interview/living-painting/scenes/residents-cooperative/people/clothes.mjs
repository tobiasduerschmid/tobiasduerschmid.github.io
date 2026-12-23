/**
 * What people wear, as pieces of shader. Seams, pockets and wear lie at fixed places on a figure as it was sculpted, so
 * they go along with every fold. In each piece colour is changed by `tone`, and `rise` is the height of small forms in
 * metres. A piece also knows the hair of who wears it.
 */

const vec3 = values => `vec3(${values.map(value => value.toFixed(4)).join(', ')})`;
const long = (a, b) => Math.hypot(...a.at.map((value, i) => value - b.at[i])).toFixed(4);

/** Names for the joints and bones of a rest pose, for the shaders below. */
const sewnTo = rest => ({
  joint: name => vec3(rest[name].at), axis: (name, i) => vec3(rest[name].axes[i]), thigh: long(rest.thighR, rest.shinR), arm: long(rest.upperR, rest.foreR),
});

/** Where a point of the trousers lies on its leg: metres round from the outer seam, down from the hip, and whether behind. */
const ON_LEG = ({joint, axis, thigh}) => `
vec3 onLeg(vec3 p) {
  float side = p.x < 0. ? -1. : 1.; p.x = abs(p.x);
  vec3 hip = ${joint('thighR')}, knee = ${joint('shinR')};
  float below = clamp(-dot(p - hip, ${axis('thighR', 2)}), -.25, 1.);
  float shin = clamp(-dot(p - knee, ${axis('shinR', 2)}), 0., .4);
  vec3 centre = shin > 0. ? knee - ${axis('shinR', 2)} * shin : hip - ${axis('thighR', 2)} * max(below, 0.);
  vec3 out_ = p - centre;
  return vec3(out_.z, shin > 0. ? ${thigh} + shin : below, side * step(0., out_.x));
}
/* The painter's folds on a leg. One panel in front and one behind, from the outer seam to the inner one; the left leg wears them the other way round. */
float drawnLeg(vec3 p, float down) {
  vec3 q = vec3(abs(p.x), p.yz);
  vec2 around = down < ${thigh} ? roundLimb(q, ${joint('thighR')}, ${axis('thighR', 2)}, ${axis('thighR', 0)}) : roundLimb(q, ${joint('shinR')}, ${axis('shinR', 2)}, ${axis('shinR', 0)}) + vec2(0., ${thigh});
  float fromSeam = abs(around.x - 1.5708);
  fromSeam = min(fromSeam, 6.2832 - fromSeam);
  bool behind_ = abs(around.x) > 1.5708;
  float across = p.x > 0. ? fromSeam / 3.1416 : 1. - fromSeam / 3.1416;
  return painted(vec2(behind_ ? across : 1. - across, (around.y + .1) * (behind_ ? 1.14 : 1.05)), 0, .55);
}`;

/** The overalls of the men with the trolleys: pockets for tools, strong knees, a yoke with stitching. */
export function workwear(rest) {
  const sewn = sewnTo(rest), {joint, axis, arm} = sewn;
  return `${ON_LEG(sewn)}
/* Colour is changed by 'tone', and 'rise' is the height of small forms in metres. */
void trousers(vec3 p, inout vec3 tone, inout float rise) {
  vec3 leg = onLeg(p);
  float down = leg.y;
  float outer = line(leg.x + .004, .0035) * abs(leg.z), below = smoothstep(-.02, .06, down);
  rise -= .0012 * outer; tone *= 1. - .2 * outer;
  tone *= 1. - .16 * line(leg.x - .007, .002) * abs(leg.z) * stitches(down);
  // The seam up the back, and the fly.
  float middle = line(p.x, .0038) * (1. - smoothstep(.06, .14, down));
  rise -= .0016 * middle; tone *= 1. - .24 * middle;
  if (p.z < 0.) {
    // Back pockets: the right one with a zip, the left one with a flap.
    vec2 at = vec2(abs(p.x) - .088, p.y - .905);
    float pocket = patchOf(at, vec2(.054, .064), .012);
    float edge = line(pocket, .0032);
    tone *= 1. - .17 * edge; tone *= 1. - .2 * line(pocket + .008, .002) * stitches(at.y + at.x);
    rise += .0013 * smoothstep(.003, -.003, pocket);
    float mouth = line(at.y - .05, .0035) * smoothstep(.052, .046, abs(at.x));
    tone *= p.x > 0. ? mix(vec3(1.), vec3(2.1, 1.75, 1.1), .55 * mouth * stitches(at.x * 1.4)) : vec3(1. - .4 * mouth);
    rise -= .0015 * mouth;
  }
  // A pocket on the outside of each thigh.
  vec2 thigh = vec2(leg.x + .004, down - .255);
  float cargo = max(patchOf(thigh, vec2(.062, .078), .01), .02 - abs(leg.z));
  tone *= 1. - .17 * line(cargo, .0036); rise += .0022 * smoothstep(.004, -.004, cargo);
  float flap = line(thigh.y + .048, .0032) * step(cargo, 0.);
  tone *= 1. - .18 * flap; rise -= .002 * flap;
  // Reinforced knees, worn a little paler.
  float knee = max(patchOf(vec2(length(vec2(leg.x - .09, 0.)) - .04, down - .42), vec2(.09, .1), .02), -leg.x + .012);
  tone *= 1. - .1 * line(knee, .004); tone *= 1. + .1 * smoothstep(.02, -.05, knee);
  // Small creases where the cloth is always bent.
  tone *= mix(1., drawnLeg(p, down), .6 * smoothstep(-.1, .06, down));
  float creased = smoothstep(.33, .42, down) * (1. - smoothstep(.46, .56, down)) + .8 * smoothstep(.55, .66, down);
  rise += .0032 * creased * (ridges(vec2(p.x * 13. + p.z * 8. + p.y * 9., p.y * 27. - p.x * 6.)) - .5);
  tone *= 1. - .12 * smoothstep(.56, .68, down);
}

void jacket(vec3 p, inout vec3 tone, inout float rise) {
  vec3 chest = p - ${joint('chest')};
  vec3 at = vec3(chest.x, dot(chest, ${axis('chest', 2)}), dot(chest, ${axis('chest', 0)}));
  float arm = abs(at.x) - .165 + .25 * max(0., .2 - at.y);
  // Armholes, the yoke across the shoulders, and the pleat below it.
  float hole = line(arm, .0038) * smoothstep(.08, .13, at.y);
  tone *= 1. - .2 * hole; rise -= .0016 * hole;
  if (at.z < 0.) {
    float inside = smoothstep(.0, -.006, arm);
    float yoke = at.y - .205 - .012 * cos(at.x * 16.);
    tone *= 1. - .2 * line(yoke, .0036) * inside; tone *= 1. - .16 * line(yoke - .008, .002) * inside * stitches(at.x);
    rise += .0016 * smoothstep(-.003, .003, yoke) * inside;
    float pleat = line(at.x, .0034) * step(yoke, 0.);
    tone *= 1. - .17 * pleat; rise -= .0016 * pleat;
  } else {
    float front = line(at.x - .012, .0034);
    tone *= 1. - .3 * front; rise -= .0012 * front;
    vec2 pocket = vec2(abs(at.x) - .082, at.y - .15);
    float edge = patchOf(pocket, vec2(.05, .055), .01);
    tone *= 1. - .26 * line(edge, .003); rise += .0014 * smoothstep(.003, -.003, edge);
  }
  vec3 q = vec3(abs(p.x), p.yz);
  float sleeve = smoothstep(-.004, .01, arm);
  vec2 upper = roundLimb(q, ${joint('upperR')}, ${axis('upperR', 2)}, ${axis('upperR', 0)}), fore = roundLimb(q, ${joint('foreR')}, ${axis('foreR', 2)}, ${axis('foreR', 0)});
  // The seam of the sleeve runs under the arm.
  vec2 roundArm = mix(upper, fore + vec2(0., ${arm}), smoothstep(-.02, .06, fore.y) * step(.18, p.z));
  float drawnArm = painted(vec2(fract(roundArm.x / 6.2832 + .75), .98 - roundArm.y * 1.75), 1, .4);
  float drawnBack = painted(vec2(.5 + at.x * (at.z > 0. ? -2.5 : 2.5), .93 - (at.y + .1) * 2.35), 1, .55);
  tone *= mix(drawnBack, drawnArm, sleeve);
  // Creases inside the elbow and under the arm.
  vec3 elbow = vec3(abs(p.x), p.yz) - ${joint('foreR')};
  float bent = 1. - smoothstep(.03, .13, length(elbow));
  float low = 1. - smoothstep(-.1, .02, at.y);
  rise += (.0036 * bent + .0026 * low * step(abs(at.x), .2)) * (ridges(vec2(p.x * 26., p.y * 22. + p.z * 34.)) - .5);
}

void hair(vec3 p, inout vec3 colour, inout float rise, inout float gloss) {
  // Short strands that run down and to the back.
  float strand = noise(vec2(atan(p.x, -p.z) * 62., p.y * 60.)) + .6 * noise(vec2(atan(p.x, -p.z) * 150., p.y * 110.));
  colour = vec3(.0125, .0075, .0055) * (.55 + .8 * strand); rise = .0011 * strand; gloss = .22;
  // Cut shorter and shorter towards the neck, until the skin shows.
  float cut = smoothstep(-.012, .026, p.y - .007 * strand) + smoothstep(-.05, -.02, p.z);
  colour = mix(uSkin * .62, colour, clamp(cut, 0., 1.)); gloss *= clamp(cut, .4, 1.);
}
`;
}

/** The overalls of the woman at the board: soft cloth, drawn together at a belt of its own and above her boots. */
export function boilersuit(rest) {
  const sewn = sewnTo(rest), {joint, axis, thigh, arm} = sewn;
  return `${ON_LEG(sewn)}

/* Cloth that is drawn together: creases that run away from a seam and fade. 'round_' counts them, 'off' is the distance in metres. */
float gathered(float round_, float off, float long_, float seed) {
  float at = round_ + 1.1 * (noise(vec2(round_ * .37 + seed, off * 11. + seed)) - .5);
  float reach = long_ * (.35 + 1.1 * noise(vec2(round_ * .53 + seed, 4.)));
  return (2. * noise(vec2(at, seed * 7.)) - 1.) * exp(-pow(max(off, 0.) / reach, 1.4)) * smoothstep(-.002, .008, off);
}

void trousers(vec3 p, inout vec3 tone, inout float rise) {
  vec3 leg = onLeg(p);
  float down = leg.y, fromBelt = -dot(p - ${joint('belly')}, ${axis('belly', 2)}) + .112;
  // Seams on the outside of each leg and up the back.
  float outer = line(leg.x + .004, .003) * abs(leg.z) * smoothstep(.0, .03, fromBelt);
  rise -= .0012 * outer; tone *= 1. - .22 * outer; tone *= 1. + .1 * line(leg.x - .004, .003) * abs(leg.z);
  float middle = line(p.x + .002 * sin(p.y * 40.), .0048) * (1. - smoothstep(.07, .16, down));
  rise -= .0012 * middle; tone *= 1. - .22 * middle;
  if (p.z < ${joint('pelvis')}.z) {
    // Behind on the right a pocket with a zip, on the left a patched one that sits further out.
    float leans = p.x > 0. ? .06 : -.2;
    vec2 at = p.x > 0. ? vec2(p.x - .078, fromBelt - .135) : vec2(-p.x - .1, fromBelt - .115);
    at.x += leans * at.y;
    float pocket = patchOf(at, p.x > 0. ? vec2(.054, .058) : vec2(.042, .06), .008), edge = line(pocket, .0026);
    tone *= 1. - .2 * edge * (p.x > 0. && at.y < -.05 ? .2 : 1.); rise += .0011 * smoothstep(.003, -.003, pocket);
    float mouth = line(at.y + (p.x > 0. ? .05 : .048), .0032) * smoothstep(.052, .046, abs(at.x)) * step(pocket, .004);
    tone *= p.x > 0. ? mix(vec3(1.), vec3(.42, .36, .34), mouth * (.6 + .4 * stitches(at.x * 1.6))) : vec3(1. - .5 * mouth);
    rise -= .0016 * mouth;
  }
  // The opening of a pocket at each hip runs from the belt to the seam.
  float hip = line(leg.x + .046 - .3 * max(0., fromBelt - .03) - 1.2 * pow(max(0., fromBelt - .08), 2.) * 4., .0028) * step(.02, fromBelt) * step(fromBelt, .17) * abs(leg.z);
  tone *= 1. - .34 * hip; rise -= .0018 * hip;
  tone *= mix(1., drawnLeg(p, down), .4 * smoothstep(-.06, .1, down));
  // Drawn together under the belt, and in the hem above the boots.
  float round_ = atan(p.x, p.z - ${joint('belly')}.z) * 10.5;
  float pulled = gathered(round_ * .46, fromBelt - .012, .06, 2.) + .35 * gathered(round_ * 1., fromBelt - .012, .03, 7.);
  rise += .0042 * pulled; tone *= 1. + .2 * pulled;
  vec3 q = vec3(abs(p.x), p.yz);
  float toHem = dot(q - ${joint('shinR')}, ${axis('shinR', 2)}) + .3, aroundLeg = roundLimb(q, ${joint('shinR')}, ${axis('shinR', 2)}, ${axis('shinR', 0)}).x * 4.6;
  float hem = gathered(aroundLeg + step(0., p.x) * 5., toHem, .045, 1.) + .5 * gathered(aroundLeg * 2.1, toHem, .025, 5.);
  rise += .005 * hem; tone *= (1. + .3 * hem) * (1. - .3 * smoothstep(.02, -.005, toHem));
  // Small creases behind the knee.
  float knee = exp(-pow((down - ${thigh} - .01) / .06, 2.)) * smoothstep(.02, -.03, p.z - ${joint('shinR')}.z);
  rise += .003 * knee * (ridges(vec2(p.x * 12., p.y * 34.)) - .5);
}

void jacket(vec3 p, inout vec3 tone, inout float rise) {
  vec3 chest = p - ${joint('chest')};
  vec3 at = vec3(chest.x, dot(chest, ${axis('chest', 2)}), dot(chest, ${axis('chest', 0)}));
  float arm = abs(at.x) - .147 + .2 * max(0., .19 - at.y);
  float hole = line(arm, .0046) * smoothstep(.06, .12, at.y);
  tone *= 1. - .2 * hole; rise -= .0014 * hole;
  float inside = smoothstep(.0, -.006, arm), fromBelt = at.y + .012;
  if (at.z < 0.) {
    // The yoke hangs between the shoulders in a wide curve; below it runs the seam of the back.
    float yoke = at.y - .182 - 2.4 * at.x * at.x;
    tone *= 1. - .2 * line(yoke, .0044) * inside; tone *= 1. + .1 * line(yoke - .007, .005) * inside; rise += .0012 * smoothstep(-.005, .005, yoke) * inside;
    float middle = line(at.x + .001 * sin(at.y * 50.), .004) * step(yoke, 0.);
    tone *= 1. - .18 * middle; rise -= .001 * middle;
  } else {
    float front = line(at.x - .01, .003);
    tone *= 1. - .3 * front; rise -= .0012 * front;
    float edge = patchOf(vec2(abs(at.x) - .072, at.y - .13), vec2(.043, .05), .01);
    tone *= 1. - .24 * line(edge, .003); rise += .0013 * smoothstep(.003, -.003, edge);
  }
  // It falls over the belt and is drawn together there.
  float round_ = atan(at.x, at.z) * 10.;
  float pulled = gathered(round_ * .42, fromBelt, .05, 3.) + .35 * gathered(round_ * .9, fromBelt, .025, 8.);
  rise += .0034 * pulled * inside; tone *= 1. + .16 * pulled * inside;
  vec3 q = vec3(abs(p.x), p.yz);
  vec2 upper = roundLimb(q, ${joint('upperR')}, ${axis('upperR', 2)}, ${axis('upperR', 0)}), fore = roundLimb(q, ${joint('foreR')}, ${axis('foreR', 2)}, ${axis('foreR', 0)});
  vec2 roundArm = mix(upper, fore + vec2(0., ${arm}), smoothstep(-.02, .03, fore.y));
  float drawnArm = painted(vec2(fract(roundArm.x / 6.2832 + .75), .98 - roundArm.y * 1.75), 1, .35);
  float drawnBack = painted(vec2(.5 + at.x * (at.z > 0. ? -2.9 : 2.9), .93 - (at.y + .04) * 2.6), 1, .35);
  tone *= mix(drawnBack, drawnArm, smoothstep(-.004, .01, arm));
  // Creases inside the elbow, and where the sleeve is pushed up.
  float bent = 1. - smoothstep(.02, .12, abs(fore.y)), pushed = smoothstep(.08, .16, fore.y);
  rise += (.0034 * bent + .003 * pushed) * smoothstep(0., .03, arm) * (ridges(vec2(roundArm.x * 1.6 + 3., roundArm.y * 46.)) - .5);
}

/* Combed back to the bun: every strand runs towards it. In the bun they wind around. */
void hair(vec3 p, inout vec3 colour, inout float rise, inout float gloss) {
  vec3 from = p - vec3(-.0128, .0774, -.13);
  float knot = smoothstep(.078, .062, length(from * vec3(1., 1., .8))) * smoothstep(-.09, -.104, p.z);
  float combed = atan(from.y, from.x), away = length(from), wound = length(from.xy) * 105. + combed * .9;
  // Locks are broad where the hair is long, so that strands keep their width on the way to the bun.
  float lock = mix(noise(vec2(combed * 7. + away * 3., 1.5)), noise(vec2(wound * .5, 3.5)), knot), strand = mix(noise(vec2(combed * 24. - away * 9., 5.5)), noise(vec2(wound * 1.7, 7.5)), knot);
  colour = vec3(.0105, .0062, .0045) * (.45 + .55 * strand + .75 * lock); rise = .0005 * strand + .0016 * lock; gloss = .3;
  // Fine hair at the edges lets the skin through.
  float thin = smoothstep(.0, .012, p.y + .03) + step(p.z, -.03);
  colour = mix(uSkin * .35, colour, clamp(thin, 0., 1.));
}
`;
}
