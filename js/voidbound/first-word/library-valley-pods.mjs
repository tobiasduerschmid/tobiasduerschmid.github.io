import { developing, head, lights, mostLamps, setting } from './library-valley-light.mjs';
import { createStore } from './library-valley-passes.mjs';

// The pods with which people go down to the library, seven metres long between monoliths of a kilometre. It is the same machine that stands in the hangar. They have a depth of their own: whatever has been
// drawn before stands behind them.

// --- The model -------------------------------------------------------------------------------------------------------------------
/** The model on each graphics card, once it is there. It is large, and only one shot needs it, so it is a painter of its own that draws nothing: that shot waits for it, and the first picture of the clip does not. */
const models = new WeakMap();
/** The model on this card, for other painters that show the pod: { array, many, maps }. Undefined as long as it is not there. */
export const podModel = gl => models.get(gl);
const file = name => new URL(`../../../assets/voidbound/film/first-word-pod${name}`, import.meta.url).href;
/** Its pictures. The pod is never large in the film, so live/tools/hangar/pod_small.py has made them small, and upside down: some browsers would stop the film to do that. */
const kept = ['colour', 'roughness', 'metal', 'shine'];
async function fetched(name) {
  const answer = await fetch(file(name));
  if (!answer.ok) throw new Error(`The pod has no file ${name}`);
  return answer;
}
async function loadModel() {
  const picture = async name => [name, await createImageBitmap(await (await fetched(`-${name}-small.webp`)).blob(), { premultiplyAlpha:'none', colorSpaceConversion:'none' })];
  const [about, corners, ...pictures] = await Promise.all([fetched('.json').then(one => one.json()), fetched('.bin').then(one => one.arrayBuffer()), ...kept.map(picture)]);
  return { parts:about.parts, corners, pictures };
}
export function createPodModel(gl) {
  const store = createStore(gl);
  let loading, loaded, failed;
  function uploadCorners({ parts, corners }) {
    const array = store.array(), many = parts.index.count;
    gl.bindVertexArray(array);
    store.buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(corners, parts.index.offset, many));
    store.buffer(gl.ARRAY_BUFFER, new Uint8Array(corners, 0, parts.index.offset));
    [[parts.position, gl.FLOAT, 12], [parts.normal, gl.BYTE, 4], [parts.uv, gl.UNSIGNED_SHORT, 4]].forEach(([{ size, offset }, kind, step], place) => {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, size, kind, kind !== gl.FLOAT, step, offset);
    });
    gl.bindVertexArray(null);
    return { array, many };
  }
  function uploadPicture([name, picture]) {
    const texture = store.texture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, name === 'colour' ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    picture.close();
    return [name, texture];
  }
  return {
    pictures:[],
    advance() {
      loading ??= loadModel().then(one => { loaded = one; }, error => { failed = error; });
      if (failed) throw failed;
      if (!loaded) return false;
      models.set(gl, { ...uploadCorners(loaded), maps:Object.fromEntries(loaded.pictures.map(uploadPicture)) });
      return true;
    },
    draw() {},
    release() {
      models.delete(gl);
      store.release();
    },
  };
}

