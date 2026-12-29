// The light of the deep. Lamps stand at fixed distances on the cables and under the great net, so every surface can find the lamps nearest to it by counting,
// and hundreds of them cost no more than three or four. Water takes their light on the way there and on the way to the eye, red first.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { finish, finishFor } from './surface-detail.mjs';
import { picture } from './assets.mjs';

/** Lamps on the cables: height of the first, distance to the next, how many. */
export const CHAIN = { first:-18, apart:20, many:15 };
/** The net from which the lines of eyes hang: its height, and the lamps under its twelve spokes. */
export const NET = { height:-330, first:13, apart:13, many:8 };

export const chainAngle = k => 2.55 + .7*Math.sin(k*2.1);
export const chainLamp = k => new T.Vector3(2.92*Math.cos(chainAngle(k)), CHAIN.first - CHAIN.apart*k, 2.92*Math.sin(chainAngle(k)));
export const spokeLamp = (spoke, j) => {
  const a = spoke*Math.PI/6, r = NET.first + NET.apart*j;
  return new T.Vector3(r*Math.cos(a), NET.height - .95, r*Math.sin(a));
};

/** GLSL: what lamps shine on a place, and what the water leaves of a colour on its way to the eye. */
export const deepLight = /* glsl */`
  const vec3 deepLoss = vec3(.021,.0180,.0165), deepLamp = vec3(1.,.50,.130);
  uniform vec4 deepCrew, deepNear; uniform float deepTurn;
  float deepReach(float d, float reach) { float x = clamp(1.-d*d/(reach*reach),0.,1.); return x*x; }
  vec3 deepShine(vec3 way, float strength, float soft, float reach) {
    float d2 = dot(way,way), d = sqrt(d2);
    return deepLamp*strength/(d2+soft)*deepReach(d,reach)*exp(-deepLoss*d);
  }
  vec3 deepChainWay(vec3 p, float k) {
    float a = 2.55+.7*sin(k*2.1);
    return vec3(2.92*cos(a), ${CHAIN.first.toFixed(1)}-${CHAIN.apart.toFixed(1)}*k, 2.92*sin(a))-p;
  }
  vec3 deepChainShine(vec3 way, float k) {
    return k < -.5 || k > ${(CHAIN.many - .5).toFixed(1)} ? vec3(0.) : deepShine(way,2200.,11.,20.);
  }
  // The net repeats twelve times round the knot. A place belongs to the spoke next to it.
  vec3 deepSpokeWay(vec3 p, float more) {
    float a = floor(atan(p.z,p.x)/.5235988+.5)*.5235988;
    vec2 along = vec2(cos(a),sin(a));
    float j = clamp(floor((dot(p.xz,along)-${NET.first.toFixed(1)})/${NET.apart.toFixed(1)})+more,0.,${(NET.many - 1).toFixed(1)});
    return vec3(along*(${NET.first.toFixed(1)}+${NET.apart.toFixed(1)}*j), ${(NET.height - .95).toFixed(2)}).xzy-p;
  }
  vec3 deepKnotWay(vec3 p) { return vec3(0.,${(NET.height - 2.2).toFixed(1)},0.)-p; }
  // The knot tries its eyes sector by sector: two broad beams go round with it, and in them row after row answers.
  float deepBeam(vec2 out_) { float a = atan(out_.y,out_.x)-deepTurn, s = sin(a); return exp(-s*s*26.); }
  vec3 deepKnotShine(vec3 way) { return deepShine(way,16000.,90.,110.)*(.75+15.*deepBeam(-way.xz)*smoothstep(3.,16.,length(way.xz))); }
  vec3 deepSpokeShine(vec3 way) { return deepShine(way,1660.,8.,${NET.apart.toFixed(1)}+1.5); }
  // The lantern of the observatory, and above it the last red gold of the evening, which does not reach far down.
  vec3 deepTopWay(vec3 p) { return vec3(0.,-3.2,0.)-p; }
  vec3 deepTopShine(vec3 way) { return deepShine(way,1500.,9.,30.); }
  vec3 deepDay(float height) { float h = min(0.,height); return vec3(.105,.042,.014)*exp(h*.060)+vec3(.003,.028,.047)*exp(h*.045)+vec3(.0004,.0028,.0056); }
  vec3 deepWater(vec3 colour, float metres) {
    vec3 left = exp(-deepLoss*metres);
    return colour*left+vec3(.0010,.0088,.0215)*(1.-exp(-metres*.026));
  }
`;

const patched = new WeakSet();
/** Two small lamps that move with those who work: place and strength. */
export const crewLamp = { value:new T.Vector4(0, 1e4, 0, 0) }, nearLamp = { value:new T.Vector4(0, 1e4, 0, 0) };
/** Where the two beams of the knot point to, in radians round its axis. */
export const knotTurn = { value:0 };
export const workLamps = { deepCrew:crewLamp, deepNear:nearLamp, deepTurn:knotTurn };

