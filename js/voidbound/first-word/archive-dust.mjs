import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { disc } from '../other-astronomers/light-blur.mjs';
import { floatingFlake, grains, lockPlace, lockWays } from './archive-dust-lock.mjs';
import { fogLook, fogNow } from './archive-fog.mjs';
import { stirring, touchedPlace, touches, wakePlace, wayOf } from './archive-dust-wakes.mjs';
import { moonAt } from './archive-light.mjs';
import { soft } from '../cold-plates-cameras.mjs';
import { onDescent, when } from './glass-scenes.mjs';
import { real, window_ } from './hall-measures.mjs';

// The dust that floats in the gas of the archive. It is hardly there: most motes are finer than anybody could see, and only where a light goes past a few of them glow, most of all when we look towards it. Now and then a flake turns and
// flashes. They drift with the same slow currents as the fog, see archive-fog.mjs, there are more of them where it is dense, and they go with it where a hand or a body goes by. None is round: they are crumbs, scales and threads. One that is not where our
// lens is sharp has no border at all, and near us it is hardly there, or all of them would be soap bubbles.
//
// Hands and boots leave wakes, and what somebody touches after so long a time gives off a small cloud, see archive-dust-wakes.mjs. The other motes stand in a box around us that repeats itself. So there are always enough of them near, and one that we have passed is still where it was.

/** How many there are, by fineness, and how large their boxes are: many small ones around us, and few large ones as far as one can see such a thing at all. */
const fields = [{ box:4.8, many:[1250, 3030, 6320], size:1 }, { box:26, many:[720, 2070, 4300], size:2.4 }], inWakes = [900, 2000, 4000], fromTouches = [600, 1300, 2600], inTheShaft = [750, 1780, 3880];

