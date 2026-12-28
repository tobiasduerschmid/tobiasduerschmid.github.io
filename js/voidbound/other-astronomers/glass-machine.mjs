// The calculating instrument of the Architects. Two sheets of glass stand open like a book. From each of the twelve by twelve places of the first a fibre of glass runs round behind to the same place of the second,
// and on its way it passes gates that part and join the light. Whatever is known goes in on the left; if the machine is right, the same comes out on the right.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { glassLight, workingHand } from './glass-hand.mjs';
import { roomSeenInTime, shadowOf } from './glass-mirror.mjs';
import { createPlate } from './glass-plate.mjs';
import { stand, track } from './glass-track.mjs';
import { opticsSize } from './light-fineness.mjs';
import { ease } from './sea.mjs';

/** The numbers of glass_grown.py: half a sheet, how far each is turned, how far from the middle it stands. */
const half = .235, turn = .62, out = .43, size = { wide:.47, high:.47, thick:.026 };
const at = [-1.6, -.75, 1.2], lamp = [-2.65, -1.35, 2.9], gold = [1, .54, .16], clear = [.45, .74, 1];
const twelve = 12, pitch = .0345, column = i => (i-5.5)*pitch, line = j => (5.5-j)*pitch;

/** The rows that go in: how many marks, on which line, and the second of the shot at which the hand has pressed them. */
const known = [[2, 2, 2.2], [3, 4, 3.4], [5, 6, 4.6], [7, 8, 5.8]];
/** The light starts when all is in. The second sheet answers line by line, with the words "and check the answers". */
const runs = 6.7, takes = 1.5, answers = i => 8.1+.72*i;

const frameOf = side => new T.Matrix4().makeRotationY(-side*turn).setPosition(side*out, .02, 0);
const marked = ([many, j]) => Array.from({ length:many }, (_, i) => [column(i+2), line(j)]);

/** Fibres as curves: each leaves the back of the first sheet, changes its neighbours twice in the gates, and comes home to the same place. */
function fibres() {
  const [left, right] = [-1, 1].map(frameOf), along = opticsSize(72,120), round = opticsSize(5,12), points = [], facing = [], where = [], index = [], from = new T.Vector3(), to = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), step = new T.Vector3(), before = new T.Vector3(), side = new T.Vector3(), up = new T.Vector3(), rings = [];
  const lit = new Map(known.flatMap(([many, j], row) => Array.from({ length:many }, (_, i) => [(i+2)+12*j, row])));
  for (let j = 0; j < twelve; j++) for (let i = 0; i < twelve; i++) {
    const place = new T.Vector3(column(i), line(j), -.013), first = points.length/3, row = lit.get(i+12*j) ?? -1;
    from.copy(place).applyMatrix4(left); to.copy(place).applyMatrix4(right);
    a.set(0, 0, -.42).transformDirection(left).multiplyScalar(.36).add(from); b.set(0, 0, -.42).transformDirection(right).multiplyScalar(.36).add(to);
    // In the middle the bundle is narrower, and every fibre has another neighbour than at the ends.
    const swap = (i*5+j*7)%12, lift = (j*5+i*7)%12, curve = t => {
      const u = 1-t, p = new T.Vector3().addScaledVector(from, u*u*u).addScaledVector(a, 3*u*u*t).addScaledVector(b, 3*u*t*t).addScaledVector(to, t*t*t), w = Math.sin(Math.PI*t)**2;
      const tight = .74, weave = .5*Math.sin(Math.PI*2*t)**2;
      p.y = p.y*(1-w*(1-tight))+(line(lift)-line(j))*.20*weave*w; p.z += (column(swap)-column(i))*.42*weave*w; return p; };
    for (let k = 0; k <= along; k++) {
      const t = k/along, p = curve(t); step.copy(curve(Math.min(1, t+.01))).sub(curve(Math.max(0, t-.01))).normalize();
      side.set(0, 1, 0).cross(step).normalize(); up.crossVectors(step, side);
      for (let r = 0; r < round; r++) { const q = r/round*2*Math.PI, c = Math.cos(q), s = Math.sin(q); facing.push(side.x*c+up.x*s, side.y*c+up.y*s, side.z*c+up.z*s); points.push(p.x, p.y, p.z); where.push(t, row, (i*7+j*13)%12/12); }
      if (k < along) for (let r = 0; r < round; r++) { const m = first+k*round, n = (r+1)%round; index.push(m+r, m+n, m+round+r, m+n, m+round+n, m+round+r); }
    }
    for (const t of [.10, .285, .5, .715, .90]) { const p = curve(t); before.copy(curve(t+.01)).sub(p).normalize(); rings.push(new T.Matrix4().lookAt(new T.Vector3(), before, new T.Vector3(0, 1, 0)).setPosition(p)); }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  shape.setAttribute('normal', new T.Float32BufferAttribute(facing, 3));
  shape.setAttribute('where', new T.Float32BufferAttribute(where, 3));
  shape.setIndex(index);
  return { shape, rings };
}

