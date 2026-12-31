// The thought of the Architects: what one takes for the sea is one vessel among thousands. We are close to a builder in sunlit water, and
// draw back through the glass, until the vessel is one small light in an endless store of little worlds.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { film, opticsSize } from './light-fineness.mjs';
import { transparentPass } from './light-pass.mjs';
import { engrave } from './surface-detail.mjs';
import { alongPath } from './cosmos-path.mjs';
import { RADIUS, createVessel, hours, setHour } from './cosmos-vessel.mjs';
import { terrarium } from './cosmos-terrarium.mjs';
import { view } from './set.mjs';
import { ease, sequence } from './sea.mjs';
import { play } from './builder-acting.mjs';
import { eyeDistance } from './builder-face.mjs';
import { signal } from './swimmer.mjs';

const painted = { across:4, down:3, wide:7.6, fine:opticsSize(320,896) };

/** Shares of the shot, eye, target, lean. After the glass the way leads straight back through the lane that the store leaves open before our vessel. */
const path = [
  [.00, [ 1.05, .52, 1.75], [ .15, .20, .10], -.05],
  [.13, [ 1.00, .55, 2.05], [ .10, .18, .00], -.04],
  [.29, [ 1.60, 1.00, 6.20], [ .00, .05, .00], -.02],
  [.46, [ 2.30, 1.50, 17.0], [ .00, .00, .00], .00],
  [.70, [ 2.30, 1.60, 46.0], [ .00, .00, .00], .01],
  [1.0, [ 2.40, 1.48, 76.0], [ .00, .00, .00], .02],
];

const ourHour = { ...hours.noon, lamp:[2.68, 1.27, .28], upper:[.012, .158, .39], deep:[.0008, .0085, .0420] };
const days = ['noon','evening','night','morning','blue','noon','evening','night','morning','night','evening','blue'];

/** A dozen worlds, each with a swimmer and an hour of its own, painted anew for every picture. All the others show one of them. */
function patterns() {
  const { across, down, wide, fine } = painted, h = wide/2, camera = new T.OrthographicCamera(-h, h, h, -h, 1, 40);
  camera.position.set(0, 0, 20);
  const worlds = Array.from({ length:across*down }, (_, i) => {
    const world = createVessel({ seed:i+1, far:true }), scene = new T.Scene(), [sun, water] = lights(), hour = hours[days[i]];
    sun.color.setRGB(...hour.lamp);
    sun.position.set(-2.8,4.2,1.2);
    sun.intensity = 3.2*hour.shine+1.5;
    water.intensity = .74*hour.shine+.08;
    scene.add(world.root, sun, water);
    return { ...world, scene, hour };
  });
  let cell = fine, kinds = across*down;
  const sheet = new T.WebGLRenderTarget(across*fine, down*fine, { type:T.HalfFloatType, samples:2, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter, anisotropy:4 });
  sheet.scissorTest = true;
  const stepOf = new Float64Array(across*down).fill(NaN);
  return {
    sheet,
    /** Cells of CELL points, and only the first KINDS of worlds. */
    setSize(points, many) {
      cell = points; kinds = many;
      sheet.setSize(across*cell, down*cell);
      stepOf.fill(NaN);
    },
    paint(renderer, seconds) {
      transparentPass(renderer, () => {
        for (let i = 0; i < kinds; i++) {
          // Keep the staggered updates online. A recorded shutter can see
          // the swimmers in the surrounding vessels at every sub-frame.
          const step = film.ultra ? seconds : Math.floor(seconds*12+i*.377);
          if (step === stepOf[i]) continue;
          const world = worlds[i];
          world.swim(film.ultra ? seconds : (step-i*.377)/12);
          setHour(world.hour);
          sheet.viewport.set(i%across*cell, (down-1-Math.floor(i/across))*cell, cell, cell);
          sheet.scissor.copy(sheet.viewport);
          renderer.setRenderTarget(sheet);
          renderer.clear();
          renderer.render(world.scene, camera);
          stepOf[i] = step;
        }
      });
    },
  };
}

/** Every vessel has its lamp above it. Seen as a whole that is one light from above, and the green light of the water from all sides. */
function lights() {
  const sun = new T.DirectionalLight(0xffe2b0, 2.6);
  sun.position.set(.5, 6, 1.2);
  return [sun, new T.HemisphereLight(0x55c8bb, 0x082138, .55)];
}

