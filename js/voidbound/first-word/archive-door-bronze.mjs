// The bronze of the door: the frame before the pane with its line of light and twelve digits of nacre, the rim around the opening, four hooks, and what the pane carries itself. tools/door_model.py has built it and says what each part is for.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { readStuff } from './archive-stuff.mjs';
import { nacre } from '../other-astronomers/materials.mjs';
import { mirroredByMetal } from './archive-crater.mjs';
import { madeOf } from './archive-made.mjs';
import { readNets, readSheet, readSurfaces } from './archive-net.mjs';

const real = v => Number(v).toFixed(5);
/** Where things are in door_model.py: the middle line of the frame, how far the digits are from each other, the bottom of the bowls in which they lie and how round these are, and the ring of light on each boss. */
const middle = -.02, post = .660, lower = -.318, upper = .022, every = 1.70*(.656-.065)/11, face = .24, bottom = .2636, bowl = .0306, ring = .0356;
/** So far the hooks turn away from the glass, and so far they come up while they do, because their feet have to get over the frame. */
const opens = 45*Math.PI/180, lifts = .017;
/** The stuffs, by their numbers in door_model.py. Old bronze is dark, and where hands or other bronze have touched it, it shines. */
const old = { colour:[.225, .134, .066], rough:.44, metal:1, bronze:true };
const looks = {
  1:old, 2:old, 5:old, 7:old, 3:{ colour:[.030, .034, .036], rough:.16, tile:'coat', lean:.02 },
  4:{ colour:[.012, .012, .013], rough:.62, tile:'coat', lean:.08 }, 6:{ colour:[.62, .57, .53], rough:.22, tile:'coat', lean:.02 },
};
/**
 * What lights the bronze besides the lamps. The thread of light in the pane shines on all that is near it, and when the digits in the glass wake, the whole pane does. The blue night of the hall comes up from below, and the blue stones of the crater, which stand around behind it,
 * draw a thin line along its upper edges. And the frame has a light of its own: it runs through
 * the groove from the middle of the lower bar both ways, around the bosses, and together again above, bright at its head and dying away behind it.
 */
const besideTheLamps = `uniform vec4 thread; uniform float shines, filled;
  // How much of a light from a way TO bronze of this kind throws to us: old metal has a broad shine.
  vec3 shone(vec3 own,vec3 there,vec3 looks,vec3 to) { vec3 half_=normalize(to+normalize(cameraPosition-there)); return own*(.35*max(0.,dot(looks,to))+1.9*pow(max(0.,dot(looks,half_)),22.)*step(0.,dot(looks,to)+.1)); }
  vec3 fromThePane(vec3 own,vec3 there,vec3 looks) {
    vec3 a=vec3(thread.x,0.,-thread.y), way=normalize(vec3(thread.z,-1.,0.)), to=a+way*clamp(dot(there-a,way),0.,thread.w)-there; float far_=length(to);
    vec3 inside=vec3(clamp(there.x,-.60,.56),clamp(there.y,-.27,-.03),.12)-there;
    return shone(own,there,looks,to/far_)*shines*vec3(.80,.93,1.)*.0105/(far_*far_+.010)+shone(own,there,looks,normalize(inside))*filled*vec3(.30,.55,.80)*.10
      +shone(own,there,looks,normalize(vec3(-.55,-.42,.72)))*vec3(.18,.33,.72)*.16+shone(own,there,looks,normalize(vec3(.75,-.30,.55)))*vec3(.16,.30,.62)*.07
      +(.25+own)*vec3(.10,.27,1.)*1.9*pow(1.-max(0.,dot(looks,normalize(cameraPosition-there))),3.)*smoothstep(.10,.70,looks.y);
  }`;
const runningLight = `${besideTheLamps} uniform float gleam, awake[12];
  // How far the light has to go until it is here, 0 to 1, and how far this place is from its line.
  vec2 lineAt(vec2 p) {
    vec2 q=vec2(abs(p.x-(${real(middle)})),p.y); float low=abs(q.y-(${real(lower)})), high=abs(q.y-${real(upper)}), side=abs(q.x-${real(post)}); const float all=${real(2*post+upper-lower)};
    if (side < .05 && low < .05) { vec2 d=q-vec2(${real(post)},${real(lower)}); return vec2((${real(post)}+.5*(d.x+d.y))/all,abs(length(d)-${real(ring)})); }
    if (side < .05 && high < .05) { vec2 d=q-vec2(${real(post)},${real(upper)}); return vec2((${real(post+upper-lower)}+.5*(d.y-d.x))/all,abs(length(d)-${real(ring)})); }
    return side < min(low,high) ? vec2((${real(post-lower)}+q.y)/all,side) : low < high ? vec2(q.x/all,low) : vec2((${real(2*post+upper-lower)}-q.x)/all,high);
  }
  vec3 glowing(int what,vec3 at,vec3 own,vec3 there,vec3 looks) {
    vec2 l=lineAt(at.xy); float behind=gleam*1.08-l.x, on=step(.001,gleam), stays=on*smoothstep(0.,.05,behind), uneven=.5+.5*sin(l.x*97.+sin(l.x*41.)*3.+1.)*sin(l.x*263.+2.), cooled=exp(-max(0.,behind)/.30);
    // The line is glass with clouds in it, thickest in its middle. It keeps a little of the light that has gone through.
    if (what == 3) return (on*smoothstep(-.003,.010,behind)*exp(-max(0.,behind)/.060)*vec3(6.5,4.6,2.5)+stays*(.035+.30*cooled)*(.35+.9*uneven)*vec3(1.,.60,.26))*exp(-l.y*l.y/.0000062);
    float n=clamp(floor((at.x-(${real(middle)}))/${real(every)}+6.),0.,11.); vec2 d=at.xy-vec2(${real(middle)}+(n-5.5)*${real(every)},${real(lower)}); float before=step(${real(face)},at.z);
    return fromThePane(own,there,looks)+own*before*((on*smoothstep(-.035,.030,behind)*exp(-max(0.,behind)/.060)*3.4+stays*(.03+.24*cooled)*uneven)*exp(-l.y/.0085)*vec3(1.,.62,.28)+awake[int(n)]*1.5*exp(-dot(d,d)/.00026)*max(0.,looks.z)*vec3(1.,.80,.52));
  }`;
