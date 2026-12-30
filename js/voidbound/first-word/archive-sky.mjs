// The two pods that come to fetch them, for whoever looks up from the case. The sky itself, with the stars, is in archive-crater.mjs. They come from far ahead of us and sink while they come, so that we see them low and small at first, and then large and nearly over us. The library
// goes on with their two lamps when the archive ends: at that moment each lamp stands exactly where `lampsAt` has it, and looks as glass-lamps.mjs draws it.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { soft } from '../cold-plates-cameras.mjs';
import { cameraAt } from './glass-path.mjs';
import { begins, when } from './glass-scenes.mjs';
import { lampsAt } from './glass-visit.mjs';

const degrees = Math.PI/180, plus = (a, b, k = 1) => a.map((v, i) => v+k*b[i]), asThree = ([x, y, z]) => [x, y, -z];
/** From here on we see their small lights, and from here on their landing lamps, one after the other. */
const appears = when.looksUp+.32, turnsOn = [appears+.12, appears+.25], ends = when.end;
/**
 * The way of each pod: how many degrees to the right of ahead and up its lamp stands at first, how far away it is in metres then and at the end, how far it swings aside on its way, in metres, how many degrees its nose points to the right of us at first and at the end, how many degrees it leans over in the turn, and when its two small lights burn, in
 * seconds of their own beat.
 */
const ways = [
  { aside:17, rises:29, far:118, near:40, swings:7, turns:[-44, -26], leans:-12, beat:1.25, first:.15 },
  { aside:-13, rises:35, far:150, near:50, swings:-10, turns:[20, 40], leans:14, beat:1.55, first:.62 },
];
/** The way from our eye to a place on the picture, which is 1600 wide and 900 high. */
function throughPicture({ axes, focal }, [x, y]) {
  const way = axes[2].map((v, i) => v+axes[0][i]*(x-800)/focal+axes[1][i]*(450-y)/focal), long = Math.hypot(...way);
  return way.map(v => v/long);
}
/** The ways of both, once for the whole film: where their lamps come from and where they are at the end, in metres of the crater. */
let lines;
function linesOf() {
  const { from, look, focal } = cameraAt(begins+ends-.001), axes = [0, 3, 6].map(i => look.slice(i, i+3)), last = lampsAt(begins+ends-.001).lamps;
  return ways.map(({ aside, rises, far, near }, n) => {
    const [a, r] = [aside*degrees, rises*degrees], first = [Math.sin(a)*Math.cos(r), Math.sin(r), Math.cos(a)*Math.cos(r)];
    return { from:plus(from, first, far), to:plus(from, throughPicture({ axes, focal }, last[n].picture), near), last:last[n] };
  });
}
/** Both pods AFTER so many seconds: where the lamp is, the axes [right, up, ahead], how bright the lamp is and how large it looks, how much of the small lights burns, and how NEAR it is: at 0 it is still too far away to be seen. */
export function podsInTheSky(after) {
  if (after < appears) return [];
  lines ??= linesOf();
  return ways.map(({ swings, turns, leans, beat, first }, n) => {
    // They brake while they come, but they are still under way when we leave. Their noses look down to where the two are.
    const { from, to, last } = lines[n], part = Math.min(1, (after-appears)/(ends-appears)), left = (1-part)**1.35, way = plus(to, from, -1), flat = Math.hypot(way[0], way[2]), aside = [way[2]/flat, 0, -way[0]/flat], heads = Math.atan2(way[0], way[2])+(turns[0]+(turns[1]-turns[0])*(1-left))*degrees, ahead = [Math.sin(heads), 0, Math.cos(heads)], right = [ahead[2], 0, -ahead[0]];
    const at = plus(plus(to, way, -left), aside, swings*Math.sin(Math.PI*left)), on = soft(after, turnsOn[n], turnsOn[n]+.16), beats = ((after-when.looksUp)/beat+first)%1;
    return { at, axes:leaning([right, [0, 1, 0], ahead], -24+8*part, leans*Math.sin(Math.PI*Math.min(1, left*1.2))), size:last.size*(.50+.50*(1-left)**1.4), bright:last.bright*on*(.62+.38*(1-left)), near:soft(after, appears, appears+.30), blinks:soft(beats, 0, .12)*(1-soft(beats, .30, .52)) };
  });
}
/** Axes whose nose is so many degrees UP, and which then lean OVER to their right. */
function leaning([right, up, ahead], rises, over) {
  const mix = (a, b, angle) => plus(a.map(v => v*Math.cos(angle)), b, Math.sin(angle)), nose = mix(ahead, up, rises*degrees), roof = mix(up, ahead, -rises*degrees);
  return [mix(right, roof, -over*degrees), mix(roof, right, over*degrees), nose];
}

