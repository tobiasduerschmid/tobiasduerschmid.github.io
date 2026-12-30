// What the water in a suit does to the light: it bends what one sees through it, throws moving nets of light on the body, and glows softly
// where the star shines through. Used by suit.mjs.
import { smoothfall } from './builder-stroke.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';
import { worn } from './suit.mjs';
import { film, opticsSize } from './light-fineness.mjs';
import { surfaceGradient } from './surface-gradient.mjs';

/** The star and its light as uniforms that all parts share. */
const shining = light => ({ starWay:{ value:light.way }, starWide:{ get value() { return light.wide; } }, starColour:{ value:light.colour } });

/** Light that a trembling surface gathers into threads, as a tile. It is worked out once, because the card would need long for it at every place of every picture. */
function threads(size = opticsSize(256,1024)) {
  const { sin, cos, hypot, abs, PI } = Math, data = new Uint8Array(size*size), time = .9;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = x/size*2*PI - 250, py = y/size*2*PI - 250;
    let ix = px, iy = py, c = 1;
    for (let n = 1; n <= 5; n++) {
      const t = time*(1 - 3.5/n);
      [ix, iy] = [px + cos(t - ix) + sin(t + iy), py + sin(t - iy) + cos(t + ix)];
      c += 1/hypot(px/(sin(ix + t)/.005), py/(cos(iy + t)/.005));
    }
    data[y*size + x] = 255*Math.min(1, abs(1.17 - (c/5)**1.4)**8*.62);
  }
  const map = new T.DataTexture(data, size, size, T.RedFormat);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = opticsSize(1,16);
  map.needsUpdate = true;
  return map;
}
let tile;
const netOfLight = () => ({ value:tile ??= threads() });

// Two such tiles slide over each other. Where both are bright a thread stands, so it forms and dissolves and never repeats while anybody looks.
const net = /* glsl */`
uniform sampler2D netTile;
float lightNet(vec3 p, float t) {
  vec2 q = vec2(p.x + .6*p.y, p.z - .5*p.y)*1.5;
  float a = texture2D(netTile, q + vec2(.021,.034)*t).r, b = texture2D(netTile, q.yx*.83 + vec2(-.030,.017)*t + .4).r;
  return .30 + 3.4*min(a, b) + .9*a*b;
}`;

const skinRead = 'diffuseColor.rgb = skin.colour;';
/** The body in its water: the star's light reaches it as a moving net. */
export function inWater(material, light, now) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.waterClock = now.seconds;
    shader.uniforms.starWay = { value:light.way };
    shader.uniforms.starFrom_ = { value:light.seen ?? light.way };      // SEEN: where the star stands in the picture, if a scene shows it elsewhere than its light comes from
    shader.uniforms.starColour = { value:light.colour };
    shader.uniforms.netTile = netOfLight();
    if (!shader.fragmentShader.includes(skinRead)) throw Error('The skin of the builders is read in another way now.');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float waterClock; uniform vec3 starWay, starColour, starFrom_;\n' + net + '\nvoid main() {')
      // In clear water, without the brown of their sea, one sees how blue their skin is. Eyes and ears keep their own colours.
      .replace(skinRead, skinRead + `
        // It is bright in there. One sees the whole ring of the iris, not only the side that a lamp shines on.
        if (skin.eye > .5) { diffuseColor.rgb *= 1.9; skin.glow += .10*diffuseColor.rgb; }
        if (vFace.x < .5) { float pale = dot(diffuseColor.rgb, vec3(.3,.5,.2)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(.60, 1., smoothfall(-.80, -.62, vRest.z))*pale/(1. + 1.6*pale)*vec3(.30,.85,1.85), .85); }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float netHere = lightNet(vRest, waterClock);
        reflectedLight.directDiffuse *= netHere*vec3(.80, .92, 1.10); reflectedLight.directSpecular *= netHere;
        // The water in the suit shines, too: it scatters the star to all sides, and the blue of the sky in the shade. So nobody in it has a black side.
        vec3 toStar = (viewMatrix*vec4(starWay, 0.)).xyz;
        vec3 scattered = starColour*vec3(.20, .15, .105)*(.60 + .40*dot(normal, toStar)) + vec3(.26, .48, .64);
        reflectedLight.indirectDiffuse += diffuseColor.rgb*scattered*(.8 + .2*netHere);
        #ifndef SIMPLE
          reflectedLight.indirectSpecular += skin.above*scattered*.34;
        #endif
        // The star itself stands behind and to one side. Its light comes round lip, chin and cheek as a golden edge that softens into the blue, puts a spark on the eyes and shines through the ears.
        vec3 low = normalize(vec3((viewMatrix*vec4(starFrom_, 0.)).xy, -.05)), toLens = normalize(vViewPosition);
        // Close to the star it cannot get brighter than the skin can show.
        vec3 star_ = starColour*min(1., 4.2/max(max(starColour.r, starColour.g), .001));
        float edge = 1. - saturate(dot(normal, toLens)), side_ = dot(normal, low), onFace = mix(.30, 1., smoothfall(-.72, -.52, vRest.z));
        if (skin.eye > .5) reflectedLight.indirectSpecular += star_*vec3(1., .72, .36)*.55*smoothstep(.955, .985, dot(reflect(-toLens, normal), normalize(vec3(.8*low.x, .35*low.y, .77))));
        else if (vFace.x > 1.5) reflectedLight.indirectDiffuse += star_*skin.through*vec3(1.1, .85, .55)*.85;
        else reflectedLight.indirectDiffuse += star_*vec3(1., .50, .14)*.34*onFace*smoothstep(.22, .85, side_)*(.03 + edge*edge)*(.75 + .25*netHere);`);
  };
  material.customProgramCacheKey = () => 'a builder in a suit';
}
inWater.pictures = async () => ({ veins:await picture('suit-veins'), touched:await picture('suit-touched') });

