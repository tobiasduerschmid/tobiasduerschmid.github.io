// What the light meets on a builder's face, as words of the skin's fragment shader (swimmer-skin.mjs): eyeballs, ears, lids and the golden lights on the cheeks.
import { look } from './builder-face.mjs';
import { browLine, mouthLine } from './builder-face-form.mjs';

export const facePlaces = /* glsl */`
varying vec4 vFace;       // 0 skin, 1 eyeball, 2 ear (see poseFace in builder-face-form.mjs)
varying vec4 vMouth;      // place on the snout, smile, opening
varying vec2 vSkew;       // how crooked the mouth is, and how deep inside it
varying vec3 vBrow, vBrowHow;  // where the skin lies before the eye now, and how the ridge over the eye stands
varying float vFaceDeep;  // how far the skin of the head lies behind the plane before the eye
varying vec3 vAcross, vHigh;   // two axes of the iris before the camera
varying vec3 vNose, vCrown;    // where the nose and the crown of this head point, before the camera
`;

// Golden lights on the cheek, like freckles: where they sit before the eye, in radii of the ball (towards the snout, towards the crown), how large and how bright. No row, no two alike.
const freckles = [[-.62,-1.30,.105,1], [-.10,-1.46,.080,.7], [-1.16,-1.02,.090,.85], [-1.02,-1.50,.070,.55], [-.44,-1.72,.085,.8], [.40,-1.52,.060,.5], [-1.56,-.64,.075,.75], [-1.52,-1.20,.055,.4],
  [.14,-1.88,.055,.45], [-1.80,-.12,.060,.6], [-.80,-2.00,.050,.35], [-1.92,-.72,.045,.35], [-1.68,.34,.045,.4], [.78,-1.30,.042,.35], [-1.30,-1.90,.040,.3]];
const eachFreckle = freckles.map(([x, y, wide, bright]) => { const f = v => v.toFixed(3); return `d = (at - vec2(${f(x)},${f(y)}))/${f(wide)}; r = dot(d, d); cheeks += ${f(bright)}*vec2(exp(-1.6*r), .16/(1. + .30*r)*exp(-.05*r));`; }).join('\n  ');