// --- The pod ---------------------------------------------------------------------------------------------------------------------
/** Where the landing lamp hangs, as glass-landing.mjs has it, and where the two small lights are, as [right, up, ahead] from the middle of the feet, in metres. */
const noseLamp = [0, .85, 3.5], smallLights = [[-2.12, 1.75, .2], [1.98, 1.75, .2]];
/** The same model that lands in the library. Of its pictures one is enough here: where its windows are. */
async function loadPod() {
  const file = name => new URL(`../../../assets/voidbound/film/first-word-pod${name}`, import.meta.url), fetched = async name => { const answer = await fetch(file(name)); if (!answer.ok) throw Error(`The pod answered ${answer.status}`); return answer; };
  const [{ parts }, corners, shine] = await Promise.all([fetched('.json').then(one => one.json()), fetched('.bin').then(one => one.arrayBuffer()), fetched('-shine-small.webp').then(one => one.blob()).then(one => createImageBitmap(one, { premultiplyAlpha:'none', colorSpaceConversion:'none' }))]);
  const shape = new T.BufferGeometry(), part = (name, Kind, size, shares) => shape.setAttribute(name, new T.BufferAttribute(new Kind(corners, parts[name].offset, parts[name].count*size), size, shares));
  part('position', Float32Array, 3, false); part('normal', Int8Array, 4, true); part('uv', Uint16Array, 2, true);
  shape.setIndex(new T.BufferAttribute(new Uint32Array(corners, parts.index.offset, parts.index.count), 1));
  return { shape, windows:Object.assign(new T.Texture(shine), { flipY:false, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, needsUpdate:true }) };
}
/** A dark body in the night: a little blue from the sky on its back, a little of its own lamp and of the ground that it lights under its bow, and the light in its cabin. */
const hull = windows => new T.ShaderMaterial({
  side:T.DoubleSide, uniforms:{ windows:{ value:windows }, burns:{ value:0 }, near:{ value:0 } },
  vertexShader:'varying vec3 aboard, faces, toUs; varying vec2 on; void main(){ aboard=position; on=uv; faces=mat3(modelMatrix)*normal; vec4 w=modelMatrix*vec4(position,1.); toUs=cameraPosition-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader:`varying vec3 aboard, faces, toUs; varying vec2 on; uniform sampler2D windows; uniform float burns, near; void main(){
    vec3 n=normalize(faces), v=normalize(toUs), lamp=vec3(0.,3.5,.85)-aboard; float rim=pow(max(1.-abs(dot(n,v)),0.),3.), under=max(-n.y,0.);
    vec3 light=vec3(.0030,.0050,.0130)*(.35+.65*max(n.y,0.))+vec3(.020,.032,.070)*rim+burns*vec3(.80,.90,1.)*(.010*under+.030*exp(-dot(lamp,lamp)*.8));
    gl_FragColor=vec4(light+vec3(1.,.66,.36)*.085*texture2D(windows,on).r*near,1.); }`,
});

// --- Its lights ------------------------------------------------------------------------------------------------------------------
const added = { transparent:true, depthWrite:false, blending:T.AdditiveBlending }, flat = material => Object.assign(new T.Mesh(new T.PlaneGeometry(2, 2), material), { frustumCulled:false, renderOrder:30 });
/** One lamp as a spot on the picture: a small hard core and a halo that is made in the lens. `lamp` is where it is on the picture, how large, and how bright. */
const createSpot = () => flat(new T.ShaderMaterial({
  ...added, uniforms:{ lamp:{ value:new T.Vector4() }, deep:{ value:1 } },
  vertexShader:'uniform vec4 lamp; uniform float deep; varying vec2 aside; void main(){ aside=position.xy*95.; vec2 at=vec2(lamp.x/800.-1.,1.-lamp.y/450.)+aside*lamp.z/vec2(960.,540.); gl_Position=vec4(at,deep,1.); }',
  fragmentShader:`uniform vec4 lamp; varying vec2 aside; void main(){
    float r=length(aside), core=exp2(-r*r/(2.+1.6*lamp.w)), halo=.34*exp2(-r/(3.6+.8*lamp.w))+.10*exp2(-r/17.)/max(1.,lamp.z*lamp.z), edge=(1.-smoothstep(60.,95.,r)), seen=1.-exp(-lamp.w*(2.4*core+halo)*edge);
    gl_FragColor=vec4(vec3(.85,.93,1.)*1.6*pow(seen,2.2),1.); }`,
}));
/** The light under the lamp, in what the jets stir up: short, soft, and gone after a few metres. FROM is the lamp, and WAY goes to where the light ends. */
const createCone = () => flat(new T.ShaderMaterial({
  ...added, uniforms:{ from:{ value:new T.Vector3() }, way:{ value:new T.Vector3() }, much:{ value:0 } },
  vertexShader:`uniform vec3 from, way; varying vec2 on; varying float wide; void main(){
    on=vec2(position.x,position.y*.5+.5); vec4 a=viewMatrix*vec4(from,1.), b=viewMatrix*vec4(from+way,1.); vec2 along=normalize(b.xy/-b.z-a.xy/-a.z); vec4 p=mix(a,b,on.y); wide=.03+on.y; on.x*=wide; p.xy+=vec2(along.y,-along.x)*on.x*length(way)*.62; gl_Position=projectionMatrix*p; }`,
  fragmentShader:'varying vec2 on; varying float wide; uniform float much; void main(){ float off=on.x/wide*1.7; gl_FragColor=vec4(vec3(.62,.80,1.)*much*exp(-off*off*2.4)*exp(-3.4*on.y)*(1.-smoothstep(.55,1.,on.y))*(1.-smoothstep(.7,1.,abs(on.x/wide))),1.); }',
}));
/** Its two small lights: amber, as on the pod in the hangar. */
function createSmallLights() {
  const shape = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(smallLights.flatMap(([x, y, z]) => [x, z, y]), 3));
  return Object.assign(new T.Points(shape, new T.ShaderMaterial({
    ...added, uniforms:{ burns:{ value:0 }, high:{ value:1080 } },
    vertexShader:'uniform float high; void main(){ gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); gl_PointSize=high*(.011+.30/gl_Position.w); }',
    fragmentShader:'uniform float burns; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(1.,.50,.15)*burns*(2.6*exp(-r*r*34.)+.22*exp(-r*r*5.)*(1.-smoothstep(.6,1.,r))),1.); }',
  })), { frustumCulled:false, renderOrder:31 });
}

export async function createSky({ renderer }) {
  const root = new T.Group(), { shape, windows } = await loadPod(), size = new T.Vector2(), corner = new T.Vector3(), pods = ways.map(() => {
    const one = { body:new T.Mesh(shape, hull(windows)), spot:createSpot(), cone:createCone(), small:createSmallLights() };
    one.body.matrixAutoUpdate = one.small.matrixAutoUpdate = false;
    root.add(...Object.values(one));
    return one;
  });
  return {
    root,
    live(after, frame, camera) {
      const now = podsInTheSky(after);
      renderer.getDrawingBufferSize(size);
      root.visible = now.length > 0;
      now.forEach(({ at, axes:[right, up, ahead], size:wide, bright, near, blinks }, n) => {
        const { body, spot, cone, small } = pods[n], feet = plus(plus(plus(at, right, -noseLamp[0]), up, -noseLamp[1]), ahead, -noseLamp[2]);
        body.matrix.makeBasis(...[right, ahead, up].map(axis => new T.Vector3(...asThree(axis)))).setPosition(...asThree(feet));
        small.matrix.copy(body.matrix);
        // The glare of the lamp is a thing of the lens, so its own pod does not hide it. People do.
        spot.material.uniforms.deep.value = corner.set(...asThree(at)).lerp(camera.position, .3).project(camera).z;
        corner.set(...asThree(at)).project(camera);
        spot.visible = cone.visible = bright > 0;
        spot.material.uniforms.lamp.value.set(800+800*corner.x, 450-450*corner.y, wide, bright);
        body.material.uniforms.burns.value = bright/2;
        body.material.uniforms.near.value = near;
        cone.material.uniforms.from.value.set(...asThree(at));
        cone.material.uniforms.way.value.set(...asThree(plus([0, -8, 0], ahead, 1.5)));
        cone.material.uniforms.much.value = .10*bright;
        small.material.uniforms.burns.value = blinks*near;
        small.material.uniforms.high.value = size.y;
      });
    },
    dispose() {
      shape.dispose(); windows.dispose();
      for (const one of pods) for (const { geometry, material } of Object.values(one)) { geometry.dispose(); material.dispose(); }
    },
  };
}