const surface = /* glsl */`
${smoothfall}${surfaceGradient}
uniform vec3 starWay, starColour;
uniform float starWide, waterClock, lampLight, detail;
uniform sampler2D veins, touched;
uniform vec4 bubbles[4];
varying vec4 vDeep;
varying vec3 vRest;
varying vec2 vArm;
${net}
/** The light of the star that comes from the way V. Its face is not even, but only its edge can be made out through moving water. */
vec3 starFrom(vec3 v, float soft_) {
  float off = acos(clamp(dot(v, starWay), -1., 1.))/starWide;
  return starColour*((1.-smoothstep(1. - soft_, 1. + soft_, off))*max(0., 1. - .35*off*off) + .010*exp(-max(0., off - 1.)*4.));
}
/** Air in the water. Its rim throws everything back, and through its middle one sees what lies behind, smaller. In alpha: how much one sees of it. */
vec4 bubble(vec4 ball, vec3 from, vec3 way, vec3 inWorld, mat3 turn, float number) {
  vec3 to = ball.xyz + .006*vec3(sin(waterClock*.31 + number), sin(waterClock*.23 + 2.*number), sin(waterClock*.27 + 4.*number)) - from;
  float near_ = dot(to, way), off = length(to - way*near_)/ball.w; if (off > 1.05 || near_ < 0.) return vec4(0.);
  vec3 out_ = normalize(turn*(way*(near_ - ball.w*sqrt(max(0., 1. - off*off))) - to));
  vec3 thrown = starFrom(reflect(inWorld, out_), .05), past = starFrom(normalize(inWorld - out_*.45), .10);
  float rim = smoothstep(.52, .86, off);
  // The star stands in it twice: small and sharp on the side towards it, and as a soft crescent on the other one.
  float spark = pow(max(0., dot(out_, normalize(starWay - inWorld))), 90.), crescent = pow(max(0., -dot(out_, starWay)), 3.)*rim;
  return vec4(thrown*(.05 + .55*rim*rim) + past*.05*(1. - rim) + starColour*(.012 + 1.2*spark + .16*crescent), (1. - smoothstep(.97, 1.03, off))*mix(.14 + spark, .86, rim));
}
// How it glows, how high it lies, how much of it is metal, for the parts of the skin that work.
/** Fine grains that hang in the water and drift through it. Q is a place a little under the skin. */
float specks(vec2 q) {
  float sum = 0.;
  for (int i = 0; i < 2; i++) {
    float k = float(i); vec2 p = q*(17. + 13.*k) + vec2(.21, -.33)*waterClock*(.35 + .3*k) + 7.*k, cell = floor(p), lot = fract(sin(vec2(dot(cell, vec2(127.1,311.7)), dot(cell, vec2(269.5,183.3))))*43758.5453);
    float off = length(fract(p) - .2 - .6*lot), wide = length(vec2(.035, .45*length(fwidth(p))));
    float area = .035*.035/(wide*wide);
    sum += step(.52, fract(lot.x*7.7))*(1.-smoothstep(wide*.3, wide*1.6, off))*area*(.4 + .6*lot.y);
  }
  return sum;
}
struct Suit { float vein, mesh_, frost, light, metal, worn_; } suit;
/** One of their digits: a dot with a hand that points to one of twelve hours. */
float digit(vec2 p, float hour, float wide) {
  float a = hour*.5235988; vec2 way = vec2(sin(a), cos(a)); float along = clamp(dot(p, way), 0., .80);
  return max(smoothstep(.25 + wide, .25 - wide, length(p)), smoothstep(.12 + wide, .12 - wide, length(p - way*along)));
}
`;

