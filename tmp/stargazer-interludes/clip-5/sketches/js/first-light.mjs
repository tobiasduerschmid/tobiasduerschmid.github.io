// The first light of another universe, calculated as real waves (film/firstlight/light.py) and laid into the scene as a stack of films.
// The light runs in a sheaf of thin films, one behind the other. Every film is one picture, seen from the camera of the shot with a margin at
// its sides, on a net of points that says where in space the film hangs. So the camera may move a little and near films pass before far ones.
// Each point of the net knows when the front of the light arrives there: growing, standing and going out happen here, not in the pictures.
//
//   const light = await firstLight({ size:'live' });       // or 'master' for the recorder, 'auto' to let the lens decide
//   scene.add(light.root);
//   light.show(seconds);                                    // seconds since the light was born; before 0 there is nothing
//   light.show(seconds, { stands:1e9 });                    // held like a photograph
//   light.show(seconds, { stands:1e9, number:1, counted:[1, .3, 0] });
//                                                           // with the number: knots of light in groups of one, four and nine along one strand.
//                                                           // NUMBER fades the strand in, COUNTED says how bright each group shines: raise them with the words
//   light.lamps(seconds)                                    // how much of it shines near the source, in the middle and far out, 0 to 1 each
//   light.plan.knots                                        // where the knots are: [pixel x, pixel y, metres from the source] at 1920 x 1080, group by group
import * as T from '/three/three.module.js';
import { film } from '/js/light-fineness.mjs';

const ease = (from, to, x) => { const t = Math.max(0, Math.min(1, (x - from)/(to - from))); return t*t*(3 - 2*t); };

/** STANDS: until when the source shines. GOES: how fast the end of the light runs after its beginning, metres a second. MELT: seconds from one state of the medium to the next. */
const usual = { size:'auto', folder:'/assets/first-light/', power:1, stands:2, goes:46, melt:1.1 };

async function data(address) {
  const answer = await fetch(address);
  if (!answer.ok) throw Error(answer.status + ' ' + address);
  return answer;
}

async function picture(address, { size:[width, height] }, fine) {
  if (fine) {
    const map = new T.DataTexture(new Uint32Array(await (await data(address + '.bin')).arrayBuffer()), width, height, T.RGBFormat, T.UnsignedInt5999Type);
    map.internalFormat = 'RGB9_E5';
    return Object.assign(map, { magFilter:T.LinearFilter, minFilter:T.LinearFilter, generateMipmaps:false, needsUpdate:true });
  }
  const map = new T.Texture(await createImageBitmap(await (await data(address + '.webp')).blob(), { colorSpaceConversion:'none', premultiplyAlpha:'none' }));
  return Object.assign(map, { flipY:false, magFilter:T.LinearFilter, minFilter:T.LinearMipmapLinearFilter, generateMipmaps:true, anisotropy:4, needsUpdate:true });
}

/** The part of a film that holds light: two triangles for every lit cell of the net. */
function net(plan, one, depth, late) {
  const { columns, rows, wide, high, eye:{ at, right, up, ahead, broad, tall } } = plan, across = columns + 1;
  const [left, top] = one.box, cell = [wide/columns, high/rows], bits = one.lit.match(/../g).map(pair => parseInt(pair, 16));
  const place = new Float32Array(across*(rows + 1)*3), spot = new Float32Array(across*(rows + 1)*2), index = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) {
    const n = j*across + i, x = (2*i/columns - 1)*broad, y = (1 - 2*j/rows)*tall;
    for (let k = 0; k < 3; k++) place[3*n + k] = at[k] + (ahead[k] + x*right[k] + y*up[k])*depth[n];
    spot[2*n] = (i - left)*cell[0]/one.size[0]; spot[2*n + 1] = (j - top)*cell[1]/one.size[1];
    const c = j*columns + i;
    if (i < columns && j < rows && bits[c >> 3] >> 7 - (c & 7) & 1) index.push(n, n + across, n + 1, n + 1, n + across, n + across + 1);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.BufferAttribute(place, 3));
  shape.setAttribute('uv', new T.BufferAttribute(spot, 2));
  shape.setAttribute('arrives', new T.BufferAttribute(late, 1));
  return shape.setIndex(index);
}

