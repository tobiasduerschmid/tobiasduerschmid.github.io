// How light runs through the threads of living glass, in one formula for everything that shows it: the threads, the asking stone, and all that lies near a thread.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { opticsSize } from './light-fineness.mjs';

/** What a thread knows of itself comes from tools/models/mind_net.py: SELF.x how far light has run to this point, SELF.y how far the branch still goes
 *  (both as the root of metres, so that light runs slowly near the wing and fast across the city), SELF.z its kind: 1 the answer, about .5 a rival, 0 a dead end. */
/** The first light runs PACE far in a second, the pulses after it only FOLLOW, so that no place flickers: less than three of them pass in a second. */
export const root = 20, pace = 4.9, follow = 1.55;

/** Seconds after the first light has left the wing. */
export const when = { rivalsEnd:4.8, answered:5.1, home:6 };

/** Groups of pulses, as they count: two, three, five, seven. Each has a bright head and a tail that fades behind it. */
const length = 11.6, heads = [2, 3, 5, 7].reduce((all, many) => {
  const first = all.length ? all.at(-1)+1.1 : .1;
  return [...all, ...Array.from({ length:many }, (_, i) => first+i*.54)];
}, []);
/** How bright the pulses are at a place in their row. */
export function beatAt(place) {
  const x = ((place % length)+length) % length;
  let light = 0;
  for (const head of heads) for (const behind of [x-head, x+length-head]) {
    if (behind > -.07) light = Math.max(light, behind < 0 ? (1+behind/.07)**2 : Math.exp(-behind/.13)*.95+.05*Math.exp(-behind/.5));
  }
  return light;
}
function rhythm() {
  const size = opticsSize(1024,4096), values = new Uint8Array(size*4);
  for (let i = 0; i < size; i++) values.fill(Math.round(beatAt(i/size*length)*255), i*4, i*4+4);
  const map = new T.DataTexture(values, size, 1, T.RGBAFormat, T.UnsignedByteType);
  map.wrapS = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  return map;
}

export const thinking = {
  /** Seconds since the light left the wing, how strong everything is, how bright the threads are at rest, and the seconds of the film. */
  mind:{ value:new T.Vector4(-1, 0, 0, 0) }, rhythm:{ value:rhythm() },
};

export const thought = /* glsl */`
#ifndef THOUGHT
#define THOUGHT
  uniform vec4 mind; uniform sampler2D rhythm;
  const vec3 asks=vec3(1.,.72,.29), weighs=vec3(1.,.73,.29), knows=vec3(1.,.52,.07);
  float beatsAt(float x,float soft) {
    vec2 uv=vec2(x/${length.toFixed(1)},.5);
    if (soft==0.) return texture2D(rhythm,uv).r;
    // Reflected light covers a fixed length of the thread. Derivatives of
    // the interpolated volume jump between cells and made its light crawl
    // in a checkerboard over the sand. Match the footprint at either quality.
    float lod=log2(float(textureSize(rhythm,0).x)/4096.)+soft*5.6;
    return textureLod(rhythm,uv,max(0.,lod)).r*(1.+soft*.9);
  }
  float beatsAt(float x){return beatsAt(x,0.);}
  /** The light in a thread. OWN is a number between 0 and 1 that differs from place to place. SOFT 1 is the wide glow around a thread, in which single pulses melt together. */
  vec3 thoughtAt(vec3 self,float own,float soft){
    float g=self.x*${root.toFixed(1)}, last=self.y*${root.toFixed(1)}, kind=self.z, t=mind.x, front=t*${pace.toFixed(2)}-g;
    // At rest the city breathes.
    vec3 light=vec3(.55,.80,.95)*mind.z*(.6+.4*sin(mind.w*.7-g*1.3+own*2.));
    if (t<=0.) return light*mind.y;
    float here=mix(step(0.,front),smoothstep(-.35,.5,front),soft), first=here*exp(-front*front*mix(30.,4.,soft)), train=here*beatsAt(t*${follow.toFixed(2)}-g,soft);
    float rival=smoothstep(.30,.42,kind)*(1.-step(.8,kind)), answer=smoothstep(.75,.95,kind), dead=1.-max(rival,answer);
    // Behind the arch the line would show only one piece that belongs to nothing. It ends where the arch hides it.
    answer*=1.-smoothstep(10.1,10.7,g)*smoothstep(.95,.98,kind);
    // A dead end: the light comes back from its end, weaker, and then the branch is dark.
    float back=front-2.*(last-g), returned=exp(-back*back*18.)*.45, tried=here*(1.-smoothstep(3.,8.,back));
    // All of them have been given up when the choice is made, one here, one there.
    float gone=1.-smoothstep(${when.rivalsEnd.toFixed(2)}-.3,${when.rivalsEnd.toFixed(2)}+1.2,t+1.1*own);
    light+=mix(asks,weighs,smoothstep(1.,6.,g))*dead*(tried*(train*1.3+.07)+first*1.1+returned*(1.-smoothstep(1.,1.6,back)))*gone;
    // Ways that lead somewhere grow brighter while more light passes. Then one after the other loses.
    float lost=${when.rivalsEnd.toFixed(2)}+3.*(.62-kind), grows=here*smoothstep(0.,5.,front);
    light+=weighs*rival*(first*1.4+here*train*(1.2+1.1*grows)+.10*grows)*(1.-smoothstep(lost,lost+.55,t));
    // The answer: one line, first as bright as its rivals, then gold from its far end back to the wing.
    float known=smoothstep(0.,1.2,g-${(root*.95).toFixed(1)}*(1.-(t-${when.answered.toFixed(2)})/${(when.home-when.answered).toFixed(2)}));
    float rests=mix(1.,.62,smoothstep(${when.home.toFixed(2)}+1.,${when.home.toFixed(2)}+3.,t));
    light+=answer*(1.-smoothstep(9.4,12.,t))*mix(weighs*(first*1.4+here*train*(1.2+1.1*grows)+.14*grows),knows*(1.5+1.5*beatsAt(g+t*1.3,soft))*rests,known);
    return light*mind.y;
  }
  vec3 thoughtAt(vec3 self,float own){return thoughtAt(self,own,0.);}
#endif
`;