/** A fibre is nearly nothing until light runs through it: then it shines a little everywhere and most where the pulse is. */
const thread = around => new T.ShaderMaterial({
  uniforms:{ around:{ value:around }, thick:{ value:.0011 }, now:{ value:0 }, ready:{ value:new Float32Array(known.length) }, lamp:{ value:new T.Vector3(...lamp) } },
  vertexShader:`attribute vec3 where; uniform float thick; centroid varying vec3 seen,facing_,way; void main(){ vec4 p=modelMatrix*vec4(position+normal*thick,1.); seen=p.xyz-cameraPosition; facing_=mat3(modelMatrix)*normal; way=where; gl_Position=projectionMatrix*viewMatrix*p; }`,
  fragmentShader:`uniform samplerCube around; uniform float now,ready[${known.length}]; uniform vec3 lamp; centroid varying vec3 seen,facing_,way;
    void main(){
      vec3 d=normalize(seen), n=normalize(facing_); float rim=pow(max(0.,1.-abs(dot(d,n))),2.); vec3 light=textureLod(around,reflect(d,n),2.).rgb*(.12+.9*rim)+textureLod(around,refract(d,n,.75),2.).rgb*.35+vec3(.0012,.0034,.0036);
      // Along a thin round fibre a lamp shows as one long bright line, wherever it lies at the right angle.
      vec3 l=normalize(lamp-seen-cameraPosition), h=normalize(l-d); float line=pow(max(0.,dot(n,h)),18.); light+=vec3(1.,.72,.42)*line*.34+vec3(.25,.70,.68)*pow(max(0.,dot(n,normalize(vec3(.3,.75,-.6)-d))),10.)*.10;
      if (way.y > -.5) {
        // The pulse has a sharp front and leaves the fibre glowing behind it.
        float front=now*1.25-way.y*.06-way.z*.10, gone=front-way.x, pulse=exp(-gone*gone*260.), after=smoothstep(0.,.05,gone);
        // A narrow white-blue core inside a dimmer sheath. Let the amber
        // of the receiving plate show through as each strand comes to rest.
        float landing=smoothstep(.76,.99,way.x);
        vec3 sheath=mix(vec3(.018,.29,1.13),vec3(1.32,.56,.095),landing);
        light+=vec3(.32,.84,1.)*pulse*4.8+sheath*(.92*exp(-gone*gone*54.)+.48*after);
        // Charge each fibre from the mark the hand has already pressed.
        light+=vec3(.034,.46,1.)*ready[int(way.y+.5)]*.29*(1.-after)*exp(-clamp(way.x,0.,1.)*6.);
      }
      gl_FragColor=vec4(light,1.);
    }`,
});

/** Marks are little peaks of points, as in the great glass. */
function marks(places) {
  const out = [];
  let n = 7;
  const chance = () => (n = Math.imul(n, 1664525)+1013904223 >>> 0)/4294967296;
  for (const [x, y] of places) for (let i = 0; i < 260; i++) { const f = 2*chance()-1, top = Math.exp(-7*f*f), on = chance() < .6; out.push(x+f*.0165, y-.012+.030*(on ? top : top*chance()), (chance()-.5)*.006, on ? 1 : .5); }
  return new T.InstancedBufferAttribute(new Float32Array(out), 4);
}
/** The lattice of a sheet: a fine point in each of its places, and a line round them. */
function lattice() {
  const out = [], rim = 6*pitch+.004;
  for (let j = 0; j < twelve; j++) for (let i = 0; i < twelve; i++) out.push(column(i), line(j)-.010, 0, 1);
  for (let t = -rim; t < rim; t += .0016) for (const [a, b] of [[t, rim], [t, -rim], [rim, t], [-rim, t]]) out.push(a, b, 0, .5);
  return new T.InstancedBufferAttribute(new Float32Array(out), 4);
}

const way = track([
  [0, -.62, .16, 1.34, -.24, .0, 0, 34, 14, .01],
  [2.2, -.16, .125, 1.21, -.43, .045, .058, 29, 10, .004],
  [5.6, -.06, .08, 1.22, -.39, -.005, .062, 29, 10, 0],
  [8.3, .10, .06, 1.42, .05, .0, -.06, 34, 15, 0],
  [12.4, .26, .04, 1.24, .14, .01, 0, 34, 15, 0],
]);