/** Where a mote of the hall is. The box repeats itself around us, so that each stays where it is while we go past it. */
const hallPlace = /* glsl */`
float grainAt(out vec3 p,out vec3 goes) {
  vec3 home=seed.xyz*box-vec3(0.,.003+.007*seed.w*seed.w,0.)*clock+fogTravelled(); home=eyeAt+mod(home-eyeAt+.5*box,box)-.5*box; goes=vec3(0.);
  p=home+fogDrift(home).xyz+.05*drift(home,clock); p+=fogTaken(p).xyz;
  return (1.-smoothstep(.34*box,.49*box,distance(home,eyeAt)))*(.25+.75*min(fogAt(p,.1),2.5));
}`;
/** So far along the shaft there are flakes that one sees from the far side of the hall, in metres from the window, and so far to each side of its middle. */
const inShaft = { from:1.5, to:27, half:window_.half+.2 };
/** Where a flake in the shaft is. It goes across the beam with the gas, turning a little, and one that leaves it on one side comes in on the other. The ends of the shaft, and its bars, are the business of the light. */
const shaftPlace = /* glsl */`
float grainAt(out vec3 p,out vec3 goes) {
  float along=${real(inShaft.from)}+${real(inShaft.to-inShaft.from)}*seed.x; goes=vec3(0.); if (starWay.y <= .1) { p=vec3(0.,99.,0.); return 0.; }
  vec3 on=-starWay*along, moves=fogTravelled()*(.6+.8*seed.w)+.22*drift(on*.5+seed.yzw*9.,clock); vec2 aside=(seed.yz-.5)*${real(2*inShaft.half)}+(moves.xz-starWay.xz/starWay.y*moves.y);
  aside=mod(aside+${real(inShaft.half)},${real(2*inShaft.half)})-${real(inShaft.half)}; p=on+vec3(aside.x,0.,aside.y); p+=fogTaken(p).xyz;
  return .35+.65*min(fogAt(p,.1),2.);
}`;
const vertex = place => /* glsl */`
precision highp sampler2DShadow;
${fogLook}
attribute vec4 seed; attribute vec3 looks;
uniform vec3 lens, eyeAt, starWay, starLight, lampAt[2], lampAim[2], lampLight[2]; uniform vec2 screen, lampEdge; uniform float clock, box, large, much, softOnes, least, always;
uniform vec3 helmets[2]; uniform float inLock;
uniform mat4 toShadow; uniform sampler2DShadow shade; uniform float shaded;
uniform vec3 moonLight; uniform float base;
varying vec2 at_; varying vec3 light_, form_; varying float wide_, long_;
${disc}
// The slow way of the gas at a place: whirls in whirls, that neither gather nor thin it out.
vec3 drift(vec3 p,float t) { return vec3(sin(p.y*1.7+t*.21)+.5*cos(p.z*3.9-t*.33),.6*sin(p.z*1.9+t*.17)+.4*cos(p.x*3.3+t*.29),sin(p.x*1.5-t*.19)+.5*cos(p.y*4.3+t*.27)); }
${place}
// The moonlight falls straight down through the clear floor, as a column that gets wider and fainter.
float inMoonlight(vec3 p) { float deep=max(-p.y,0.), wide=4.9+.20*deep; return smoothstep(1.2*wide,.45*wide,length(p.xz))*exp(-.032*deep); }
float shown(vec3 p) {
  if (shaded < .5) return 1.;
  vec4 q=toShadow*vec4(p,1.); q.xyz/=q.w; vec2 c=q.xy*2.-1.; float inside=q.w > 0. ? 1.-smoothstep(.94,1.,dot(c,c)) : 0.; return inside <= 0. ? 0. : inside*texture(shade,vec3(q.xy,q.z-.0002));
}
// Fine dust throws light on, hardly any of it back.
float thrown(vec3 to,vec3 view) { return .10+.35/pow(1.36+1.2*dot(to,view),1.5); }
void main() {
  vec3 p, goes; float here=grainAt(p,goes);
  // There is none inside a helmet, and none between us and a face: a bright grain would lie on the skin like a spot.
  for (int i=0;i<2;i++) { vec3 face=helmets[i]-eyeAt, on=p-eyeAt; float along=dot(on,face)/dot(face,face); here*=step(.165,distance(p,helmets[i])); if (along > .02 && along < 1.) here*=smoothstep(.11,.16,distance(on/along,face)); }
  vec3 to=eyeAt-p; float far_=length(to); to/=far_; vec4 seen=viewMatrix*vec4(p,1.); float z=-seen.z, pixel=1./(projectionMatrix[1][1]*.5*screen.y);
  // Most of them are as fine as smoke, a few are flakes.
  float size=large*(.00007+.00026*looks.x*looks.x+.0013*pow(looks.y,24.)), blur=abs(disc(z,lens))*screen.y; wide_=sqrt(pow(size/max(z,.05)/pixel,2.)+blur*blur+.45);
  // Sharp ones leave their depth, so that the lens keeps them sharp. Soft ones are a disc already.
  // Of the sharp ones every third is enough: many equal points would be snow.
  bool mine=softOnes > .5 ? blur > 1.2 || always > .5 : blur <= 1.2 && fract(looks.z*7.13) < .34; vec3 light=vec3(0.);
  if (mine && z > .12 && here > 0.) {
    light=starLight*shown(p)*thrown(starWay,-to)+moonLight*(inMoonlight(p)+.10)*thrown(vec3(0.,1.,0.),-to);
    for (int i=0;i<2;i++) { vec3 d=lampAt[i]-p; float off=dot(d,d); d*=inversesqrt(off); float inside=smoothstep(lampEdge.x,lampEdge.y,-dot(d,lampAim[i])); light+=lampLight[i]*(inside+.004)/(off+.02)*thrown(d,-to); }
    // Only what is a small point in the picture may flash. A large soft disc that flares up would draw all eyes.
    float large_=smoothstep(7.,24.,wide_), flash=pow(.5+.5*sin(clock*(.8+3.2*seed.w)+looks.z*6.28),22.)*(1.-large_), covers=size*size/(z*z*pixel*pixel);
    // Between the faintest and the brightest lies a factor of a hundred. If all were alike it would be snow.
    // The lock is small and full of it. There only a handful may be bright at a time.
    light*=much*(base+mix(.70,.28,inLock)*pow(seed.w,mix(7.,14.,inLock))+9.*flash*pow(looks.x,mix(4.,12.,inLock)))*covers/(wide_*wide_)*44.*smoothstep(.12,.34,z)*here;
  }
  // A sharp one leaves its depth, and cuts off the gas behind it. So it has to be worth it: brighter than the lit gas, which glows most where we look towards the star.
  // Where the lens blurs what lies behind it, it would also take a very bright point along, as a coarse disc.
  float most=max(light.r,max(light.g,light.b)); if (softOnes < .5) light*=most < least+.75*min(starLight.r,1.)*pow(max(-dot(to,starWay),0.),3.) ? 0. : lens.y > .0004 ? min(1.,.7/most) : 1.; else if (inLock > .5) light*=.22/(1.+most*.22/.5); else { float cap=mix(.55,.030,smoothstep(2.5,18.,wide_))*(.12+.88*looks.x*looks.x); light*=cap/(cap+most); }
  // While the shutter is open it goes on a little, and its light is spread along its way.
  vec3 moves_=mat3(viewMatrix)*goes; vec2 moves=(moves_.xy+seen.xy/z*moves_.z)/z/pixel/55.; long_=min(length(moves),26.); vec2 along=long_ > .01 ? moves/long_ : vec2(1.,0.);
  // Its form: how long it is beside its width, which way it lies, and how much of it one sees. What is as small as a point of the picture or quite soft has none.
  form_=vec3(1.+1.1*fract(looks.z*17.3)*fract(looks.z*5.9),looks.z*40.+clock*(.1+.5*seed.w),smoothstep(1.2,2.6,wide_)*(1.-smoothstep(.45,.9,blur/wide_)));
  light_=light*wide_/(wide_+.64*long_); float reach=wide_*1.45+1.; at_=position.xy*vec2(reach+.5*long_,reach); gl_Position=projectionMatrix*seen; gl_Position.xy+=(along*at_.x+vec2(-along.y,along.x)*at_.y)*2./screen*gl_Position.w;
  if (max(light.r,max(light.g,light.b)) < .0004) gl_Position=vec4(0.,0.,2.,1.);
}`;
const fragment = /* glsl */`
varying vec2 at_; varying vec3 light_, form_; varying float wide_, long_;
void main() {
  // Along its way it is drawn out. Across it is a crumb with bays and corners, more so the sharper it is, and a soft one has no border.
  vec2 on=vec2(sign(at_.x)*max(abs(at_.x)-.5*long_,0.),at_.y); float turns=atan(on.y,on.x), r=length(on*mix(vec2(1.),vec2(1./form_.x,form_.x),form_.z))/wide_;
  r*=1.+form_.z*(.24*sin(2.*turns+form_.y)+.17*sin(3.*turns+2.3*form_.y)+.10*sin(7.*turns+4.1*form_.y));
  float sharp=1.-smoothstep(1.-.8/wide_,1.+.7/wide_,r), soft_=exp(-2.6*r*r)-.05, cover=mix(sharp,max(soft_,0.),smoothstep(1.6,4.5,wide_)*(1.-.75*form_.z)); if (cover < .015) discard;
  gl_FragColor=vec4(light_*cover,1.);
}`;