export const faceSkin = /* glsl */`
uniform vec4 faceLids, faceMood;
/** How brightly somebody shines in this mood, 1 at rest: joy and love wake every light, and joy lets them run; sorrow and fear dim them. */
float moodGlow(float time) {
  float lively = clamp(faceLids.z + faceMood.z, 0., 1.);
  float glow = 1. + .95*faceLids.z + .45*faceLids.y + .45*faceMood.x + .5*faceMood.z - .72*faceLids.w - .55*faceMood.y;
  return max(glow, .16)*(1. + .28*lively*sin(5.6*time) + .16*faceMood.x*sin(1.9*time) + .22*faceMood.y*sin(19.*time)*sin(3.1*time));
}
// How the skin of the head shines and shows a feeling does not depend on how large the head is.
const float LOOK_ = ${(look && Math.max(look, .65)).toFixed(4)};
#ifdef USE_INSTANCING_SCHOOL
  const float irisGold = 0., BROW_LIGHT = .22, IRIS_LIGHT = .30;
  // So small, eyes and brows are one spot of light. It has the colour of the eyes.
  #define BROW_COLOUR (irisOf(body.w)*1.15)
#else
  uniform float irisGold;
  const float BROW_LIGHT = 1., IRIS_LIGHT = 1.;
  #define BROW_COLOUR vec3(.20,1.,.86)
#endif
/** The astronomer's yellow irises go with the three spots, even in reflections and archive photographs. */
vec3 irisOf(float n) {
  #ifdef MARKED
  return vec3(1.30,.99,.018);
  #elif defined(IRIS_TINT)
  return IRIS_TINT;
  #else
  // Numbers of neighbours in a crowd differ by 7, 23 or 29, so this goes evenly round the six.
  float lot = mod(floor(n + .5)*7. + 3., 6.) + .5, shade = .82 + .36*fract(sin(n*17.93)*5731.7);
  vec3 tint = lot < 1. ? vec3(.010,.520,.430) : lot < 2. ? vec3(.045,.500,.060) : lot < 3. ? vec3(.012,.105,.360) : lot < 4. ? vec3(.230,.060,.480) : lot < 5. ? vec3(.130,.260,.400) : vec3(.150,.052,.030);
  return mix(tint*shade, vec3(1.,.37,.016), irisGold);
  #endif
}
/** A direction, or nothing at all where there is none: only the skin of the head knows its nose and its crown. */
vec3 safely(vec3 v) { return v*inversesqrt(max(dot(v, v), 1e-10)); }
/** Whether the lens sees this head as a face: 1 from in front and from the side, 0 from behind and from above its back. There the ridges lie below the eyes in the picture, and their lights would read as a mouth. */
float seenAsFace() {
  vec3 to = safely(vViewPosition), nose = safely(vNose), crown = safely(vCrown);
  float ahead = dot(to, nose), over = dot(to, crown), aside = sqrt(max(1. - ahead*ahead - over*over, 0.));
  return smoothstep(-.05, .45, ahead + .75*aside - .35*max(over, 0.));
}
/** The ridges stand towards the crown and the nape. Where that is down in the picture they stay dark, too, for the same reason. */
float browsAbove() {
  vec3 to = safely(vViewPosition), up_ = safely(vec3(0.,1.,0.) - to*to.y);
  return smoothstep(.0, .40, dot(safely(.80*safely(vCrown) - .60*safely(vNose)), up_));
}
/** Lets the light in: a clear cornea, water behind it, and a hollow iris a third of a radius further in. */
vec3 readEye(vec3 eye, vec3 n) {
  vec3 across = safely(vAcross), up = safely(vHigh - across*dot(vHigh, across)), axis = cross(across, up), v = -normalize(eye);
  vec3 at = vec3(vFace.yz, 0.);
  at.z = sqrt(max(1. - dot(at.xy, at.xy), 0.));
  if (dot(n, axis) < 0.) at.z = -at.z;
  vec3 from = vec3(dot(v, across), dot(v, up), max(dot(v, axis), .05)), into = refract(-normalize(from), at, .80);
  const float WIDE = .80, FLOOR = .54;                       // radius of the iris, and how far before the middle of the ball it lies
  vec2 seen = at.xy + into.xy*max(at.z - FLOOR, 0.)/max(-into.z, .15);
  float r = length(seen)/WIDE, turn = atan(seen.y, seen.x), px = fwidth(at.x) + fwidth(at.y);
  float pupil = .44 + .14*faceLids.y - .02*faceLids.z + .07*faceLids.w + .12*faceMood.x - .16*faceMood.y + .012*sin(1.3*vWake.x);
  float inside = 1. - smoothstep(1. - .06 - px, 1. + .04 + px, r), hole = 1. - smoothstep(pupil - .022 - px, pupil + .022 + px, r);
  // Threads run from the pupil outwards; round the pupil they are lighter, at the rim nearly black.
  float threads = .5 + .5*sin(turn*37. + 3.*sin(turn*5.) + 7.*r), fine_ = .5 + .5*sin(turn*83. + 9.*r + 2.*sin(turn*11.));
  float ring = smoothstep(pupil, pupil + .12, r)*(1. - smoothstep(.60, 1., r)), rim = smoothstep(.86, .99, r);
  vec3 tint = irisOf(body.w), iris = mix(tint*.36, tint, ring*(.45 + .35*threads + .30*fine_));
  iris = mix(iris, mix(tint*1.15 + .10, vec3(1.,.22,.012), irisGold), .55*ring*(1. - smoothstep(pupil + .05, pupil + .26, r)));
  // A bright ring round the threads: it is what one still sees of an eye from far away.
  iris += mix(tint*.42, vec3(1.,.47,.050), irisGold)*exp(-pow((r - .76)/.11, 2.));
  iris = mix(iris, vec3(.002,.012,.018), rim);
  iris = mix(iris, vec3(.0008,.0022,.0030), hole);
  // The white of the eye is not white: slate blue, with a pale line where the iris ends, so that one reads where it looks.
  vec3 white = mix(vec3(.006,.016,.024), vec3(.055,.105,.115), smoothfall(1.02, 1.22, r));
  // So that a small eye, or one seen from behind, is no black ball: its whole rim keeps a breath of the colour of its iris.
  // Whoever sees the face sees where it looks, and for that the rest of the ball has to stay dark.
  float behind_ = 1. - seenAsFace();
  white = mix(white, tint*.30 + vec3(.004,.010,.014), .75*behind_);
  // Under the lid it is dark.
  float shade = smoothstep(-.02, .34, vFace.w);
  // Whoever looks away from us shows us the dark round of its eyes, not their colour.
  float toUs = mix(.80, 1., seenAsFace());
  // Seen from far aside the bowl of the iris hides its own ground.
  float aslant = smoothstep(.16, .68, from.z);
  skin.colour = mix(white, iris, inside)*mix(mix(.16, .30, behind_), 1., shade)*mix(mix(.10, .45, behind_), 1., aslant)*toUs;
  skin.eye = 1.;
  // The far side of the iris catches what falls in through the cornea.
  skin.bowl = normalize(across*seen.x + up*seen.y - axis*.35);
  skin.iris = tint*.15*inside*(1. - hole)*(.4 + .6*threads)*shade*aslant*toUs;
  // Where a lamp has to stand to be mirrored here. A lamp is no point, so its picture has a size.
  skin.mirror = reflect(-v, n);
  // A glint is small, however small the eye: it never fills the iris.
  skin.sharp = max(.980 - .9*length(fwidth(n)), .972);
  // The mirror behind the retina returns some light even in the dark.
  float small_ = clamp(px*5., 0., 1.);
  #ifdef MARKED
  float returned = mix(.28, .42, small_*small_);
  #else
  float returned = mix(.02, .05*IRIS_LIGHT, small_*small_);
  #endif
  skin.glow = iris*returned*inside*mix(shade, 1., .5*small_)*mix(aslant, 1., small_)*(1. - hole)*toUs;
  // The pale water above is mirrored on every wet eye, a little higher than where one looks from.
  vec3 above = normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz + .80*v);
  // How bright that water is, the light of the scene says (eyeGlints).
  skin.above = mix(.8, .15, small_)*smoothstep(.30, .66, dot(v, n))*smoothstep(.989 - .012*small_, .996, dot(reflect(-v, n), above))*smoothstep(-.02, .10, vFace.w);
  skin.through = vec3(0.);
  skin.deep = .05;
  skin.rough = .06;
  skin.open = mix(.25, 1., shade);
  skin.reflection = vec3(.030,.034,.036);
  skin.gloss = 0.;      // what a wet eye mirrors is worked out in eyeLight and eyeGlints
  return n;
}

/** An ear is a small wing: thick and dark at the root, a clear frilled skin between ribs at the rim. */
vec3 readEar(vec3 eye, vec3 n) {
  float u = clamp(vFace.y, 0., 1.), v = vFace.z, along = smoothstep(.04, .46, u), towards = max(abs(dot(n, normalize(eye))), .05);
  float px = fwidth(v*15.) + 1e-4, soft = clamp(1.4 - 2.*px, 0., 1.);
  // Ribs that part in two on their way out.
  float ribs = abs(fract(v*8.5 + .10*sin(5.*u + 4.*v)) - .5)*2., small = abs(fract(v*25.5 + .16*sin(7.*u + 9.*v)) - .5)*2.;
  float rib = smoothstep(.72, .97, ribs)*(1. - .4*u)*soft, thread = smoothstep(.55, 1., small)*smoothstep(.25, .6, u)*clamp(1.5 - 5.*px, 0., 1.);
  vec3 grain = texture2D(fine, vec2(v*2.1 + body.w*.37, u*2.6)).xyz, spots_ = texture2D(fine, vec2(u*.9, v*.8 + body.w*.21)).xyz;
  float mm = mix(26., 5.0, smoothstep(.02, .75, u)) + 1.6*(spots_.y - .5);
  vec3 way = (max(mm, .7)*FLESH*body.x + (.50*rib + .22*thread)*GRISTLE + .12*INK*(1. - along))/max(towards, .34);
  way += (.55*INK + 6.*FLESH)*smoothfall(.35, .95, u);
  skin.through = exp(-way)*.46*along;
  // Its stalk is a hand's breadth of soft skin in the blue of the head: light from behind fills it, and it is never a black stick.
  skin.through += (1. - along)*vec3(.016,.040,.100)*(.7 + .5*grain.z);
  skin.nape = 1. - along;
  vec3 root = mix(vec3(.012,.036,.070), vec3(.036,.070,.105), .35 + .5*grain.z), web = mix(mix(vec3(.010,.032,.066), vec3(.026,.036,.080), smoothstep(.28, .62, u + .12*(spots_.x - .5))), vec3(.072,.044,.058), smoothstep(.62, 1., u + .12*(spots_.x - .5)));
  skin.colour = mix(root, web, along)*(1. - .45*rib - .20*thread)*(.72 + .5*grain.z);
  // The ears of a Listener are gold: clear between seventeen strong rays, with a line of light along each and a lamp at its end.
  float golden = clamp(vFace.w - 1., 0., 1.);
  if (golden > 0.) {
    float ray = v*8.5, off_ = abs(fract(ray) - .5), line = exp(-off_*off_/(.0030 + .25*px*px)), pale = smoothstep(.16, .80, u);
    vec3 amber = mix(vec3(.018,.050,.080), mix(vec3(.21,.055,.050), vec3(.20,.105,.042), smoothstep(.35, .95, u)), pale);
    skin.colour = mix(skin.colour, amber*(.55 + .7*grain.z)*(1. - .72*line)*(1. - .28*thread), golden);
    skin.through = mix(skin.through, mix(vec3(.17,.060,.060), vec3(.185,.105,.050), smoothstep(.30, 1., u))*pale*(1. - .55*line)*(1. - .45*thread)*(.35 + .75*spots_.x)*(.55 + .45*towards), golden);
  }
  // Its rim holds a little light of its own, like the rims of the wings before a lamp.
  float rim = smoothstep(.70, .98, max(u, .55 + .43*v*v*smoothstep(.1, .5, u)));
  skin.glow = vec3(.30,.115,.050)*(.20*along + .85*rim*rim)*(.45 + .55*(1. - rib))*(.35 + .65*moodGlow(vWake.x))*.12;
  vec2 cell = vec2(u*9., v*11.), id = floor(cell + .5), off = cell - id - .5*(vec2(fract(sin(dot(id, vec2(12.99,78.23)))*43758.5), fract(sin(dot(id, vec2(39.35,11.14)))*24634.6)) - .5);
  float lit = step(.66, fract(sin(dot(id, vec2(27.17,61.7)))*9137.3))*smoothstep(.1, .3, u)*(1. - smoothstep(.85, .95, u));
  if (golden > 0.) {
    float to_ = abs(fract(v*8.5) - .5), line = exp(-to_*to_/(.0030 + .25*px*px)), pale = smoothstep(.16, .80, u), lamp_ = exp(-pow((u - .90)/.030, 2.) - pow(to_/.13, 2.));
    skin.glow += golden*(vec3(1.,.50,.12)*(.004*pale*pale + .06*line*pale*u + .10*rim*rim) + vec3(1.,.70,.34)*.20*lamp_)*mix(1., moodGlow(vWake.x), .6);
  }
  skin.glow += (1. - .8*golden)*vec3(.05,.75,.68)*lit*exp(-dot(off, off)*190.)*min(lampStrength, 1.6)*moodGlow(vWake.x);
  skin.deep = .001*mm;
  skin.gloss = .22;     // a thin soft skin, matt on both sides
  skin.fan = .16;       // so thin that close to a lamp it is soon as bright as it can be
  skin.rough = mix(.62, .72, along);
  skin.open = mix(.8, 1., along);
  skin.reflection = vec3(.006,.014,.020)*along*(1. - towards);
  return n;
}

${mouthLine}
${browLine}
/** The ridge over the eye: a pale crest with a row of lights on it, dark skin under it. The lights go with the ridge, not with the skin, as the colours of a cuttlefish do. */
void readBrow() {
  if (vBrow.z <= 0. || abs(vBrow.x) > 1.5) return;
  float d = vBrow.y - browAt(vBrow.x, vBrowHow), ends = vBrow.z*(1. - smoothstep(.80, 1.12, abs(vBrow.x))), px = fwidth(vBrow.x) + fwidth(vBrow.y);
  float crest = exp(-d*d/(.022 + .3*px*px)), below = exp(-pow((d + .24)/.17, 2.));
  // A fold of skin: pale where it stands up, a soft shadow under it.
  skin.colour *= 1. - .40*below*ends;
  float seen = seenAsFace()*mix(.06, 1., browsAbove());
  skin.colour += vec3(.014,.036,.045)*crest*ends*mix(.3, 1., seen);
  float bead = (vBrow.x + 1.)*3.5, at = (fract(bead) - .5)/3.5, size = .055 + .55*px;
  float lights = exp(-(at*at + d*d)/(size*size)), line = exp(-d*d/(size*size));
  skin.glow += seen*BROW_COLOUR*ends*(mix(lights, .55*line, smoothstep(.05, .16, px))*BROW_LIGHT*mix(.10, .24, smoothstep(.04, .14, px))*min(1., .25 + 2.*abs(vBrowHow.x) + 1.6*abs(vBrowHow.y - .04)) + .05*crest)*moodGlow(vWake.x);
}
/** The fold of the mouth: a soft dark line that ends softly, and a warm dark inside when it falls open. */
void readMouth() {
  vec2 at = vMouth.xy;
  if (abs(at.x) > .85 || at.y > .5) return;
  vec3 how = vec3(vMouth.zw, vSkew.x);
  float d = at.y - mouthAt(at.x, how), px = fwidth(at.y) + 1e-5, ends = 1. - smoothstep(MOUTH*(.66 - .16*max(how.x, 0.)), MOUTH*(1.04 - .22*max(how.x, 0.)), abs(at.x)), wide = .0135 + .8*px;
  float line = exp(-d*d/(wide*wide))*min(1., .0150/wide*1.2), shade = exp(-d*d/.0030);
  float inside = smoothstep(.22, .62, vSkew.y);
  skin.colour *= 1. - ends*(.92*line + .34*shade);
  skin.colour = mix(skin.colour, mix(vec3(.120,.040,.040), vec3(.006,.002,.003), smoothstep(.40, .92, vSkew.y + .06*step(0., d))), inside);      // rosy behind the lips, dark towards the throat
  skin.through *= 1. - inside; skin.reflection = mix(skin.reflection, vec3(-.013,-.017,-.023), inside); skin.open *= 1. - .85*inside;
  // The lower lip is a little lighter.
  skin.colour += vec3(.030,.034,.036)*ends*(1. - inside)*exp(-pow((d + .045)/.028, 2.));
  skin.rough = mix(skin.rough, .36, ends*shade);
  skin.rough = mix(skin.rough, .75, inside);
  skin.glow *= (1. - ends*line)*(1. - inside);
}

/** What the face adds to the skin of the head. AT is the place before the eye, in radii of the ball. */
void readCheek(vec2 at, float near) {
  if (vFace.w <= 0.) return;
  // The cheek bends away from the plane before the eye. Measured along the skin the lights stay round.
  // The lights stay where they are when the lids move, and only rise a little with a smile: stretched with the skin they would run into lines.
  at = vBrow.xy - vec2(0., .30*faceLids.z);
  float far = length(at);
  at *= sqrt(far*far + 1.1*vFaceDeep*vFaceDeep)/max(far, 1e-3);
  vec2 d, cheeks = vec2(0.);
  float r;
  ${eachFreckle}
  float gone = vFace.w;
  skin.glow *= mix(1., smoothstep(1.3, 3., far), gone);
  skin.glow += (vec3(1.,.50,.15)*cheeks.x*1.45 + vec3(1.,.38,.11)*cheeks.y*.36)*gone*(.62*moodGlow(vWake.x) + .15*wonderAt(vRest, vWake.y))*mix(.75, 1.15, clamp(.3*lampStrength, 0., 1.))*LOOK_;
  // A dark wet line where the lid ends.
  float up_ = vFace.z > 0. ? .90 : .78, line = pow(1. - smoothstep(.98, 1.42, length(vFace.yz/vec2(.93, up_))), 1.5);
  skin.colour *= 1. - .80*line*vFace.w;
  skin.through *= 1. - .95*line*vFace.w;
  skin.gloss *= 1. - line*vFace.w;
}
`;