// --- How it looks ----------------------------------------------------------------------------------------------------------------
const vertex = `${head}
layout(location=0) in vec3 position; // in metres: to the right, ahead, and up from the ground on which it can stand
layout(location=1) in vec4 normal_;
layout(location=2) in vec2 uv_;
uniform mat3 look;
uniform vec4 lens;
uniform vec3 away;  // from the camera to the middle of the pod, in metres
uniform vec3 at;    // its middle in the crater, in kilometres
uniform mat3 axes;  // its own ways to the right, up, and back
out vec3 place;
out vec3 aboard;
out vec3 normal;
out vec2 uv;
void main() {
  vec3 p=axes*vec3(position.x,position.z-1.6,-position.y), v=(away+p)*look;
  aboard=position; place=at+p*.001; normal=axes*vec3(normal_.x,normal_.z,-normal_.y); uv=uv_;
  gl_Position=vec4(v.xy*lens.xy,(-v.z*(40000.+.6)-2.*40000.*.6)/(40000.-.6),-v.z);
}`;
const fragment = `${head}
in vec3 place;
in vec3 aboard;
in vec3 normal;
in vec2 uv;
out vec4 color;
uniform vec3 eye;
uniform mat3 axes;
uniform float lit; // the light in the cabin, and the lamps on the hull
uniform sampler2D colour;
uniform sampler2D roughness;
uniform sampler2D metal;
uniform sampler2D shine;
${setting}
${lights}
${developing}
// A lamp of its own hull at Q, in metres: what it gives to a place whose surface looks to N, both told as the model is.
float ownLamp(vec3 q,vec3 n) {
  vec3 d=q-aboard;
  float far=dot(d,d)+.12;
  return max(0.,dot(n,d)/sqrt(far)+.06)/far;
}
// The lamps of the other pod. Its own one hangs under its bow, and nobody sees what that lights: it would only make the nose white.
vec3 othersLampOn(vec4 one,vec3 p,vec3 n) { return min(vec3(.55),smoothstep(.006,.012,distance(one.xyz,p))*smallLampOn(one,p,n)); }
void main() {
  vec3 n=normalize(normal), to=normalize(eye-place), albedo=texture(colour,uv).rgb, shines=texture(shine,uv).rgb;
  float rough=texture(roughness,uv).r, bare=texture(metal,uv).r;
  // Deep in the bells of the engines it is dark.
  float axis=length(vec2(abs(aboard.x)-.85,aboard.z-1.176)), open_=1.-.88*smoothstep(.56,.38,axis)*step(aboard.y,-2.4);
  // Far away a sharp glint is smaller than a pixel. It gets wider instead of sparkling.
  float in_=max(0.,dot(n,lampWay)), gold=platesAt(place,0.), open=gold > 0. ? overRim(place.xz,place.y)*unshaded(place,n) : 0., tight=mix(mix(90.,7.,rough),5.,smoothstep(.03,.25,length(eye-place)));
  vec3 half_=normalize(lampWay+to), r=reflect(-to,n), mirrors=mix(vec3(.04),albedo,bare);
  vec3 c=goldKey*.16*gold*open*(albedo*in_*(1.-.8*bare)+mirrors*in_*pow(max(0.,dot(n,half_)),tight)*(.02*tight+.3));
  // The lit wall of stone beside it throws its gold back, and what is polished mirrors it.
  c+=goldKey*vec3(1.,.66,.40)*gold*(albedo*.060*(.6-.6*n.x)+mirrors*.13*(1.-.6*rough)*smoothstep(.1,.9,-r.x)*smoothstep(-.5,.2,r.y));
  c+=(albedo*starlight(n)+mirrors*starlight(r)*.5)*vec3(.80,.62,.56)+albedo*(${Array.from({ length:mostLamps }, (_, i) => `othersLampOn(smallLamps[${i}],place,n)`).join('+')}+floodOn(place,n));
  // When the gold goes, the pod lights itself: white lamps on the roof wash over its plates, and the two bars at the stern shine down on the engines. So one still sees in the dark what flies there.
  vec3 own=normalize(vec3(dot(n,axes[0]),-dot(n,axes[2]),dot(n,axes[1])));
  c+=lit*(1.-.85*min(1.,gold*1.7))*albedo*(whiteKey*.26*(ownLamp(vec3(-1.,-2.7,3.9),own)+ownLamp(vec3(1.,-2.7,3.9),own)+ownLamp(vec3(0.,1.6,3.9),own))+vec3(1.,.50,.17)*.9*(ownLamp(vec3(-.85,-3.75,2.15),own)+ownLamp(vec3(.85,-3.75,2.15),own)));
  // Behind the windows one sees the cabin. No light from outside falls on it, it has its own.
  c=mix(c*open_,albedo*vec3(1.,.72,.45)*1.6*lit,shines.r)+lit*(shines.g*vec3(1.,.42,.10)*.9+shines.b*vec3(.9,.96,1.)*1.4);
  color=vec4(developed(c),1.);
}`;

const unit = v => v.map(x => x/Math.hypot(...v)), cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
/** The ways of a pod whose BOW points somewhere, and that lies on its side by ROLL. */
function axesOf(bow, roll = 0) {
  const back = unit(bow).map(v => -v), level = unit(cross([0, 1, 0], back)), upright = cross(back, level), c = Math.cos(roll), s = Math.sin(roll);
  return [...level.map((v, i) => c*v+s*upright[i]), ...level.map((v, i) => c*upright[i]-s*v), ...back];
}

export function createPods(gl, programs, tell) {
  const pass = programs.ask(fragment, vertex);
  return {
    pass,
    /** Draws the PODS { at, bow, roll, lit } as a camera sees them that stands at EYE. The program has been told everything about the light and the camera, and has its first pictures on units before FIRST. */
    draw({ eye }, pods, first) {
      const model = models.get(gl);
      if (!model) return;
      tell.pictures(pass, model.maps, first);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.bindVertexArray(model.array);
      for (const { at, bow, roll, lit = 1 } of pods) {
        tell.numbers(pass, { at, away:at.map((v, i) => 1000*(v-eye[i])), lit });
        tell.turn(pass, 'axes', axesOf(bow, roll));
        gl.drawElements(gl.TRIANGLES, model.many, gl.UNSIGNED_INT, 0);
      }
      gl.bindVertexArray(null);
    },
  };
}
