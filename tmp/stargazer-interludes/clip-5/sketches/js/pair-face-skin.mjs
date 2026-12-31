// What the light meets on a builder's face, as words of the skin's fragment shader (js/pair-skin.mjs): eyeballs, ears, lids and the golden lights on the cheeks.
import { look } from './pair-face.mjs';
import { browLine, mouthLine } from './pair-face-form.mjs';

export const facePlaces = /* glsl */`
varying vec4 vFace;       // 0 skin, 1 eyeball, 2 ear (see poseFace in js/pair-face-form.mjs)
varying vec4 vMouth;      // place on the snout, smile, opening
varying vec2 vSkew;       // how crooked the mouth is, and how deep inside it
varying vec3 vBrow, vBrowHow;  // where the skin lies before the eye now, and how the ridge over the eye stands
varying float vFaceDeep;  // how far the skin of the head lies behind the plane before the eye
varying vec3 vAcross, vHigh;   // two axes of the iris before the camera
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
  const float irisGold = 0., BROW_LIGHT = .60, IRIS_LIGHT = 1.9;
  // So small, eyes and brows are one spot of light. It has the colour of the eyes.
  #define BROW_COLOUR (irisOf(body.w)*1.15)
#else
  uniform float irisGold;
  const float BROW_LIGHT = 1., IRIS_LIGHT = 1.;
  #define BROW_COLOUR vec3(.20,1.,.86)
#endif
/** The colour of the eyes of number N: teal, sea green, blue, violet, grey-blue or dark brown, no two quite alike. Never gold: only the three friends have that. */
vec3 irisOf(float n) {
  // Numbers of neighbours in a crowd differ by 7, 23 or 29, so this goes evenly round the six.
  float lot = mod(floor(n + .5)*7. + 3., 6.) + .5, shade = .82 + .36*fract(sin(n*17.93)*5731.7);
  vec3 tint = lot < 1. ? vec3(.010,.520,.430) : lot < 2. ? vec3(.045,.500,.060) : lot < 3. ? vec3(.006,.150,.800) : lot < 4. ? vec3(.330,.050,.760) : lot < 5. ? vec3(.130,.260,.400) : vec3(.150,.052,.030);
  return mix(tint*shade, vec3(1.,.37,.016), irisGold);
}
/** Refract through the corneal dome into a layered iris. All detail is in the turning eye's
 *  coordinates. Fine fibres average out before they can shimmer on a distant swimmer. */
vec3 readEye(vec3 eye, vec3 n) {
  vec3 across = normalize(vAcross), up = normalize(vHigh - across*dot(vHigh, across)), axis = cross(across, up), v = -normalize(eye);
  vec3 at = vec3(vFace.yz, sqrt(max(1. - dot(vFace.yz, vFace.yz), 0.)));
  if (dot(n, axis) < 0.) at.z = -at.z;
  vec3 from = vec3(dot(v, across), dot(v, up), max(dot(v, axis), .02)), into = refract(-normalize(from), at, .91);
  vec2 seen = at.xy + into.xy*max(at.z - .61, 0.)/max(-into.z, .22);
  float r = length(seen)/.83, turn = atan(seen.y, seen.x + 1e-6), px = max(1e-4, .65*length(fwidth(at.xy)));
  float small_ = smoothstep(.025, .16, px), aslant = smoothstep(.00, .57, from.z);
  float pupil = .52 + .13*faceLids.y + .065*faceLids.z + .06*faceLids.w + .12*faceMood.x - .18*faceMood.y + .009*sin(1.3*vWake.x);
  float inside = 1. - smoothstep(.965 - px, 1.025 + px, r);
  float hole = 1. - smoothstep(pupil - .018 - px, pupil + .018 + px, r);
  vec3 fleck = texture2D(fine, seen*.33 + .37).xyz;
  float grain = (fleck.z - .5)*(1. - small_);
  float lobe = sin(7.*turn + 2.*sin(3.*turn + .63*body.w) + .85*r);
  float twist = turn + .019*lobe + .016*sin(11.*turn + 1.7*r);
  float threads = .30*sin(39.*twist + 2.7*r)*exp(-370.*px*px) +
                  .19*sin(97.*twist - 5.*r + 3.*grain)*exp(-1450.*px*px);
  float band = smoothstep(pupil, pupil + .14, r)*(1. - smoothstep(.72, .99, r));
  float edge = (r - pupil - .088 - .018*lobe - .024*grain)/(.042 + px);
  vec3 tint = irisOf(body.w), warm = mix(tint.bgr*vec3(.19,.20,.09) + tint, vec3(1.,.57,.125), irisGold);
  vec3 iris = mix(tint, warm, .40 + .23*lobe + .24*exp(-edge*edge));
  iris *= (.23 + .52*band + .21*exp(-edge*edge))*(.89 + .14*lobe + threads + .42*grain);
  iris = mix(iris, vec3(.003,.011,.015), smoothstep(.84, .994, r));
  iris = mix(iris, vec3(.0008,.0022,.0030), hole);
  // A soft contact shadow from the upper lid. The wet margin follows the moving aperture.
  float shade = smoothstep(-.02, .32, vFace.w), wet = (1. - smoothstep(.018, .12, vFace.w))*smoothstep(-.055, .012, vFace.w);
  vec3 white = mix(vec3(.005,.014,.022), vec3(.029,.052,.073), 1. - smoothstep(.96, 1.36, r));
  skin.colour = mix(white, iris, inside)*mix(.20, .86, shade)*mix(.42, 1., aslant);
  skin.eye = 1.;
  skin.bowl = normalize(across*seen.x + up*seen.y - axis*.40);
  skin.iris = iris*.085*inside*shade*aslant;
  skin.mirror = reflect(-v, n);
  float blur = min(length(fwidth(n)), .39);
  skin.sharp = .995 - .51*blur*blur;
  // A subdued retinal return carries the eye colour through dark water.
  skin.glow = iris*mix(.115, .57*IRIS_LIGHT, small_)*inside*mix(shade, 1., .42*small_)*mix(.42 + .58*aslant, 1., small_);
  vec3 above = normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz + .68*v);
  float sky = max(dot(skin.mirror, above), 0.);
  // A soft patch of the lit water, with the narrow upper edge reflected above the pupil.
  float strip = max(dot(skin.mirror, normalize(above + .60*up)), 0.);
  skin.glow += (vec3(.023,.046,.061)*pow(sky, 10.) + vec3(.30,.53,.61)*pow(strip, 128.))*shade;
  skin.glow += vec3(.045,.061,.077)*wet*smoothstep(.05, .40, -vFace.z);
  skin.through = vec3(0.);
  skin.deep = .05;
  skin.rough = .17;
  skin.open = mix(.19, 1., shade) + .20*wet;
  skin.reflection = vec3(.004,.006,.008) + .013*wet;
  return n;
}

/** A fin grows from thick, blue skin to an opalescent film between branching rays.
 *  U runs along its length and V across it. The two faces meet at the same wet rim. */
vec3 readEar(vec3 eye, vec3 n) {
  float u = clamp(vFace.y, 0., 1.), v = vFace.z, gold = clamp(vFace.w - 1., 0., 1.);
  float web = smoothstep(.16, .65, u), socket = 1. - smoothstep(.07, .31, u);
  vec3 root = normalize(vAcross), join_ = mix(n, root, .78*socket);
  n = join_/max(length(join_), 1e-5);
  float towards = max(abs(dot(n, normalize(eye))), .05);
  vec3 grain = texture2D(fine, vec2(v*1.50 + body.w*.37, u*2.80)).xyz;
  vec3 fleck = texture2D(fine, vec2(u*.91, v*.76 + body.w*.21)).xyz;

  // The Listener carries the distinctive seventeen spokes of the window sign.
  // On the others, small differences in curvature separate the fans of capillaries.
  float flow = .18*sin(4.4*u + 3.45*v) + .095*sin(8.7*v - 3.6*u) + .046*(grain.y - .5);
  float ray = v*8.5 + (1. - .91*gold)*flow, toRay = abs(fract(ray) - .5);
  float px = fwidth(ray) + .0001, near = 1. - smoothstep(.12, .66, px);
  float rib = exp(-toRay*toRay/(.0050 + .19*px*px))*near;
  float split = ray*3. + .24*sin(4.1*u + v*3.) + .1*sin(17.*v - 6.*u);
  float strand = abs(fract(split) - .5);
  float thread = exp(-strand*strand/(.009 + px*px))*web*(1. - smoothstep(.035, .20, px));
  float warm = smoothstep(.39, .88, u + .12*fleck.y - .11*v*v + .06*sin(5.*v));
  float mm = mix(31., 4.8, smoothstep(.11, .80, u)) + 2.1*(fleck.y - .5);
  vec3 way = (mm*FLESH*body.x + (.62*rib + .22*thread)*GRISTLE + .42*INK*(1. - web))/max(towards, .34);
  vec3 bronze = mix(vec3(.035,.070,.105), vec3(.24,.082,.065), warm);
  vec3 amber = mix(vec3(.16,.051,.044), vec3(.25,.128,.049), smoothstep(.35,.95,u));
  vec3 base = mix(vec3(.009,.032,.061), vec3(.040,.103,.145), .45 + .55*grain.z);
  skin.colour = mix(base, mix(bronze, amber, gold), web)*(.71 + .58*grain.z)*(1. - (.39*rib + .19*thread)*web);
  vec3 clear = exp(-way)*.42;
  vec3 gilded = mix(vec3(.16,.048,.045), vec3(.195,.115,.047), warm)*(.35 + .75*fleck.x)*(.55 + .45*towards);
  skin.through = mix(clear, gilded*(1. - .52*rib - .45*thread), gold)*web;

  // Raised fibres gather light on the lip of the web, tapering towards the root.

  float lip = max(u, .56 + .44*v*v*smoothstep(.18,.53,u));
  float edge = 1. - lip, soft = fwidth(lip);
  float border = exp(-edge*edge/(.00014 + soft*soft))*.012/max(.012, soft);
  float rim = smoothstep(.70, .98, lip);
  float pulse = mix(1., moodGlow(vWake.x), .56);
  vec3 silk = mix(vec3(.29,.65,.80), vec3(1.,.49,.20), warm);
  skin.glow = .13*base*socket + silk*(.013*web + .078*rim*rim + .066*border + web*(.063*rib + .021*thread))*pulse;
  vec2 lamp = vec2((u - .90)/.030, toRay/.13);
  skin.glow += gold*pulse*(vec3(1.,.55,.16)*(.009*web + .074*rim*rim) + vec3(1.,.70,.34)*.17*exp(-dot(lamp,lamp))*near);
  vec2 cell = vec2(u*10., v*9.) + .24*vec2(sin(7.*v), sin(5.*u)), id = floor(cell), off = fract(cell) - .5;
  vec3 pick = fract(vec3(id.xyx)*vec3(.1637,.145,.193));
  pick += dot(pick, pick.yzx + 17.64);
  pick = fract((pick.xxy + pick.yzz)*pick.zyx);
  off -= .59*(pick.xy - .5);
  float light = smoothstep(.49, .95, pick.z)*smoothstep(.12, .30, u)*(1. - smoothstep(.85,.97,u));
  float size = .003 + .003*pick.y, area = size + .14*dot(fwidth(cell), fwidth(cell));
  skin.glow += mix(vec3(.09,.73,.78),vec3(1.,.68,.42),.72*warm + .24*gold)*light*exp(-dot(off,off)/area)*(size/area)*min(lampStrength,1.6)*pulse;
  skin.deep = .001*mm;
  skin.rough = mix(.59, .47, web) - .06*thread - .045*border;
  skin.open = mix(.81, 1., web);
  skin.reflection = vec3(.009,.018,.025)*web*(1. - towards + .43*rib + .61*border);
  return n;
}

${mouthLine}
${browLine}
/** The ridge over the eye: a pale crest with a row of lights on it, dark skin under it. The lights go with the ridge, not with the skin, as the colours of a cuttlefish do. */
void readBrow() {
  if (vBrow.z <= 0. || abs(vBrow.x) > 1.5) return;
  float d = vBrow.y - browAt(vBrow.x, vBrowHow), ends = vBrow.z*(1. - smoothstep(.80, 1.12, abs(vBrow.x))), px = fwidth(vBrow.x) + fwidth(vBrow.y);
  float crest = exp(-d*d/(.022 + .3*px*px)), below = exp(-(d + .24)*(d + .24)/.0289);
  // A fold of skin: pale where it stands up, a soft shadow under it.
  skin.colour *= 1. - .40*below*ends;
  skin.colour += vec3(.014,.036,.045)*crest*ends;
  float bead = (vBrow.x + 1.)*3.5 + .126*sin(7.*vBrow.x + 1.6);
  float at = (fract(bead) - .5)/3.5, size = .044 + .015*sin(19.*vBrow.x) + .43*px;
  d += .024*sin(12.*vBrow.x + .75);
  float lights = exp(-(at*at + d*d)/(size*size)), line = exp(-d*d/(size*size));
  skin.glow += BROW_COLOUR*ends*(mix(lights, .29*line, smoothstep(.05, .16, px))*BROW_LIGHT*mix(.10, .24, smoothstep(.04, .14, px))*min(1., .25 + 2.*abs(vBrowHow.x) + 1.6*abs(vBrowHow.y - .04)) + .021*crest)*moodGlow(vWake.x);
}
/** The fold of the mouth: a soft dark line that ends softly, and a warm dark inside when it falls open. */
void readMouth() {
  vec2 at = vMouth.xy;
  if (abs(at.x) > .85 || at.y > .5) return;
  vec3 how = vec3(vMouth.zw, vSkew.x);
  float d = at.y - mouthAt(at.x, how), px = fwidth(at.y) + 1e-5, ends = 1. - smoothstep(MOUTH*(.66 - .16*max(how.x, 0.)), MOUTH*(1.04 - .22*max(how.x, 0.)), abs(at.x)), wide = .0135 + .8*px;
  float line = exp(-d*d/(wide*wide))*min(1., .0150/wide*1.2), shade = exp(-d*d/.0030);
  float inside = smoothstep(.17, .66, vSkew.y)*ends;
  skin.colour *= 1. - ends*(.73*line + .24*shade);
  skin.colour = mix(skin.colour, mix(vec3(.093,.035,.041), vec3(.008,.003,.006), smoothstep(.25, .90, vSkew.y + .045*tanh(18.*d))), inside);      // rosy behind the lips, dark towards the throat
  skin.through *= 1. - inside; skin.reflection = mix(skin.reflection, vec3(-.013,-.017,-.023), inside); skin.open *= 1. - .85*inside;
  // The lower lip is a little lighter.
  skin.colour += vec3(.018,.019,.023)*ends*(1. - inside)*exp(-(d + .045)*(d + .045)/.0014);
  skin.rough = mix(skin.rough, .36, ends*shade);
  skin.rough = mix(skin.rough, .75, inside);
  skin.glow *= (1. - ends*line)*(1. - inside);
}

/** What the face adds to the skin of the head. AT is the place before the eye, in radii of the ball. */
void readCheek(vec2 at) {
  if (vFace.w <= 0.) return;
  // Map distance along the face about the centre of the orbit, even where the cheek turns
  // away from the lid. The spots live on the rested tissue and ride the cheek up a little.
  float radius = length(at);
  at *= 1.82*atan(radius, 1.82 + vFaceDeep)/max(radius, 1e-4);
  at.y -= .12*faceLids.z;
  vec2 d, cheeks = vec2(0.);
  float r;
  at.y *= 1.14;
  ${eachFreckle}
  float gone = vFace.w*(1. - smoothstep(.36, .86, at.x));
  skin.glow *= mix(1., smoothstep(.72, 1.95, radius), vFace.w);
  skin.glow += (vec3(1.,.50,.15)*cheeks.x*1.06 + vec3(1.,.38,.11)*cheeks.y*.36)*gone*(.62*moodGlow(vWake.x) + .15*wonderAt(vRest, vWake.y))*mix(.75, 1.15, clamp(.3*lampStrength, 0., 1.))*LOOK_;
  // A dark wet line where the lid ends.
  float blush = smoothstep(.86,1.,faceLids.z)*vFace.w*exp(-.94*dot(at + vec2(.64,1.57), at + vec2(.64,1.57)));
  skin.colour += vec3(.055,.016,.003)*blush;
  skin.glow += vec3(.088,.026,.003)*blush*(.16 + cheeks.x);
  float band = (radius - .61)/.21;
  // The wet rim tapers into the outer corner. Keep scattered light in
  // the thin tissue as a high cheek compresses the lower lid.
  float corner = smoothstep(.46, .90, -vBrow.x)*(1. - smoothstep(.06, .42, abs(vBrow.y)));
  float line = exp(-band*band)*smoothstep(-1.6, -.45, vFaceDeep)*(1. - .83*corner);
  skin.colour *= 1. - .67*line;
  skin.through *= 1. - .95*line;
  skin.rough = mix(skin.rough, .29, line);
  skin.open *= 1. - .32*line;
}
`;