/** What stands behind the suit, from the picture that Three.js has drawn of it before. */
const seen = /* glsl */`
vec2 waterUV(vec3 place) {
  vec4 at = projectionMatrix*viewMatrix*vec4(place, 1.);
  return at.xy/max(.001, at.w)*.5 + .5;
}
// The shape of the clear shell sets the ray footprint. The fine relief
// shifts its centre only, so the mip level stays steady across a ridge.
vec4 seenAt(vec3 place, vec3 onShell, float footprint) {
  vec2 uv = waterUV(onShell);
  return textureGrad(transmissionSamplerMap, clamp(waterUV(place), .001, .999), dFdx(uv)*footprint, dFdy(uv)*footprint);
}
float causticLine(float x, float halfWidth, float footprint) {
  float span = length(vec2(halfWidth, .45*footprint)), t = x/span;
  return (halfWidth/span)*exp(-t*t);
}
`;

const through = /* glsl */`
{
  material.transmissionAlpha = 1.;
  vec3 pos = vWorldPosition, ray = normalize(pos - cameraPosition), n = transformNormalByInverseViewMatrix(normal, viewMatrix), smooth_ = transformNormalByInverseViewMatrix(normalize(vNormal), viewMatrix);
  float unit_ = length(vec3(modelMatrix[0]));
  // The head lies free in the wide front of the suit. Water between it and us hardly bends its picture, so one sees it where it is; the change to the shoulders, which the skin touches, is slow.
  float window_ = vDeep.g > .5 ? 0. : smoothfall(-.30, .16, vRest.z)*(1. - smoothstep(.26, .52, abs(vRest.x)));
  // Into the water. What lies in it is met after GAP; where nothing is met, the light leaves on the far side, bent once more by as much.
  vec3 normal_ = normalize(mix(smooth_, n, .10));
  float bends = 1./mix(1.12, 1.04, window_);
  vec3 inside = refract(ray, normal_, bends), straight_ = refract(ray, smooth_, bends);
  float gap = vDeep.r*.3*unit_/max(.12, -dot(straight_, smooth_))*(1. - window_);
  // A tiny ridge should not pull the far star back and forth across a wing.
  vec3 leaves = normalize(mix(2.*refract(ray, smooth_, 1./1.33) - ray, ray, .92*window_));
  vec4 d = seenAt(pos + leaves*400., pos + leaves*400., 1.);
  vec2 on = abs(waterUV(pos + leaves*400.)*2.-1.);
  float inPicture = (1.-smoothstep(.94, 1.02, max(on.x, on.y)))*step(0., dot(leaves, ray));
  // Past the edge of the picture nobody has drawn anything: the star is where it is, and the night is taken from the nearest edge.
  vec3 night_ = min(textureLod(transmissionSamplerMap, clamp(waterUV(pos + leaves*400.), .06, .94), 6.).rgb, vec3(.012, .018, .030));
  vec3 beyond = starFrom(leaves, .30)*vec3(.16, .085, .028) + mix(night_, d.rgb*min(1., .22/max(.001, max(d.r, d.g)))*(1. - smoothstep(.4, .95, d.a)), inPicture);
  // Through the front one sees the night behind it, stars and all. They swim a little, for the water is never still.
  vec2 swims = .0016*vec2(sin(9.*vRest.y + 1.3*waterClock) + sin(17.*vRest.x - .9*waterClock), sin(11.*vRest.x + 1.1*waterClock));
  vec4 straightOn = textureLod(transmissionSamplerMap, waterUV(pos), 0.);
  beyond = mix(beyond, textureLod(transmissionSamplerMap, waterUV(pos) + swims, 0.).rgb, window_*inPicture);
  // Trace front to back, adding only the new coverage of each depth. A
  // partial hit cannot switch a whole sample on or off on the next frame.
  vec3 body_ = vec3(0.);
  float occupied = 0., depth_ = 0., shaded = 0.;
  // Only broaden deeper probes, in proportion to the distance a ray
  // covers in the source image. Keep the face at native resolution.
  vec2 offset_ = waterUV(pos+straight_*gap) - waterUV(pos);
  float pixels_ = length(offset_*vec2(textureSize(transmissionSamplerMap,0)));
  float footprint = min(2.35, length(vec2(1., .10*pixels_)));
  #ifdef SUIT_OPTICS
    const int probes = 9;
  #else
    const int probes = 3;
  #endif
  for (int i = 0; i < probes; ++i) {
    #ifdef SUIT_OPTICS
      float probe = .72 + .36*float(i);
    #else
      if (float(i) > detail) break;
      float probe = i == 0 ? 1. : i == 1 ? 2.1 : 3.6;
    #endif
    float reach = gap*probe;
    vec4 hit = seenAt(pos + inside*reach, pos + straight_*reach, i == 0 ? 1. : footprint);
    float weight = max(0., smoothstep(.25, .97, hit.a) - occupied);
    body_ += hit.rgb*weight;
    depth_ += weight*probe;
    shaded += weight*(1.-.095*max(0., probe-1.));
    occupied += weight;
  }
  // Where a ray just misses the thin wing, the water still carries the light of the skin on both sides of the gap. Else a dark slit would stand in the wing.
  // Along the front edge clear water stands before the wing, and that is right.
  if (occupied < .95 && window_ < .5 && vRest.z + .713 - 1.581*pow(abs(vRest.x), 1.45) > .15) {
    vec4 both = vec4(0.); vec2 deep_ = waterUV(pos + straight_*gap), near_ = waterUV(pos), tall = vec2(.030*unit_)*vec2(projectionMatrix[0][0], projectionMatrix[1][1])/max(.1, distance(pos, cameraPosition));
    for (int i = 0; i < 12; ++i) {
      float a = .7854*float(i); vec2 middle = i < 8 ? near_ : deep_; vec4 hit = textureLod(transmissionSamplerMap, middle + tall*(i % 2 == 0 ? 1.4 : 3.6)*vec2(cos(a), sin(a)), 2.);
      float there = smoothstep(.45, .9, hit.a); both += vec4(hit.rgb*there, there);
    }
    float carries = (1. - occupied)*smoothstep(.0, .5, both.a);
    body_ += both.rgb/max(both.a, .01)*carries; depth_ += 1.5*carries; shaded += carries; occupied += carries;
  }
  body_ += beyond*(1.-occupied);
  float long_ = gap*(depth_ + 4.*(1.-occupied))/unit_;
  // In the front the way through the water is that through a ball of it, or as far as the head that swims in it.
  float headThere = smoothstep(.5, .95, straightOn.a), round_ = textureLod(transmissionSamplerMap, waterUV(pos), 5.).a, chord = .56*max(mix(.06, .55, smoothstep(.25, .6, round_)), -dot(ray, smooth_));
  long_ = mix(long_, mix(chord, .30*chord, headThere), window_);
  #ifdef SOLID_BEHIND
    // Ground or a wall stands behind, so whatever is seen through the suit is solid and tells nothing of the body. All of the skin is drawn as an outline is.
    headThere = round_ = 0.; shaded *= .35;
  #endif
  #ifdef SUIT_OPTICS
    // Water refracts blue slightly more than red. Restrict the split to
    // the transmitted colour of a surface that the green ray actually met.
    float distance_ = gap*depth_/max(occupied, .001);
    float area = mix(1.,footprint,smoothstep(.74,.91,depth_));
    vec4 red_ = seenAt(pos+refract(ray,normal_,1./1.119)*distance_, pos+straight_*gap, area);
    vec4 green_ = seenAt(pos+inside*distance_, pos+straight_*gap, area);
    vec4 blue_ = seenAt(pos+refract(ray,normal_,1./1.123)*distance_, pos+straight_*gap, area);
    // Only apply the chromatic difference. At a silhouette an average
    // depth can land on the background or even on a different arm.
    float same = smoothstep(.6,.98,min(green_.a,min(red_.a,blue_.a)));
    vec2 shift = vec2(red_.r,blue_.b)-green_.rb;
    body_.rb += .42*same*occupied*clamp(shift,-body_.rb,body_.rb);
  #endif
  body_ *= exp(-long_*vec3(.60, .18, .05));
  mat3 turn_ = mat3(modelMatrix)/unit_; vec3 own = normalize(inside*turn_);
  vec4 air = vec4(0.); if (detail > .5) air = bubble(bubbles[0], vRest, own, inside, turn_, 1.); if (air.a == 0.) air = bubble(bubbles[1], vRest, own, inside, turn_, 2.);
  if (air.a == 0.) air = bubble(bubbles[2], vRest, own, inside, turn_, 3.); if (air.a == 0.) air = bubble(bubbles[3], vRest, own, inside, turn_, 4.);
  body_ = mix(body_, air.rgb, air.a*(1. - vDeep.g)*(1. - headThere*window_));
  // The star shines through the water and lights it from within, like honey-coloured glass: the water beside the body, that is, for what
  // lies before the body is in its shade and keeps only a trace of the cold night. On the side of the star it is brightest.
  float towards = max(0., dot(ray, starWay)), nets = lightNet(vRest + .10*smooth_, waterClock), strong_ = dot(starColour, vec3(.33));
  float flat_ = 1. - clamp(dot(-ray, smooth_), 0., 1.), full = 1. - exp(-long_*3.2);
  vec3 aside = smooth_ - ray*dot(smooth_, ray), sideways = starWay - ray*dot(starWay, ray);
  float lit = smoothstep(-.75, .75, dot(aside, normalize(sideways + 1e-4))), behind = mix(smoothstep(-.2, .9, dot(smooth_, starWay)), 1., towards);
  vec3 honey = mix(vec3(1., .33, .035), vec3(1., .54, .11), lit*exp(-long_*1.5));
  vec3 glow = strong_*full*(honey*behind*(.10 + .90*lit*lit)*(.006 + .085*nets*nets)*(1. - shaded*mix(.90, .55, smoothstep(.18, .5, abs(vRest.x)))) + (.22 + .05*strong_)*vec3(.0025, .016, .042)*(.5 + .7*nets)*(1.2 - 1.05*lit*behind));
  glow += specks(vRest.xz + (straight_*turn_).xz*.04)*full*(vec3(.02, .04, .05) + .16*starColour*lit*behind);
  // The lamps of the harness warm the water round the shoulders.
  glow += lampLight*vec3(.30, .135, .045)*full*exp(-3.2*length(vRest - vec3(0., .05, -.35)))*(.6 + .4*nets)*(1. - .6*shaded);
  // Where the water ends it gathers the star to a bright line, and past that there is only the thin skin.
  float width_ = fwidth(flat_);
  glow += strong_*vec3(1., .66, .26)*(.55*causticLine(flat_-.74,.045,width_) + .07*causticLine(flat_-.55,.12,width_))*lit*lit*behind*(.4 + .6*nets)*(1. - .7*vDeep.g)*(1. - (1. - vDeep.g)*smoothstep(.45, .8, round_));
  // Directly before the head it is clear.
  float clear_ = smoothfall(-.98, -.72, vRest.z)*window_*headThere*(1. - smoothstep(.55, .95, flat_));
  // Where the wide front laps over the breast it is the same skin that goes on: no bright edge there, else it would look like a bowl put over the head.
  float laps = window_*max(headThere, smoothstep(.3, .65, round_));
  glow *= 1. - max(.75*max(clear_, laps), laps*smoothstep(.35, .75, flat_));
  // The folds under the throat are filled with blue light, as everything in water is.
  glow += laps*smoothfall(-.14, -.03, vRest.y)*vec3(.007,.030,.058);
  // Only the outline of the whole suit has a bright rim, never a fold that lies before the body.
  float fold = (1. - vDeep.g)*smoothstep(.45, .80, round_)*smoothstep(.35, .75, flat_);
  glow *= 1. - fold;
  vec3 shine_ = normalize(mix(smooth_, n, .55));
  vec3 mirror_ = reflect(ray, shine_); float bright_ = (.02 + .98*pow(1. - clamp(dot(-ray, shine_), 0., 1.), 5.))*(1. - max(laps, fold));
  vec3 thrown = starFrom(mirror_, clamp(length(fwidth(smooth_))/starWide,.035,.5));
  totalDiffuse = body_*(1. - bright_) + glow;
  totalSpecular = thrown*bright_;
  // The ribs of the skin are clear, too, but thicker: they catch the light along one flank.
  float edge_ = pow(flat_, 2.5)*(1. - fold);
  totalDiffuse *= 1. - .22*suit.vein;
  totalDiffuse += starColour*suit.vein*(.0015 + .010*lit*lit*lit + .12*edge_*lit)*vec3(1., .93, .78);
  #ifdef REFLECT_SKY
    // The outer edge of the suit still reflects the blue sky in the mirror's shadow.
    float rim = smoothstep(.07, .94, flat_);
    vec3 sea = vec3(.008,.23,.36);
    float caustic = min(1.5, nets*nets);
    totalDiffuse += (1. - max(.80*max(clear_, laps), laps*smoothstep(.35, .75, flat_)))*(1. - fold)*sea*(.05 + .21*rim + .51*full*caustic + .125*suit.vein + .13*vDeep.g)*(1. - .58*lit);
    totalSpecular += (1. - fold)*vec3(.12,.52,.9)*smoothstep(.68,.96,flat_)*(.12+.36*(1.-lit))*(.23+.77*caustic);
  #endif
  // What works in the skin glows by itself, and its metal has the colour of old gold.
  totalDiffuse = mix(totalDiffuse, starColour*vec3(.050, .030, .011)*(.25 + lit) + vec3(.012, .013, .020), .85*suit.metal) + lampLight*suit.light*vec3(1.05, .66, .20);
  // A thin skin that one can see: a breath of milk towards its edge.
  totalDiffuse += starColour*vec3(.7, .95, 1.1)*.012*edge_*lit*(.4 + .6*suit.mesh_);
  totalDiffuse += (starColour*.030*(.15 + lit*lit) + .004)*suit.worn_;
  // On the side away from the star the water has begun to freeze on the inner face.
  float cold = suit.frost*(1. - smoothstep(.02, .20, lit))*smoothstep(.45, .85, flat_);
  totalDiffuse = mix(totalDiffuse, starColour*vec3(.020, .028, .034)*(1. + 2.*towards), .38*cold);
}`;