// Concentric tiers of the same experiment. The clear passage at the centre
// keeps the first swimmer in view as the camera passes back through the store.
function vault() {
  const places=[], random=sequence(1857);
  for(let row=0; row<18; row++){
    const z=84-18*row;
    for(let ring=0; ring<7; ring++){
      const r=18+ring*19, number=5+ring*5;
      for(let i=0;i<number;i++){
        const a=2*Math.PI*i/number+.146*row+.36*ring+.047*(random()-.5);
        const radius=r+(random()-.5)*3.6;
        const depth=z+5*Math.cos(3*a+.41*row)+2.8*(random()-.5);
        places.push([radius*Math.cos(a),radius*Math.sin(a),depth]);
      }
    }
  }
  return places;
}

// The twelve interiors have real water, terrain and swimmers. Reproject each
// onto a spherical lens. Highlights follow the glass as the camera passes it.
function store(scene, sheet, places, shown) {
  const disc=new T.PlaneGeometry(6.6,6.6), shape=new T.InstancedBufferGeometry(), random=sequence(1541);
  shape.index=disc.index;
  shape.setAttribute('position',disc.attributes.position);
  shape.setAttribute('place',new T.InstancedBufferAttribute(new Float32Array(places.flat()),3));
  shape.setAttribute('own',new T.InstancedBufferAttribute(Float32Array.from({length:places.length*2},random),2));
  const { across, down, wide }=painted;
  const mesh=new T.Mesh(shape,new T.ShaderMaterial({
    glslVersion:T.GLSL3, alphaToCoverage:true,
    uniforms:{ worlds:{value:sheet.texture}, shown, kinds:{value:across*down} },
    vertexShader:`
      in vec3 place; in vec2 own;
      uniform float kinds,shown;
      flat out vec2 cell,seed; flat out float power,depth,polish;
      out vec3 ray; flat out vec3 centre;
      void main(){
        vec3 axis=normalize(place-cameraPosition);
        vec3 side=normalize(cross(axis,vec3(0.,1.,0.))), up=cross(side,axis);
        centre=place-cameraPosition;
        ray=centre+side*position.x+up*position.y;
        gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+ray,1.);
        float n=floor(own.x*kinds);
        cell=vec2(mod(n,${across.toFixed(1)}),${(down-1).toFixed(1)}-floor(n/${across.toFixed(1)}));
        seed=own; depth=length(centre);
        // A softer polish on the neighbouring globe below the coral.
        // Select it in the vault, so the reflection travels with the glass.
        polish=1.-smoothstep(1.,4.,length(place-vec3(14.5,-8.88,-1.60)));
        // Moving out of the first world, our eyes slowly adjust to its neighbours.
        float band=.5+.5*cos(atan(place.y,place.x)*3.+.031*place.z);
        power=shown*(.48+1.31*band*band)*(.65+.84*own.y)*exp(-depth*.016);
      }`,
    fragmentShader:`
      uniform sampler2D worlds;
      flat in vec2 cell,seed; flat in float power,depth,polish;
      in vec3 ray; flat in vec3 centre; out vec4 color;
      void main(){
        vec3 d=normalize(ray);
        // The lamp's reflection can become narrower than one pixel. Broaden
        // its lobe at distance, conserving the light as the lens retreats.
        float pixel=length(dFdy(d))*depth/3.;
        float b=dot(d,centre),h=9.-dot(centre-b*d,centre-b*d);
        float halfPixel=max(.00001,fwidth(h)*.56);
        float coverage=smoothstep(-halfPixel,halfPixel,h);
        if(coverage<=0.) discard;
        vec3 normal=normalize((b-sqrt(max(0.,h)))*d-centre);
        vec3 axis=normalize(centre),side=normalize(cross(axis,vec3(0.,1.,0.))),up=cross(side,axis);
        float f=clamp(-dot(d,normal),0.,1.);
        vec2 p=vec2(dot(normal,side),dot(normal,up));
        p.x*=seed.y<.5?-1.:1.;
        vec2 bend=p*(.86+.12*f*f);
        vec2 uv=(cell+.5+bend*${(RADIUS/wide).toFixed(4)})/vec2(${across.toFixed(1)},${down.toFixed(1)});
        // Cold blue transmission with amber light confined to the upper meniscus.
        vec3 view=texture(worlds,uv).rgb;
        ${engrave(`
        // At the lip of a cell blue bends a little farther than red.
        vec2 spread=p*.00041*(1.-f);
        view.r=texture(worlds,uv+spread).r;
        view.b=texture(worlds,uv-spread).b;
        `)}
        float lit=dot(view,vec3(.23,.68,.09));
        vec3 water=mix(vec3(.016,.19,.61),vec3(.084,.58,.87),seed.x);
        vec3 body=mix(view,water*lit,.44)*(.25+.75*smoothstep(-.99,-.31,p.y));
        // Transmitted light leaves a pool where each vessel's own lamp
        // meets the sloping reef. Let its depth and hue vary by chamber.
        float pool=p.y+.54+.13*seed.y-.17*p.x*p.x;
        vec3 lagoon=mix(vec3(.008,.38,.68),vec3(.028,.81,.63),seed.x);
        body+=lagoon*(.028+.21*lit)*exp(-21.*pool*pool-2.3*p.x*p.x);
        body+=water*(.007+.009*max(0.,p.y));
        vec3 source=normalize(vec3(-.65,.84,-.20));
        vec3 r=reflect(d,normal);
        float arc=dot(normal,source);
        float reflection=max(0.,dot(r,normalize(vec3(-.6,.81,.22))));
        float focus=(1.-.48*polish)/(1.+180.*pixel*pixel);
        float sparkle=pow(reflection,520.*focus)*(7.4*focus)+pow(reflection,29.)*.19;
        float edge=pow(1.-f,2.4);
        vec3 light=mix(vec3(.052,.48,1.36),vec3(.21,.23,1.02),seed.x);
        vec3 sun=vec3(1.,.54,.145);
        vec3 rim=light*(.12+.51*max(0.,-arc))*edge+sun*(5.6-2.25*polish)*pow(max(0.,arc),6.-1.7*polish)*edge;
        // Other lamps reflected in two broken lines on the glass.
        float row=sin(atan(r.x,r.z)*25.+3.*seed.x);
        float material=1.-smoothstep(.009,.045,pixel/max(.24,f));
        float points=mix(.098,pow(max(0.,row),16.),material)*exp(-abs(r.y+.42)*42.)*smoothstep(.23,.74,-r.x);
        rim+=sun*(sparkle+points*.65*focus)+light*.05*(.5+.5*r.y);
        // A crescent of light returns from the opposite wall of the glass.
        // Its blue edge is strongest under the shadow of the seafloor.
        float lower=max(0.,-p.y-.21*p.x);
        float bendLight=f-.34-.07*p.x;
        rim+=mix(light,vec3(.05,.79,1.48),.72)*(.77*lower*lower*exp(-82.*bendLight*bendLight));
        // The far side of the spiral catches the same raking sun as the swimmer.
        float west=smoothstep(-.63,.48,axis.y-.7*axis.x);
        float crown=pow(max(0.,dot(normal,normalize(vec3(-.52,.8,.29)))),12.);
        vec3 amber=sun*west*(1.96*crown+.18*max(0.,p.y));
        vec3 colour=(body*1.83+rim+amber)*power;
        colour+=vec3(.0004,.003,.020)*(1.-exp(-depth*.019));
        color=vec4(colour,coverage);
      }`
  }));
  mesh.frustumCulled=false;
  scene.add(mesh);
  return mesh;
}