// Brace against the instrument's curved bronze rail (glass_grown.py).
// Transfer the brace across the palm while the inner digits exchange rows.
const palm = track([
  [0, -.76, -.13, .28], [1.45, -.49, .030, .155],
  [2.2, -.448, .024, .112], [3.4, -.451, .020, .109],
  [4.6, -.451, .011, .106], [5.8, -.447, .006, .110],
  [6.25, -.46, -.005, .139], [7.2, -.69, -.26, .22], [8.4, -1.12, -.34, .36],
]);
function balance(seconds, high, x,y,z,spread) {
  const side = high ? 1 : -1;
  // Brief overlap at the handoff. Each thumb clears the frame before
  // tucking back and the next stroke plays against the supported palm.
  const down = high ? 1.93 : 3.67, up = high ? 3.91 : 5.94;
  const touch = ease(down-.45,down,seconds)*(1-ease(up,up+.34,seconds));
  const roll = Math.sin(3.5*seconds+side*.93);
  const around = .120+.036*spread+.022*roll;
  const height = high ? .154 : -.138, radius = half+.030;
  const edge = -radius*(1-Math.abs(height/radius)**5)**.2;
  const band = .0125+.006*Math.abs(Math.sin(2*Math.atan2(height,edge)))**3;
  return [
    T.MathUtils.lerp(x+around,edge,touch),
    T.MathUtils.lerp(y+side*(.125+.064*spread-.014*roll),height,touch),
    T.MathUtils.lerp(z-.033+.018*roll,band,touch),
  ];
}

// Uncurl, find the first cell, draw a short stroke toward the peaks,
// release the glass, then fold that finger back out of the way.
const stroke = track([
  [-.68, 0, -.055, .106], [-.24, .89, -.042, .083],
  [0, 1, -.031, 0], [.20, 1, -.013, 0], [.43, .65, -.055, .092], [.69, 0, -.06, .096],
]);
export function instrumentGesture(seconds) {
  const wrist = palm(seconds), [x,y,z] = wrist;
  const release = ease(known[2][2]+.48,known[3][2]-.2,seconds)*(1-ease(6.1,6.7,seconds));
  const tips = [0,1,2,3,4,5].map(i => {
    const spread = ease(.32+.08*i,1.32+.09*i,seconds)*(1-ease(6.06+.06*i,6.79+.08*i,seconds));
    if (i===0 || i===5) return balance(seconds, i===0, x,y,z,spread);
    const away = [.219,.239,.235,.210][i-1];
    const a = x+away-.042*(1-spread);
    const b = y+(2.5-i)*(.039+.027*spread)+[0,.003,.008,.015,0,0][i]*release;
    const c = z-(.046-.022*spread)+.010*Math.sin(seconds*3.1-i);
    const [,row,when] = known[i-1], [amount,shift,lift] = stroke(seconds-when);
    return [
      T.MathUtils.lerp(a,column(1)+shift,amount),
      T.MathUtils.lerp(b,line(row),amount),
      T.MathUtils.lerp(c,size.thick/2+lift,amount),
    ];
  });
  // The resting pair can form a second precision grip while the first
  // thumb is still supporting the stroke. Unfold before changing sides.
  for (const [thumb,finger,side,at] of [[5,4,-1,2.32],[0,1,1,4.76]]) {
    const t = seconds-at;
    const turn = ease(-.48,0,t)*(1-ease(.28,.76,t));
    if (!turn) continue;
    const slide = ease(-.08,.37,t);
    const pinch = [x+.177+.010*slide, y+side*(.153-.008*slide), z-.079+.007*slide];
    // The two thumb pads differ slightly in width. Compensate for the
    // turn of the egg-shaped cap as the two fingertips roll together.
    const gap = [(side<0 ? .01147 : .01181)-.00036*slide,-side*.0068,.00040];
    for (let k=0;k<3;k++) {
      tips[thumb][k] = T.MathUtils.lerp(tips[thumb][k],pinch[k],turn);
      tips[finger][k] = T.MathUtils.lerp(tips[finger][k],pinch[k]+gap[k],turn);
    }
  }
  return {wrist,tips};
}