const relief = /* glsl */`
{
  vec2 at = vec2(vRest.x/2.30 + .5, (vRest.z + 1.15)/2.40), sleeve = vec2(0.);
  bool arm = vDeep.g > .5;
  vec3 grown = arm ? vec3(0.) : texture2D(veins, at).rgb*step(at.y, 1.);
  if (!arm) { float t = vRest.z - 1.2; grown.r = max(grown.r, step(0., t)*pow(clamp(.5 + .5*cos(t*70.), 0., 1.), 24.)*.8); }
  suit.vein = grown.r; suit.mesh_ = grown.g; suit.frost = grown.b*(1. - smoothstep(.45, .75, vRest.z));
  // Towards the face the skin gets clear and smooth.
  float front = arm ? 0. : smoothfall(-.86, -.42, vRest.z);
  suit.vein *= 1. - .85*front; suit.mesh_ *= 1. - front; suit.frost *= 1. - front;
  suit.light = suit.metal = 0.;
  // It has been worn for long: fine scratches, and on one wing a patch where it was mended.
  vec4 used = texture2D(touched, vRest.xz*2.6 + vRest.y); float mended = arm ? 9. : length((vRest.xz - vec2(-.44,.06))*vec2(1.,1.35) + .012*(used.b - .5))/.062;
  suit.worn_ = used.r*smoothstep(.25, .6, used.b)*.8 + (1. - smoothstep(.02, .07, abs(mended - 1.)))*step(0., vRest.y + .2) + .25*used.g*step(mended, 1.);
  float high = .0016*suit.vein;
  #ifdef SUIT_OPTICS
    // Fine radial ribs stretch between the reinforced veins. At the
    // mended edge the older skin sits underneath a lip of fresh material.
    vec2 thread=vRest.xz*vec2(1.,.6);
    float phase=length(thread)*710.+4.*sin(vRest.z*32.)+used.g;
    float rib=1.-smoothstep(.7,2.20,fwidth(phase));
    high+=.000023*rib*cos(phase)*(1.-suit.vein);
    high+=.00025*exp(-238.*(mended-1.)*(mended-1.))*step(0.,vRest.y+.2);
    suit.frost+=.042*used.b*used.b*used.b;
  #endif
  if (arm) {
    // At the shoulder, the elbow and the wrist many fine lamellae slide over each other. Between them the sleeve is smooth.
    float t = vArm.x*2.4, joint = max(max(1. - abs(t - .20)/.16, 1. - abs(t - 1.)/.26), 1. - abs(t - 1.80)/.10), there = smoothstep(0., .25, joint);
    // The edge rolls under the next plate. At a distance one pixel sees
    // a continuous mixture of glass and brass over the whole corrugation.
    float row = 58.*t + 32.*max(0., t - 1.7), wide = fwidth(row);
    float ridge = .5+.5*cos(6.2831853*(row-.9));
    high += there*.0016*ridge*(1.-smoothstep(.14,.46,wide));
    suit.metal = there*mix(pow(ridge, 9.), .185, smoothstep(.07,.42,wide));
    // Along the forearm runs a line of digits. They count.
    vec2 at_ = vec2((t - 1.28)*26., (vArm.y - .5)*15.); float slot = floor(at_.x), sizes = 2.1*length(fwidth(at_)), beat_ = floor(waterClock*(slot > 6. ? 1.5 : .4) + slot*.37);
    if (slot >= 0. && slot < 10. && abs(at_.y) < 1.2) suit.light = 2.2*digit((vec2(fract(at_.x) - .5, at_.y))*2.1, floor(12.*fract(sin(slot*12.99 + beat_*78.23)*43758.5)), sizes);
    suit.light += .5*(1. - smoothstep(.0, .02, abs(abs(vArm.y - .5) - .20)))*step(1.1, t)*step(t, 1.72)*(.3 + .7*(1. - smoothstep(.0, .12, abs(fract(t*1.6 - waterClock*.45) - .5))));
  } else {
    // Light runs outwards through the finest channels in the ribs, like blood.
    float way = length(vRest.xz*vec2(1.,.6)), runs = fract(way*1.5 - waterClock*.34 + .3*sin(vRest.z*3.));
    suit.light = suit.vein*suit.vein*(.05 + 1.0*(1. - smoothstep(.0, .16, abs(runs - .5)))*(1. - smoothstep(.3, 1.15, way)));
  }
  vec3 eye = -vViewPosition, px = dFdx(eye), py = dFdy(eye), one = cross(py, normal), two = cross(normal, px); float det = dot(px, one);
  normal = fromGradient(normal,det,dFdx(high)*one + dFdy(high)*two);
}`;