/** How the moonlight shines on dust, and how much. */
const moonColour = [.46, .72, 1], moonshine = 2.2;
/** Always the same chance. */
const chances = seed => () => (seed = seed*16807%2147483647)/2147483647;
function cloud(many) {
  const shape = new T.InstancedBufferGeometry(), chance = chances(20261228+many), fill = of => Float32Array.from({ length:of*many }, chance);
  shape.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  shape.setAttribute('seed', new T.InstancedBufferAttribute(fill(4), 4));
  shape.setAttribute('looks', new T.InstancedBufferAttribute(fill(3), 3));
  shape.instanceCount = many;
  return shape;
}

/** How much dust there is AFTER so many seconds: none before the hall is open and none over the clear floor, where there is no gas. While the page falls on her face there are only a few motes, or they would look like more of its letters. */
const densityAt = after => soft(after, when.dark-.4, when.dark+.6)*(1-soft(after, when.there-1, when.there-.2))*(1-.86*soft(after, when.half-2, when.half-.6)*(1-soft(after, when.backs+.3, when.backs+1.8)));
/**
 * Makes the dust, as a part of the archive. The kit gives the RENDERER, the STAR and the LAMPS as archive-light.mjs makes them, and STAGEDAT, where the two are. DENSITY tells for the SECONDS after 336.25 s how much dust there is
 * in the hall. In the lock it rises from the floor when the GAS streams in.
 */