export async function check({ renderer, room, world, panes, sparks, camera, lens, grown, glass, touched, bronze, researcher, ahead }) {
  const place = new T.Matrix4().makeRotationY(.04).setPosition(...at), desk = new T.Group(), { shape, rings } = fibres();
  desk.applyMatrix4(place);
  const body = new T.Mesh(grown.machine, bronze), eyelet = new T.TorusGeometry(.0034, .0009, opticsSize(6,12), opticsSize(14,24)), gates = new T.InstancedMesh(eyelet, new T.MeshStandardMaterial({ color:0x6e6147, roughness:.35, metalness:1 }), rings.length);
  rings.forEach((matrix, i) => gates.setMatrixAt(i, matrix));
  body.castShadow = body.receiveShadow = true;
  const light = new T.SpotLight(0xffb068, 14, 6, .8, .8, 2), glow = [-1, 1].map(side => { const one = new T.PointLight(0xffb25e, 0, 2, 2); one.position.set(side*.33, .04, .20).applyMatrix4(place); return one; }), running = new T.PointLight(0x62caff, 0, 3, 2), from = new T.PointLight(0xffc48a, 2.6, 3, 2), back = new T.PointLight(0x439eea, 7.45, 4, 2);
  light.position.set(...lamp);
  light.target.position.set(...at);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.bias = -.0005;
  back.position.set(at[0]+.7, at[1]+.7, at[2]-1.1);
  desk.add(body, gates);
  world.add(desk, light, light.target, back, running, from, ...glow);
  from.position.set(at[0]-.95, at[1]+.40, at[2]+1.05);
  const around = await roomSeenInTime(renderer, world, [at[0], at[1], at[2]+.5]), threads = new T.Mesh(shape, thread(around.texture)), shadow = shadowOf(researcher.root, lamp, at, 42);
  desk.add(threads);
  const sheets = [-1, 1].map(side => {
    const plate = createPlate({ lens, shape:glass.clean.clone().scale(size.wide/.3, size.high/.3, size.thick/.018), touched, around:around.texture, size, contacts:side < 0 ? known.length : 0, fineWriting:true }), look = plate.look, matrix = frameOf(side).premultiply(place);
    plate.shadeBy(shadow);
    look.rim.value.setRGB(1.15, .60, .19);
    look.mist.value.setRGB(.012, .046, .148);
    look.lampLight.value.setRGB(.014, .009, .005);
    look.lampFrom.value.set(...lamp).applyMatrix4(matrix.clone().invert());
    look.worn.value = .5;
    const net = plate.draw(lattice(), { ink:clear, speck:.0004, twinkle:.2 }), rows = known.map(row => plate.draw(marks(marked(row)), { ink:gold, speck:.00050, twinkle:.3 }));
    // Beside each line that has come back stands one clear light: right.
    const right = known.map(([, j]) => plate.draw(new T.InstancedBufferAttribute(new Float32Array(Array.from({ length:60 }, (_, i) => { const a = i*2.39996, r = .0046*Math.sqrt((i+.5)/60); return [column(10)+r*Math.cos(a), line(j)+r*Math.sin(a), 0, 1]; }).flat()), 4), { ink:clear, speck:.0004, twinkle:0 }));
    net.material.uniforms.flood.value.setScalar(.34);
    panes.add(plate.pane);
    sparks.add(plate.sparks);
    return { plate, matrix, rows, right, side };
  });
  let shown = false;
  ahead.push(renderer => { if (shown) shadow.draw(renderer); });
  const hand = workingHand(researcher,sheets[0].matrix);
  glassLight(researcher, sheets[0].matrix, size, 1.16);
  const warm = new T.Color(1, .55, .2).multiplyScalar(.9), dim = new T.Color(.004, .009, .010), water = new T.Color(.006, .062, .152);

  function update({ seconds, time }) {
    room.illuminate(warm, dim, water);
    stand(camera, way(seconds), place);
    const {wrist,tips} = instrumentGesture(seconds);
    const uniforms = threads.material.uniforms;
    uniforms.now.value = (seconds-runs)/takes;
    let sum = [0, 0];
    for (const { plate, matrix, rows, right, side } of sheets) {
      plate.stand(matrix, camera);
      known.forEach(([many, , second], i) => {
        const began = side < 0 ? second : answers(i), there = ease(began, began+.30, seconds), fresh = there*(1-ease(began+.3, began+1.6, seconds));
        if (side < 0) {
          uniforms.ready.value[i] = there;
          plate.contact(i,tips[i+1],seconds-began);
        }
        rows[i].material.uniforms.flood.value.setScalar(1.34*there+1.0*fresh);
        right[i].material.uniforms.flood.value.setScalar(side < 0 ? 0 : 1.1*ease(began+.32, began+.62, seconds));
        sum[+(side > 0)] += many*there/17;
      });
    }
    glow.forEach((one, i) => { one.intensity = .55*sum[i]; });
    // The light that runs through the fibres falls on everything beside them, and its brightest place goes along with the front.
    const front = uniforms.now.value, fills = ease(0, .25, front)*(1-.55*ease(1, 1.5, front)), t = Math.min(1, Math.max(0, front)), arc = Math.sin(Math.PI*t);
    running.intensity = 2.4*fills;
    running.color.setRGB(.125+.80*ease(.77,1,front), .60, 1-.80*ease(.77,1,front));
    running.position.set(-.40+.80*t, .03, -.06-.27*arc).applyMatrix4(place);
    hand(time,wrist,tips);
  }
  const parts = [desk, light, back, running, from, ...glow, ...sheets.flatMap(({ plate }) => [plate.pane, plate.sparks])];
  return { update, show(on) { shown = on; for (const part of parts) part.visible = on; }, dispose() { around.dispose(); shadow.dispose(); } };
}