// The same water for a small computer: it does not bend what lies in it, and only lays its light over it.
const simply = /* glsl */`
{
  vec3 ray = normalize(vPlace - cameraPosition), n = normalize((vec4(normal, 0.)*viewMatrix).xyz), sideways = starWay - ray*dot(starWay, ray);
  float flat_ = 1. - clamp(dot(-ray, n), 0., 1.), towards = max(0., dot(ray, starWay)), lit = smoothstep(-.75, .75, dot(n - ray*dot(n, ray), normalize(sideways + 1e-4)));
  float behind = mix(smoothstep(-.2, .9, dot(n, starWay)), 1., towards), nets = lightNet(vRest, waterClock), strong_ = dot(starColour, vec3(.33)), rim = exp(-pow(abs(flat_ - .74)/.06, 2.));
  outgoingLight = strong_*(vec3(1., .50, .12)*behind*(.22 + .78*lit*lit)*(.004 + .075*nets*(.25 + flat_)) + vec3(1., .80, .50)*.50*rim*lit*lit*behind) + vec3(.010, .060, .135)*(.30 + flat_)*(1.3 - .6*lit*behind)
    + starColour*suit.vein*(.004 + .05*lit*lit) + lampLight*(suit.light*vec3(1.05, .66, .20) + vec3(.26, .12, .04)*exp(-2.6*length(vRest - vec3(0., .05, -.35)))) + starFrom(reflect(ray, n), .05)*pow(flat_, 5.);
  #ifdef REFLECT_SKY
    outgoingLight += vec3(.008,.23,.36)*(.12 + .56*flat_*flat_ + .30*min(nets*nets, 1.5))*(1. - .5*lit);
  #endif
  diffuseColor.a = clamp(.18 + .45*flat_*flat_ + .5*suit.metal, 0., 1.);
  outgoingLight += starColour*vec3(.05, .03, .011)*suit.metal;
}
#include <opaque_fragment>`;