const ambient = 'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );';
/** Lets everything in SCENE that stands near a thread take its light. FIELD says for each cell of space what the threads in it are like. */
export function lightNearThreads(scene, field, { low, cell, cells }, except = []) {
  const map = new T.Data3DTexture(field, ...cells);
  map.format = T.RGBAFormat;
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  const uniforms = { ...thinking, nearThreads:{ value:map } }, size = cells.map(n => n*cell), done = new Set(except), vec = v => 'vec3(' + v.map(x => x.toFixed(3)).join() + ')';
  const here = '#include <lights_fragment_begin>';
  function light(material) {
    if (done.has(material) || !material.isMeshStandardMaterial || material.transparent) return;
    done.add(material);
    const before = material.onBeforeCompile, key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + ' near threads';
    material.onBeforeCompile = function (shader, renderer) {
      before.call(this, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      // The dark skin of the builders needs more light than bronze to be seen as gold.
      const gilds = shader.fragmentShader.includes('readSkin') ? 'vec3(4.6,2.7,1.8)' : '1.';
      // Some materials have already written this part out.
      shader.fragmentShader = 'uniform highp sampler3D nearThreads;\n' + thought + shader.fragmentShader.replace(here, T.ShaderChunk.lights_fragment_begin).replace(ambient, ambient + `
        { vec3 placeOf=cameraPosition-vViewPosition*mat3(viewMatrix); vec4 near=texture(nearThreads,(placeOf-${vec(low)})/${vec(size)});
          if (near.x>.004&&mind.y>0.) {
            // On the road, high above the sand, it comes from below, draws golden rims, and only when the answer is known.
            float above=smoothstep(.80,.86,near.w)*(1.-smoothstep(.94,.985,near.w)), under=(.45+1.5*max(0.,-(normal*mat3(viewMatrix)).y)+2.2*pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),3.))*smoothstep(${when.answered.toFixed(2)},${(when.home+.6).toFixed(2)},mind.x);
            irradiance+=thoughtAt(near.yzw,.5,1.)*near.x*near.x*mix(vec3(46.,20.,6.),vec3(46.,31.,15.)*under*${gilds},above);
          } }`);
    };
    material.needsUpdate = true;
  }
  scene.traverse(({ material }) => [material].flat().forEach(m => m && light(m)));
  return () => map.dispose();
}