// The light of each sun spills a little way into the space between the cells.
// A bank of fine particles reveals the scale of that space by parallax.
function spill(scene, places, shown){
  const count=places.length, positions=[0,2.91,2.7, 0,.8,-.5, -.7,2.4,-3.8], sizes=[12,.64,.96, 34,.145,.42, 19,.51,.97], random=sequence(3317);
  for(let i=0;i<count;i++){
    const [x,y,z]=places[i];
    positions.push(x-.42,y+2.8,z+1.6);
    sizes.push(16+random()*12,.052+.245*random(),y-.7*x>0 ? .96 : random());
    // Fine material streaming between successive experiments. The narrowest
    // thread is continuous, its diffuse envelope scatters its light.
    if (Math.hypot(x,y)>47 || z< -97) continue;
    const a=Math.atan2(y,x), radius=Math.hypot(x,y);
    for(let k=0;k<230;k++){
      const portion=random(), angle=a+.146*portion, scatter=.34+random()**3*3.6;
      const r=radius+scatter*(random()+random()-1);
      const u=z-18*portion+scatter*(random()-.5), mote=random()**6;
      positions.push(Math.cos(angle)*r,Math.sin(angle)*r,u);
      sizes.push(.13+.28*mote,(.46+3.65*mote)*random()/(1.+scatter),.64+.36*Math.cos(3.*angle+.025*u));
    }
  }
  for(let i=0;i<26000;i++){
    const a=random()*2*Math.PI, r=5+105*random()**.85, z=99-238*random();
    const fine=random()**6;
    positions.push(Math.cos(a)*r,Math.sin(a)*r,z);
    sizes.push(.098+.235*fine,(.19+5.6*fine)*random(),random());
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('kind',new T.Float32BufferAttribute(sizes,3));
  const screen={value:1080}, clock={value:0};
  const field=new T.Points(geometry,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{shown,screen,clock},
    vertexShader:`
      attribute vec3 kind; varying vec3 energy;
      uniform float shown,screen,clock;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*eye;
        float d=length(eye.xyz),size=kind.x*screen/max(1.,-eye.z);
        gl_PointSize=clamp(size,3.,${opticsSize(226,512)}.);
        float coarse=step(1.,kind.x);
        // A point primitive vanishes when its centre leaves the frustum.
        // Ease the wide halos out while their centres are still in frame.
        vec2 edge=abs(gl_Position.xy)/max(.01,gl_Position.w);
        float border=1.-max(edge.x,edge.y);
        float veil=exp(-.014*d)*smoothstep(6.,17.,d)*smoothstep(0.,gl_PointSize/screen,border);
        float polar=atan(position.y,position.x);
        float shift=sin(3.*polar+.031*position.z);
        vec3 ink=mix(vec3(.052,.19,.96),vec3(.085,.64,1.35),kind.z);
        vec3 colour=mix(ink,vec3(1.,.45,.092),smoothstep(.64,.82,kind.z));
        float crest=.5+.5*cos(position.z*.085+clock*1.25-2.*polar);
        float pulse=crest*crest*crest;
        energy=colour*kind.y*veil*shown*(.74+.32*shift)*mix(min(1.,size*size/8.)*(.87+3.7*pulse),1.+.68*pulse,coarse);
      }`,
    fragmentShader:`
      varying vec3 energy;
      void main(){
        vec2 p=gl_PointCoord-.5;
        gl_FragColor=vec4(energy*max(0.,exp(-21.*dot(p,p))-.005),1.);
      }`
  }));
  field.onBeforeRender=renderer=>{screen.value=renderer.getRenderTarget()?.height ?? renderer.domElement.height;};
  field.renderOrder=5;
  scene.add(field);
  return field;
}