const plainLight = `${besideTheLamps} vec3 glowing(int what,vec3 at,vec3 own,vec3 there,vec3 looks) { return fromThePane(own,there,looks); }`;

/** One of the twelve digits as a piece of nacre in its bowl: a button, and a hand that leaves it. It is as round as the bowl. */
function inlay(hour) {
  const group = new T.Group(), a = hour*Math.PI/6, material = nacre({ scale:.10, emissive:new T.Color(1, .93, .86), emissiveIntensity:0, roughness:.6 }), button = new T.SphereGeometry(.0052, 28, 20), hand = new T.CapsuleGeometry(.0017, .0125, 8, 16);
  // Its middle is that of the whole digit, not of the button.
  hand.rotateZ(-a).translate(Math.sin(a)*.0026, Math.cos(a)*.0026, 0);
  button.translate(-Math.sin(a)*.0052, -Math.cos(a)*.0052, 0);
  for (const shape of [button, hand]) {
    const at = shape.attributes.position;
    for (let i = 0; i < at.count; i++) at.setZ(i, .62*at.getZ(i)+bowl-Math.sqrt(bowl**2-at.getX(i)**2-at.getY(i)**2)+.0008);
    shape.computeVertexNormals();
    group.add(Object.assign(new T.Mesh(shape, material), { receiveShadow:true }));
  }
  group.position.set(middle+(hour-5.5)*every, lower, bottom);
  return { group, material };
}

/**
 * The bronze as { root, ready, live(now), dispose }. NOW is what doorAt says. It is there at once and empty; `ready` is done when it has been loaded.
 */
export function createDoorBronze({ renderer }) {
  const root = new T.Group(), carried = new T.Group(), light = { thread:{ value:new T.Vector4() }, shines:{ value:0 }, filled:{ value:0 } }, gleam = { value:0 }, awake = { value:new Array(12).fill(0) }, digits = Array.from({ length:12 }, (_, hour) => inlay(hour)), hooks = [], mine = [];
  root.add(carried, ...digits.map(({ group }) => group));
  async function load() {
    const [nets, surfaces, sheet, bronze] = await Promise.all([readNets('first-word-archive-door'), readSurfaces(), readSheet('first-word-archive-door-wear', renderer), readStuff(renderer)]);
    const [material, plain] = [runningLight, plainLight].map(glow => Object.assign(madeOf({ looks, sheet, surfaces, around:mirroredByMetal(), uniforms:{ ...light, gleam, awake }, glow, bronze }), { envMapIntensity:2 }));
    const meshOf = (shape, one = plain) => Object.assign(new T.Mesh(shape, one), { castShadow:true, receiveShadow:true });
    root.add(meshOf(nets.frame, material), meshOf(nets.rim));
    carried.add(meshOf(nets.fittings));
    for (const x of [middle-post, middle+post]) for (const y of [lower, upper]) {
      // Closed, each points to the middle of the glass. Two of them are mirror images of the others.
      const angle = Math.atan2(y === lower ? 1 : -1, x < 0 ? 1 : -1), side = (x < 0) === (y === lower) ? 1 : -1, hook = meshOf(nets.hook);
      hook.scale.y = side;
      hook.userData = { angle, side, pair:+(y === upper), x, y };
      hooks.push(hook);
      root.add(hook);
    }
    mine.push(material, plain, sheet, ...Object.values(nets));
  }
  return {
    root, ready:load(),
    live({ runs, wake, wave, hooks:turned, moved, enters, goes, shines }) {
      gleam.value = runs;
      light.thread.value.set(enters[0], enters[2], goes, .38);
      light.shines.value = shines;
      // While the pane is gone it lights nothing here any more.
      light.filled.value = Math.min(1, wave)*Math.max(0, 1+moved[0]/.8);
      carried.position.set(...moved);
      // They wake one after the other, bright at first, and then stay softly lit.
      digits.forEach(({ material }, hour) => { const since = wake*13-hour, on = T.MathUtils.smoothstep(since, 0, .9); awake.value[hour] = material.emissiveIntensity = on*(.30+1.5*Math.exp(-Math.max(0, since-.6)*.9)); });
      for (const hook of hooks) {
        const { angle, side, pair, x, y } = hook.userData, share = turned[pair];
        hook.rotation.z = angle+side*opens*share;
        hook.position.set(x, y, face+lifts*T.MathUtils.smoothstep(share, 0, .7));
      }
    },
    dispose() { for (const thing of mine) thing.dispose(); for (const { group, material } of digits) { material.dispose(); group.traverse(({ geometry }) => geometry?.dispose()); } },
  };
}