export async function createDust({ renderer, rest, star, lamps, stagedAt, gas:{ fog, rays }, times:{ begins, scenes, gas }, density = densityAt }) {
  await Promise.all([fog.load(), rays.load()]);
  const root = new T.Group(), hall = new T.Group(), lock = new T.Group(), far = new T.Group(), size = new T.Vector2(), none = new T.DepthTexture(1, 1), lampsNow = Array.from({ length:2 }, () => ({ at:new T.Vector3(), aim:new T.Vector3(), light:new T.Vector3() }));
  none.compareFunction = T.LessEqualCompare;
  // Firefox wants a picture that exists, even where nobody looks at it.
  none.needsUpdate = true;
  const shared = {
    lens:{ value:new T.Vector3() }, eyeAt:{ value:new T.Vector3() }, starWay:{ value:new T.Vector3() }, starLight:{ value:new T.Vector3() }, screen:{ value:size }, clock:{ value:0 }, much:{ value:1 }, lampEdge:{ value:new T.Vector2(.95, 1) },
    lampAt:{ value:lampsNow.map(({ at }) => at) }, lampAim:{ value:lampsNow.map(({ aim }) => aim) }, lampLight:{ value:lampsNow.map(({ light }) => light) },
    ...Object.fromEntries(Object.entries(fog.inputs).map(([name, value]) => [name, { value }])), toShadow:{ value:star.light.shadow.matrix }, shade:{ value:none }, shaded:{ value:0 }, helmets:{ value:[new T.Vector3(), new T.Vector3()] }, inLock:{ value:0 }, moonLight:{ value:new T.Vector3() },
  };
  /** The same motes twice: those that are sharp, and those that are soft. */
  const both = (into, place, shapes, uniforms) => [0, 1].map(softOnes => {
    const mesh = new T.Mesh(shapes[2], new T.ShaderMaterial({ vertexShader:vertex(place), fragmentShader:fragment, transparent:true, depthWrite:!softOnes, blending:T.AdditiveBlending, uniforms:{ ...shared, always:{ value:0 }, ...uniforms, softOnes:{ value:softOnes } } }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 20+softOnes;
    into.add(mesh);
    return { mesh, shapes };
  });
  const from = gas-begins, ways = await lockWays(scenes.dark-from, rest), since = { value:0 }, { wakes } = fog;
  const clouds = [...fields.flatMap(({ box, many, size:large }) => both(hall, hallPlace, many.map(cloud), { box:{ value:box }, large:{ value:large }, base:{ value:.012 }, least:{ value:.12 } })), ...both(hall, wakePlace, inWakes.map(cloud), { ways:{ value:wakes.ways }, large:{ value:.34 }, base:{ value:.06 }, least:{ value:.12 } }),
    ...both(hall, touchedPlace, fromTouches.map(cloud), { touched:{ value:touches(stagedAt) }, large:{ value:2.3 }, base:{ value:4 }, least:{ value:.02 } }),
    // These lie over the lit gas and never cut it off.
    ...both(far, shaftPlace, inTheShaft.map(cloud), { large:{ value:9 }, base:{ value:.03 }, least:{ value:99 }, always:{ value:1 } }),
    ...both(lock, lockPlace, [.3, .6, 1].map(share => cloud(Math.round(grains*share))), { ways:{ value:ways }, since, large:{ value:1.42 }, base:{ value:.025 }, least:{ value:.12 } })];
  const silver = floatingFlake(stagedAt, begins);
  lock.add(silver.flake);
  hall.add(far);
  root.add(hall, lock);
  root.name = 'dust';

  return {
    root,
    live(after, frame, camera) {
      const much = density(after), inLock = after > from && after < scenes.dark, { focus = 1, aperture = 0 } = camera.userData, shadow = star.light.shadow.map?.depthTexture;
      fog.update(after);
      root.visible = much > 0 || inLock;
      hall.visible = much > 0 && !inLock;
      lock.visible = inLock;
      if (inLock) silver.live(after);
      // From inside the shaft they would be as near as all the others.
      far.visible = star.light.intensity > 0 && (after > when.stands-6 && after < onDescent.depth || after >= when.writes);
      if (!root.visible) return;
      (renderer.getRenderTarget() ?? renderer.domElement) === renderer.domElement ? renderer.getDrawingBufferSize(size) : size.set(renderer.getRenderTarget().width, renderer.getRenderTarget().height);
      camera.getWorldPosition(shared.eyeAt.value);
      const near = Math.max(focus, .02);
      shared.lens.value.set(near, aperture*.0375/near**.75, .036);
      shared.clock.value = after;
      const inTheWell = soft(after, when.crosses, when.crosses+2)*(1-soft(after, when.writes-.85, when.writes));
      shared.much.value = inLock ? 1.08 : much*(1.21+3.6*inTheWell)*(.6+.4*Math.min(fogNow(after), 1.5));
      since.value = Math.max(0, after-from);
      shared.starWay.value.copy(star.way);
      shared.starLight.value.set(star.light.color.r, star.light.color.g, star.light.color.b).multiplyScalar(star.light.intensity);
      shared.shade.value = shadow ?? none;
      shared.shaded.value = +Boolean(shadow);
      lamps.forEach(({ light }, n) => {
        const { at, aim, light:shines } = lampsNow[n];
        light.getWorldPosition(at);
        light.target.getWorldPosition(aim).sub(at).normalize();
        shines.set(light.color.r, light.color.g, light.color.b).multiplyScalar(light.intensity);
        shared.lampEdge.value.set(Math.cos(light.angle), Math.cos(light.angle*(1-light.penumbra)));
      });
      shared.moonLight.value.set(...moonColour).multiplyScalar(moonshine*moonAt(after));
      for (const [name, value] of Object.entries(fog.inputs)) shared[name].value = value;
      rays.live(after, stagedAt(after).gold, [0, 1].map(who => wakes.placeAt(wayOf(who, stirring.chest), after)));
      shared.inLock.value = +inLock;
      stagedAt(after).people.forEach(({ pose }, n) => { const [x, y, z] = pose.trunk.slice(6, 9); shared.helmets.value[n].set(x, y, -z); });
      for (const { mesh, shapes } of clouds) mesh.geometry = shapes[frame.fineness];
    },
    dispose() {
      for (const { mesh, shapes } of clouds) {
        mesh.material.dispose();
        for (const shape of shapes) shape.dispose();
      }
      none.dispose();
      silver.dispose();
      ways.dispose();
    },
  };
}