const vertexShader = `
  attribute float arrives; uniform vec3 source; varying vec2 at; varying float arrival, metres;
  void main(){ at=uv; arrival=arrives; metres=distance(position,source); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;

const fragmentShader = `
  uniform sampler2D now, next; uniform float moment, stands, goes, power, melt, top, number, quiet; uniform vec3 counted; uniform vec2 between; varying vec2 at; varying float arrival, metres;
  vec3 light(sampler2D from) {
    vec3 c=texture2D(from,at).rgb;
    #ifdef CODED
      c*=c; c*=c*top;
    #endif
    return c;
  }
  void main(){
    vec3 c=light(now);
    #ifdef ALIVE
      c=mix(c,light(next),melt);
    #endif
    // The crowded light leads, the thin light follows. The front itself is a little brighter than what stands behind it.
    float strong=clamp(dot(c,vec3(.3,.5,.2))*2.5,0.,1.), since=moment-arrival-.05*(1.-strong);
    float grown=smoothstep(0.,.07,since)*(1.+.9*exp(-max(since,0.)*13.));
    float gone=smoothstep(0.,.20,moment-stands-metres/goes-.05*strong);
    #ifdef NUMBER
      // One, four, nine: each group of knots has its own brightness.
      float share=number*(.10+.90*mix(counted.x,mix(counted.y,counted.z,smoothstep(-.25,.25,metres-between.y)),smoothstep(-.25,.25,metres-between.x)));
    #else
      // While the number shows, its neighbours step back.
      float share=mix(1.,quiet,number);
    #endif
    gl_FragColor=vec4(c*(power*share*grown*(1.-gone)),1.);
  }`;

export async function firstLight(options = {}) {
  const how = { ...usual, ...options }, fine = how.size === 'master' || how.size === 'auto' && film.ultra, folder = how.folder + (fine ? 'master/' : 'live/');
  const plan = await (await data(folder + 'stack.json')).json(), points = (plan.columns + 1)*(plan.rows + 1);
  const numbers = new Float32Array(await (await data(folder + 'net.bin')).arrayBuffer()), versions = plan.versions ?? ['a'], films = plan.films;
  const groups = plan.groups ?? [[0, 0], [0, 0], [0, 0]];
  const root = new T.Group(), shared = { moment:{ value:-1 }, stands:{ value:how.stands }, goes:{ value:how.goes }, power:{ value:how.power }, melt:{ value:0 }, top:{ value:plan.top }, source:{ value:new T.Vector3(...plan.source) },
    number:{ value:0 }, counted:{ value:new T.Vector3(1, 1, 1) }, between:{ value:new T.Vector2((groups[0][1] + groups[1][0])/2, (groups[1][1] + groups[2][0])/2) } };
  const parts = await Promise.all(films.map(async (one, i) => ({ one, i, maps:await Promise.all(versions.map(version => picture(folder + one.name + version, one, fine))) })));
  const meshes = parts.map(({ one, i, maps }) => {
    const slice = where => numbers.slice(where*points, (where + 1)*points);
    const material = new T.ShaderMaterial({
      uniforms:{ ...shared, now:{ value:maps[0] }, next:{ value:maps[1] ?? maps[0] }, quiet:{ value:one.quiet ?? 1 } },
      defines:{ ...!fine && { CODED:1 }, ...maps.length > 1 && { ALIVE:1 }, ...one.only === 'number' && { NUMBER:1 } }, vertexShader, fragmentShader,
      transparent:true, depthWrite:false, side:T.DoubleSide, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneFactor, blendEquation:T.AddEquation,
    });
    const mesh = new T.Mesh(net(plan, one, slice(i), slice(films.length + i)), material);
    Object.assign(mesh, { frustumCulled:false, renderOrder:40 }); Object.assign(mesh.userData, { throwsShadow:false, maps, stream:one.stream, only:one.only });
    root.add(mesh);
    return mesh;
  });
  /** How bright the light is METRES away from the source. */
  const at = (metres, seconds, stands = shared.stands.value) => { const since = seconds - metres/plan.speed; return ease(0, .09, since)*(1 + .5*Math.exp(-Math.max(since, 0)*13))*(1 - ease(0, .20, seconds - stands - metres/how.goes)); };
  return {
    root, plan, uniforms:shared,
    /** The light as it is SECONDS after its birth. */
    show(seconds, { stands = how.stands, number = 0, counted = [1, 1, 1] } = {}) {
      shared.moment.value = seconds; shared.stands.value = stands; shared.number.value = number; shared.counted.value.set(...counted);
      for (const mesh of meshes) if (mesh.userData.only === 'number') mesh.visible = number > 0; root.visible = seconds > 0 && at(24, seconds) + at(0, seconds) > 0;
      // From one state of the medium to the next and back.
      const way = Math.max(0, seconds)/how.melt % (2*(versions.length - 1) || 1), place = Math.min(way, 2*(versions.length - 1) - way), from = Math.min(Math.floor(place), versions.length - 2);
      if (versions.length > 1) { shared.melt.value = place - from; for (const { material, userData:{ maps } } of meshes) { material.uniforms.now.value = maps[from]; material.uniforms.next.value = maps[from + 1]; } }
    },
    lamps:seconds => ({ born:at(1, seconds), middle:at(10, seconds), old:at(18, seconds) }),
    dispose() { for (const { geometry, material, userData } of meshes) { geometry.dispose(); material.dispose(); userData.maps.forEach(map => map.dispose()); } },
  };
}