/** Before each light of three.js: the lamp's picture on the wet cornea, and its light in the bowl of the iris. These words stand in the program once for every lamp of a scene, and the hall
 *  has so many that the graphics card's compiler gave up on longer ones. So all that does not depend on the lamp is worked out in readEye(). */
export const eyeLight = look ? /* glsl */`
  // Accumulate the lights that reach the cornea here. A lamp outside its reflection
  // can no longer erase a catchlight when the relative intensities change.
  glints += directLight.color*smoothstep(skin.sharp, .9996, dot(skin.mirror, directLight.direction));
  { float bowl = saturate(-dot(skin.bowl, directLight.direction)); reflectedLight.directDiffuse += directLight.color*skin.iris*(bowl*bowl); }
` : '';
/** Resolve the wet lobe once. The finite image of a lamp replaces the point glint from the standard material. */
export const eyeGlints = look ? /* glsl */`
  if (skin.eye > .5) {
    float energy = max(max(glints.r, glints.g), glints.b);
    float extent = max(.995 - skin.sharp, 0.);
    float soft = 1. + 58.*extent;
    vec3 gleam = mix(glints, vec3(energy), .23)*1.5/(.53*soft + energy);
    vec3 diffuse = reflectedLight.directDiffuse;
    reflectedLight.directDiffuse = diffuse/(1. + .77*max(max(diffuse.r, diffuse.g), diffuse.b));
    reflectedLight.directSpecular = (gleam + min(reflectedLight.directSpecular*.24, vec3(.072)))*skin.open;
  }
` : '';