/** The clear skin with the water in it. SIMPLE is the one that needs no second picture of the scene. */
export function waterSkin({ moving, light, now, pictures, bubbles, simple = false }) {
  const material = simple ? new T.MeshPhysicalMaterial({ transparent:true, depthWrite:false, premultipliedAlpha:true }) : new T.MeshPhysicalMaterial({ roughness:.05, metalness:0, ior:1.33, transmission:1, envMapIntensity:0 });
  if (light.skyReflection) material.defines = { ...material.defines, REFLECT_SKY:1 };
  if (light.solidBehind) material.defines = { ...material.defines, SOLID_BEHIND:1 };
  if (film.ultra) material.defines = { ...material.defines, SUIT_OPTICS:1 };
  worn(material, moving, shader => {
    shader.vertexShader = 'varying vec2 vArm;\nvarying vec3 vPlace;\n' + shader.vertexShader.replace('vDeep = deep;', 'vDeep = deep; vArm = armAt;').replace('attribute vec4 deep;', 'attribute vec4 deep; attribute vec2 armAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvPlace = (modelMatrix*vec4(transformed, 1.)).xyz;');
    Object.assign(shader.uniforms, shining(light), { waterClock:now.seconds, netTile:netOfLight(), lampLight:now.lamps, detail:now.detail, bubbles:{ value:bubbles.map(b => new T.Vector4(...b)) }, veins:{ value:pictures.veins }, touched:{ value:pictures.touched } });
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + relief);
    if (simple) shader.fragmentShader = shader.fragmentShader.replace('#include <transmission_pars_fragment>', 'varying vec3 vPlace;\n' + surface).replace('#include <opaque_fragment>', simply);
    else shader.fragmentShader = shader.fragmentShader
      .replace('#include <transmission_pars_fragment>', '#include <transmission_pars_fragment>\n' + surface + seen)
      .replace('vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;', 'vec3 totalSpecular = vec3(0.);')
      .replace('#include <transmission_fragment>', through);
  });
  material.customProgramCacheKey = () => 'water in a suit' + (simple ? ', simply' : '');
  return material;
}