/** Lets a standard material live in the deep. NET: it belongs to the telescope, otherwise to the shaft. FLESH: it is the skin of a builder, whose wings let light through. The rest adds to its shaders. */
export function deepen(material, { net = false, flesh = false, vertex = '', surface = '', uniforms = {}, declare = '', declareVertex = '' } = {}) {
  if (patched.has(material)) return material;
  patched.add(material);
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.fog = false;
  material.customProgramCacheKey = () => key + net + flesh + vertex + surface + declare;
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms, workLamps);
    shader.vertexShader = 'varying vec3 deepAt;\n' + declareVertex + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vertex)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 q = vec4(transformed,1.);
          #ifdef USE_INSTANCING
            q = instanceMatrix*q;
          #endif
          deepAt = (modelMatrix*q).xyz; }`);
    const shine = net ? `
        way = deepSpokeWay(deepFrom,0.); DEEP_LAMP(way,deepSpokeShine(way))
        way = deepSpokeWay(deepFrom,1.); DEEP_LAMP(way,deepSpokeShine(way))
        way = deepKnotWay(deepFrom); DEEP_LAMP(way,deepKnotShine(way))` : `
        way = deepChainWay(deepFrom,step_); DEEP_LAMP(way,deepChainShine(way,step_)*(mod(step_,2.) < .5 ? deepSeen.x : deepSeen.y))
        way = deepChainWay(deepFrom,step_+1.); DEEP_LAMP(way,deepChainShine(way,step_+1.)*(mod(step_,2.) < .5 ? deepSeen.y : deepSeen.x))
        way = deepTopWay(deepFrom); DEEP_LAMP(way,deepTopShine(way))`;
    shader.fragmentShader = 'varying vec3 deepAt;\nfloat deepOpen = 1.; vec2 deepSeen = vec2(1.);\n' + deepLight + declare + shader.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + surface)
      .replace('#include <lights_fragment_maps>', `
        // Besides its lamp, a surface reflects the glow that the lamp makes in the water around it.
        #define DEEP_LAMP(w, light) { vec3 l = light*deepOpen; vec3 to = normalize(w); bulb.color = l; bulb.direction = normalize((viewMatrix*vec4(to,0.)).xyz); bulb.visible = true; \\
          RE_Direct(bulb,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); \\
          ${flesh ? 'reflectedLight.directDiffuse += l*skin.through*saturate(.15-dot(normal,bulb.direction))*1.6;' : ''} \\
          float g = .5+.5*dot(mirror,to); glow += l*(.012+.34*g*g*g*g*g*g*g*g); spread += l*(.55+.45*dot(level,to)); }
        IncidentLight bulb; vec3 way, glow = vec3(0.), spread = vec3(0.), deepFrom = deepAt; float step_ = floor((${CHAIN.first.toFixed(1)}-deepAt.y)/${CHAIN.apart.toFixed(1)});
        vec3 level = inverseTransformDirection(normal,viewMatrix), mirror = inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
        ${shine}
        way = deepCrew.xyz-deepFrom; DEEP_LAMP(way,deepShine(way,deepCrew.w,.8,11.))
        way = deepNear.xyz-deepFrom; DEEP_LAMP(way,deepShine(way,deepNear.w,.5,7.))
        vec3 day = deepDay(deepAt.y);
        glow += day*(.5+.5*mirror.y); spread += day*(.45+.55*level.y)*3.;
        float bounce = pow(1.-saturate(dot(normal,geometryViewDir)),5.);
        // On the side away from every lamp the open water still gives a thin blue edge.
        glow += vec3(.003,.043,.15)*(.42+3.8*bounce);
        // A polished face shows single lamps, not a general glow.
        glow *= .08+.92*smoothstep(.10,.36,material.roughness);
        reflectedLight.indirectSpecular += glow*(material.specularColor+(1.-material.specularColor)*bounce*(1.-material.roughness))*deepOpen;
        reflectedLight.indirectDiffuse += material.diffuseColor*spread*.09*deepOpen;`)
      .replace('#include <opaque_fragment>', 'outgoingLight = deepWater(outgoingLight,length(vViewPosition));\n#include <opaque_fragment>');
  };
  return material;
}

/** Reads a relief map whose red and green are slopes, with the frame of the texture taken from the picture itself. */
export const carved = /* glsl */`
  vec3 deepCarve(vec3 n, vec3 eye, vec2 at, vec2 slope) {
    vec3 px = dFdx(eye), py = dFdy(eye); vec2 ax = dFdx(at), ay = dFdy(at);
    vec3 a = cross(py,n), b = cross(n,px), t = a*ax.x+b*ay.x, s = a*ax.y+b*ay.y;
    float k = inversesqrt(max(max(dot(t,t),dot(s,s)),1e-20));
    return normalize(n+(t*slope.x+s*slope.y)*k);
  }