// The small universe contains the same blue drifting lights as the trench.
// Keep them inside the glass and out of the sand, catching gold at the top.
function within(scene) {
  const random=sequence(331), at=[], info=[], clock={value:0}, screen={value:1080};
  for(let i=0;i<1550;i++){
    const a=random()*Math.PI*2, y=random()*4.1-1.54, r=Math.sqrt(random()*(7.2-y*y));
    at.push(Math.cos(a)*r,y,Math.sin(a)*r);
    info.push(random(),random()**5);
  }
  const mist=new T.BufferGeometry();
  mist.setAttribute('position',new T.Float32BufferAttribute(at,3));
  mist.setAttribute('kind',new T.Float32BufferAttribute(info,2));
  const points=new T.Points(mist,new T.ShaderMaterial({
    uniforms:{clock,screen},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float clock,screen;
      attribute vec2 kind;
      varying vec3 glow;
      void main(){
        float angle=clock*.071, c=cos(angle),s=sin(angle);
        float phase=kind.x*32.+clock*.91;
        vec3 p=position;
        p.xz=mat2(c,s,-s,c)*p.xz;
        p.y+=.126*sin(phase*.4);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        float d=length(eye.xyz);
        float size=(.007+.025*kind.y)*screen/max(d,1.);
        gl_PointSize=clamp(size,3.,16.);
        float power=(.13+.86*kind.y)*(.58+.42*cos(phase))*smoothstep(.54,1.8,d)*min(1.,size*size/7.);
        glow=mix(vec3(.042,.55,1.),vec3(1.,.52,.16),smoothstep(.28,1.1,p.y+kind.x))*power;
      }`,
    fragmentShader:`
      varying vec3 glow;
      void main(){
        vec2 p=gl_PointCoord-.5;
        gl_FragColor=vec4(glow*(exp(-57.*dot(p,p))+.14*exp(-14.*dot(p,p))),1.);
      }`
  }));
  points.onBeforeRender=renderer=>{screen.value=renderer.getRenderTarget()?.height ?? renderer.domElement.height;};
  scene.add(points);
  return time=>{clock.value=time;};
}

export async function createSimulation({ renderer, rest }) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(42, 16/9, .06, 420);
  scene.background = new T.Color(.0004, .0021, .009);
  scene.fog = new T.FogExp2(scene.background, .0105);
  scene.userData.look = { shade:.65, warmth:.28, exposure:1.22, clarity:.35, bloom:1.55, vibrance:.37 };
  const places = vault(), reveal = { value:0 };
  // First come those that every computer draws, then the next, and last those at the dark ends of the rows. Among each the nearest
  // are painted first, so that the card need not paint what they hide.
  const rank = ([x, y, z]) => { const far = Math.hypot(x*.62, y, z < 0 ? z*1.1 : z*.45); return far < 47 ? 0 : far < 76 ? 1 : 2; };
  places.sort((a, b) => rank(a)-rank(b) || b[2]-a[2]);
  const upTo = [1, 2, 3].map(next => { const end = places.findIndex(place => rank(place) >= next); return end < 0 ? places.length : end; });
  const others = patterns(), far = store(scene, others.sheet, places, reveal), glow = spill(scene, places, reveal);
  const ours = createVessel(), drift = within(scene);
  const [sun, water] = lights();
  // Ours has its sun low behind the swimmer, so that its wings let the light through.
  sun.position.set(-3.4, 3.6, -3.8);
  sun.color.setRGB(1, .74, .40);
  sun.intensity = 8;
  // From so near, the blue of its water has to reach the side of its head that lies in the shade.
  water.intensity = 1.6;
  const current = await terrarium(ours.floor, sun, rest);
  scene.add(ours.root, sun, water);

  // Its way bends to the right, towards us, so that is where it looks.
  const wayAhead = new T.Vector3(), reefBelow = new T.Vector3();
  let drawn;
  function setFineness(fineness) {
    if (fineness === drawn) return;
    drawn = fineness;
    const kinds = [6, 12, 12][fineness];
    others.setSize([200, 280, painted.fine][fineness], kinds);
    far.material.uniforms.kinds.value = kinds;
    far.geometry.instanceCount = upTo[fineness];
  }

  function update({ seconds, progress, fineness = 2 }) {
    // At this moment of its rounds our swimmer turns its open wings to us.
    const time = seconds+223.26;
    setFineness(fineness);
    const [eye, target, lean] = alongPath(path, progress), out = Math.hypot(...eye);
    view(camera, eye, target, lean);
    // Nothing betrays the glass before we pass through it.
    ours.shell.visible = out > RADIUS;
    // As long as we are inside, the glass hides all the others.
    const shown = reveal.value = ease(.23, .52, progress);
    far.visible = glow.visible = shown > 0;
    glow.material.uniforms.clock.value = seconds;
    if (shown > 0) others.paint(renderer, time);
    // In ours it is late in the afternoon.
    setHour(ourHour);
    // Keep the Architect's skin throughout the continuous pullback.
    ours.swimmer.draw(fineness);
    ours.swim(time);
    current(seconds);
    drift(seconds);
    // The near swimmer answers as its wings open, before the glass comes between us.
    if (seconds < 4) ours.swimmer.swim(time, { energy:.55, ...signal(seconds, .3, 0, .84, 3.7) });
    const nod = ease(0, .34, progress);
    ours.swimmer.root.position.lerp(new T.Vector3(.1, .22, -.1), 1-nod*.6);
    // Rise into the light above the reef as we draw back.
    const rise = ease(.11,.27,progress)*(1-ease(.34,.68,progress));
    ours.swimmer.root.position.x += .38*rise;
    ours.swimmer.root.position.y += .56*rise;
    play('simulation', 'swimmer', ours.swimmer, seconds, { ahead:ours.swimmer.root.localToWorld(wayAhead.set(5, -.6, -3)), reef:ours.swimmer.root.localToWorld(reefBelow.set(1.4, -1.5, -2.4)) });
    // Follow the swimmer's nearer eye, then shift focus to the vessel as we pull back.
    camera.userData.focus = T.MathUtils.lerp(eyeDistance(camera, ours.swimmer), out, ease(.2, .34, progress));
    const miniature = ease(.18,.29,progress)*(1-ease(.37,.50,progress));
    camera.userData.aperture = .48+.12*ease(.16, .34, progress)-.29*miniature;
  }
  return { scene, camera, update, dispose() { others.sheet.dispose(); } };
}