/** Before each light of three.js: the lamp's picture on the wet cornea, and its light in the bowl of the iris. These words stand in the program once for every lamp of a scene, and the hall
 *  has so many that the graphics card's compiler gave up on longer ones. So all that does not depend on the lamp is worked out in readEye(). */
export const eyeLight = look ? /* glsl */`
  // The strongest lamp is mirrored in full, the others faintly: four equal lights in a row on an eye look like teeth.
  { float power = max(directLight.color.r, directLight.color.g), first = step(brightest, power); brightest = max(brightest, power);
    glints = glints*mix(1., .02, first) + directLight.color*(smoothstep(skin.sharp, .991, dot(skin.mirror, directLight.direction))*mix(.02, 1., first)); }
  { float bowl = saturate(-dot(skin.bowl, directLight.direction)); reflectedLight.directDiffuse += directLight.color*skin.iris*(bowl*bowl); }
` : '';
/** After all lights. However bright a lamp is, its picture on the eye is never brighter than this. */
export const eyeGlints = look ? /* glsl */`
  if (skin.eye > .5) { float most = max(max(glints.r, glints.g), max(glints.b, 1e-4)); reflectedLight.directSpecular += mix(glints/most, vec3(1.), .25)*min(5.*most, mix(3.2, 1.1, clamp(4.*length(fwidth(normal)), 0., 1.)))*skin.open*smoothstep(.30, .66, dot(normal, geometryViewDir));
    #if defined( RE_IndirectDiffuse )
      reflectedLight.indirectSpecular += skin.above*min(irradiance*.55, vec3(.8));
    #endif
  }
` : '';