`;

// A distant cage rib may cover only one corner of a pixel. Keep the
// material and visibility on the rib, especially where visibility is
// squared to light the detector. Share the qualifiers across both stages.
const surfaceInputs = 'centroid varying vec3 laidAt, laidN, laidX, laidY, laidTint; centroid varying vec4 laidSurface;\n';

/** Lays a relief map on a model from three sides, in the model's own metres, so that bent limbs show no seam. */
export const laid = {
  /* FRAME is the turn of the single piece, if it has one of its own. */
  declareVertex:'attribute vec4 tint, surface; ' + surfaceInputs,
  vertex:(turned = 'mat3(1.)') => `
    laidTint = tint.rgb*tint.rgb; laidSurface = surface; laidAt = position; laidN = normal;
    { mat3 frame = ${turned};
      #ifdef USE_INSTANCING
        frame = mat3(instanceMatrix)*frame;
      #endif
      laidX = normalize(normalMatrix*frame[0]); laidY = normalize(normalMatrix*frame[1]); }\n`,
  declare:surfaceInputs + `
    vec3 laidWeight() { vec3 w = abs(normalize(laidN)); w *= w; w *= w; return w/(w.x+w.y+w.z); }
    /* Gives the slope as a direction in the model, and the third channel. */
    vec4 laidRelief(sampler2D map, float often, vec3 w) {
      vec3 p = laidAt*often, a = texture2D(map,p.zy).rgb, b = texture2D(map,p.xz+.37).rgb, c = texture2D(map,p.xy+.71).rgb;
      vec2 x = a.rg*2.-1., y = b.rg*2.-1., z = c.rg*2.-1.;
      return vec4(w.x*vec3(0.,x.y,x.x)+w.y*vec3(y.x,0.,-y.y)+w.z*vec3(z.x,z.y,0.),dot(w,vec3(a.b,b.b,c.b)));
    }
    vec3 laidOn(vec3 n, vec3 slope) { return normalize(n+laidX*slope.x+laidY*slope.y+cross(laidX,laidY)*slope.z); }\n`,
};

/** The metal that this people grows in the sea: smooth, dark, with fine lines of growth, bare and bright where wings and hands have passed for generations. */
export async function metalwork({ net = false, vertex = '', declareVertex = '', declare = '', uniforms = {}, turned, more = '', glow = 5, crusted = 1 } = {}) {
  const map = await picture('deep-metal');
  return deepen(new T.MeshStandardMaterial(), {
    net, uniforms:{ ...uniforms, deepMetal:{ value:map }, deepGlow:{ value:glow } },
    declareVertex:laid.declareVertex + declareVertex, vertex:laid.vertex(turned) + vertex,
    declare:'uniform sampler2D deepMetal; uniform float deepGlow;\n' + declare + laid.declare + finishFor('bronze'),
    surface:`
      { vec3 w = laidWeight(); vec4 fine = laidRelief(deepMetal,1.25,w), wide = laidRelief(deepMetal,.31,w);
        float metal = laidSurface.z, shut = 1.-laidSurface.x, bare = smoothstep(.06,.5,laidSurface.y+(.5-wide.a)*.4);
        float crust = metal*${crusted.toFixed(2)}*clamp(smoothstep(.50,1.05,fine.a*.45+wide.a*.55+shut*.75-bare*.55),0.,1.);
        bool lamp = laidTint.r > .97;
        vec3 worn = mix(laidTint,laidTint*1.8+vec3(.07,.035,.010),bare*metal*.7)*(.74+.45*wide.a);
        diffuseColor.rgb = mix(worn,mix(vec3(.022,.034,.028),vec3(.060,.074,.056),fine.a),crust*.8);
        metalnessFactor = metal*(1.-.85*crust);
        roughnessFactor = clamp(laidSurface.w+(fine.a-.4)*.16+crust*.35-bare*metal*.10,.05,1.);
        deepOpen = mix(1.,laidSurface.x,.92);
        normal = laidOn(normal,(fine.xyz*.55+wide.xyz*.35)*metal);
        ${finish('bronze','laidAt','metal')}
        if (lamp) { totalEmissiveRadiance = deepLamp*deepGlow*(.45+.85*pow(saturate(dot(normal,normalize(vViewPosition))),1.5)); diffuseColor.rgb = vec3(.02); }
        ${more} }`,
  });
}
