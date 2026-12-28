// A film in the archive: one of the builders, in a clear skin full of water, before a stone of the library that is being cut on the grey moon. It runs while Sophia says "And even video."
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';
import { ease, sequence } from './sea.mjs';
import { view } from './set.mjs';
import { createSuited } from './suit.mjs';

const toStar = new T.Vector3(-.86, .30, .42).normalize();

const lot = (x, y, z) => { const v = Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453; return v-Math.floor(v); };

// A single continuous, non-tiling height field in lunar metres.
function relief(x,z) {
  const a=Math.floor(x), b=Math.floor(z), u=ease(0,1,x-a), v=ease(0,1,z-b);
  const row = j => T.MathUtils.lerp(lot(a,j,87),lot(a+1,j,87),u);
  return 2*T.MathUtils.lerp(row(b),row(b+1),v)-1;
}

function moonGround() {
  const shape = new T.PlaneGeometry(90,90,360,360).rotateX(-Math.PI/2).translate(0,0,-22);
  const at = shape.attributes.position, colours = new T.BufferAttribute(new Float32Array(at.count*3),3);
  const random = sequence(88);
  const craters = Array.from({length:320}, () => ({
    x:(random()-.5)*73, z:9-67*random(), radius:.36+3.7*random()**5,
    aspect:.81+.38*random(), lip:.024+.036*random(),
  }));
  for (let i=0;i<at.count;i++) {
    const x=at.getX(i), z=at.getZ(i), distant=ease(11,52,-z);
    const ridge=relief(x*.073+3.4,z*.065), grit=relief(x*1.73,z*1.73);
    let y=distant*(2.3+1.27*ridge+.57*relief(.197*x,.197*z));
    y+=.28*ridge+.12*relief(.31*x,.31*z)+.048*relief(.72*x,.72*z)+.017*grit;
    let albedo=.89+.16*ridge+.074*grit+.12*relief(.53*x+8,.53*z);
    for (const pit of craters) {
      const dx=x-pit.x, dz=(z-pit.z)*pit.aspect;
      if (Math.abs(dx)>2*pit.radius || Math.abs(dz)>2*pit.radius) continue;
      const r=Math.hypot(dx,dz)/pit.radius+.036*grit;
      const rim=Math.exp(-19*(r-1)**2);
      y+=pit.radius*(pit.lip*rim-.16*(1-ease(.13,1,r)));
      albedo+=.14*rim;
    }
    at.setY(i,y);
    colours.setXYZ(i,albedo,albedo,albedo);
  }
  shape.setAttribute('color',colours);
  shape.computeVertexNormals();
  return shape;
}

/** Soft noise from -1 to 1, in several sizes one over the other: broken rock. */
function broken(x, y, z) {
  let sum = 0, strong = .55;
  for (let k = 0; k < 5; k++) {
    const i = Math.floor(x), j = Math.floor(y), l = Math.floor(z), [u, v, w] = [x-i, y-j, z-l].map(t => t*t*(3-2*t));
    let value = 0;
    for (let c = 0; c < 8; c++) { const a = c&1, b = c>>1&1, d = c>>2; value += lot(i+a, j+b, l+d)*(a ? u : 1-u)*(b ? v : 1-v)*(d ? w : 1-w); }
    // Sharp ridges between flat faces, as stone breaks.
    sum += strong*(1-2*Math.abs(2*value-1)); strong *= .52; x *= 2.07; y *= 2.03; z *= 2.11;
  }
  return sum;
}
/** The stone: straight where it has been cut, rough where it still belongs to the rock. */
function stoneOf(material) {
  const shape = new T.BoxGeometry(5.2, 11, 2.2, 64, 120, 28), at = shape.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i), rough = 1-ease(-4.16, -3.39, y), out = rough*(.34+.20*broken(x*.9, y*.9, z*.9)), r = Math.hypot(x/2.6, z/1.1);
    at.setXYZ(i, x*(1+out/2.6/Math.max(r, .4)), y, z*(1+out/1.1/Math.max(r, .4)));
  }
  shape.computeVertexNormals();
  return new T.Mesh(shape, material);
}

// Both surfaces share a polar axis and cast shadows on one another.
function ringedPlanet() {
  const vertexShader = `
    varying vec3 local;
    void main(){
      local=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`;
  const sky = `
    varying vec3 local;
    uniform vec3 sun;
    float bands(float r){
      float edge=smoothstep(15.,17.,r)*(1.-smoothstep(24.,26.,r));
      float gap=smoothstep(.22,.38,abs(r-22.));
      return edge*gap*(.49+.12*sin(r*3.)+.06*sin(r*9.)+.11*cos(r*1.12));
    }`;
  const sun = { value:toStar.clone() };
  const planet = new T.Mesh(new T.SphereGeometry(12,128,80), new T.ShaderMaterial({
    uniforms:{sun}, vertexShader,
    fragmentShader:sky+`
      void main(){
        vec3 n=normalize(local);
        float h=n.z+.008*sin(7.*n.x+12.*n.z)+.005*cos(9.*n.y);
        float gas=.52+.22*sin(19.*h)+.15*sin(38.*h+.7)+.08*cos(82.*h)+.05*cos(170.*h);
        float t=-local.z/sun.z;
        float shadow=t>0. ? bands(length(local.xy+t*sun.xy)) : 0.;
        float day=max(0.,(dot(n,sun)+.07)/1.07);
        vec3 cloud=mix(vec3(.106,.057,.042),vec3(.34,.25,.15),gas);
        gl_FragColor=vec4(cloud*day*(1.-shadow)+vec3(.0008,.0013,.0021),1.);
      }`
  }));
  const ring = new T.Mesh(new T.RingGeometry(15,26,256), new T.ShaderMaterial({
    uniforms:{sun}, vertexShader, transparent:true, side:T.DoubleSide, depthWrite:false,
    fragmentShader:sky+`
      void main(){
        float t=max(0.,dot(-local,sun));
        float day=smoothstep(11.6,12.4,length(local+t*sun));
        gl_FragColor=vec4(vec3(.14,.106,.075)*day,bands(length(local)));
      }`
  }));
  ring.rotation.set(-1.20, -.16, .24, 'ZYX');
  planet.quaternion.copy(ring.quaternion);
  sun.value.applyQuaternion(planet.quaternion.clone().invert());
  return { planet, ring };
}

// Small, fixed flecks of regolith. Fade each scale as it becomes finer
// than a pixel, so the distant ridge stays still during the camera move.
function lunarDust() {
  const dust = new T.MeshStandardMaterial({color:0x6d6a68, roughness:1, vertexColors:true});
  dust.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 groundAt;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n groundAt=position.xz;');
    shader.fragmentShader = `
      varying vec2 groundAt;
      float grainAt(vec2 cell) {
        vec3 p=fract(cell.xyx*vec3(.1031,.1030,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z)-.5;
      }
      float flecks(vec2 p) {
        vec2 q=floor(p), s=smoothstep(vec2(0.),vec2(1.),fract(p));
        float a=mix(grainAt(q),grainAt(q+vec2(1,0)),s.x);
        float b=mix(grainAt(q+vec2(0,1)),grainAt(q+vec2(1,1)),s.x);
        return mix(a,b,s.y)*(1.-smoothstep(.45,1.5,length(fwidth(p))));
      }
    `+shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 tilted=mat2(.8,.6,-.6,.8)*groundAt;
      diffuseColor.rgb*=1.+.25*flecks(8.*tilted)+.36*flecks(24.*groundAt)+.48*flecks(75.*tilted);
    `);
  };
  return dust;
}

export async function createMoon({ renderer }) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(36, 16/9, .05, 300), target = new T.WebGLRenderTarget(16, 9, { type:T.HalfFloatType, samples:4, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter });
  const [suited, grain] = await Promise.all([createSuited({ seed:5, star:{ way:toStar.clone(), wide:.4, colour:new T.Color(3.4, 2.5, 1.5) } }), picture('glass-metal')]);
  scene.background = new T.Color(.0003, .0004, .0006);
  const ground = new T.Mesh(moonGround(), lunarDust());
  const stone = stoneOf(new T.MeshStandardMaterial({ color:0x4c4a4b, roughness:.9, bumpMap:grain, bumpScale:.24 }));

  stone.position.set(3.5, 4.2, -2.6);
  stone.rotation.y = -.34;
  const sun = new T.DirectionalLight(new T.Color(1, .78, .50), 3.6);
  sun.position.copy(toStar).multiplyScalar(24);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left:-6, right:6, top:8, bottom:-3, near:1, far:60 });
  sun.shadow.bias = -.00012;
  sun.shadow.normalBias = .006;
  // Low reflected light from the regolith reaches the base of the cut.
  const bounce = new T.DirectionalLight(0x97816b, .84);
  bounce.position.set(-4, -2, 1);
  scene.add(bounce);
  for (const thing of [ground, stone]) thing.castShadow = thing.receiveShadow = true;
  // The great ringed planet stands over the ridge and lights the night side a little.
  const { planet, ring } = ringedPlanet();
  planet.position.set(-9, 40, -190);
  ring.position.copy(planet.position);
  // Where the wire goes through the stone it glows, and the dust falls straight, because there is no air.
  const halfSpan = 3.85;
  const cut = new T.Mesh(new T.BoxGeometry(2*halfSpan, .022, .022), new T.MeshBasicMaterial({ color:new T.Color(14, 7, 2.2) })), heat = new T.PointLight(0xff9a4a, 9, 6, 2), random = sequence(4), many = 900, falling = new T.BufferGeometry(), starts = Float32Array.from({ length:many*3 }, () => random());
  falling.setAttribute('position', new T.BufferAttribute(new Float32Array(many*3), 3));
  // Resolve circular grains at the film's own pixel scale. They cool
  // during the fall and fade into the dust instead of popping at impact.
  const heatOfGrain = new T.BufferAttribute(new Float32Array(many*2), 2);
  falling.setAttribute('ember', heatOfGrain);
  const grains = new T.Points(falling, new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    uniforms:{ height:{value:target.height} },
    vertexShader:`
      uniform float height;
      attribute vec2 ember;
      varying float power;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        float size=height*projectionMatrix[1][1]*ember.x/(-2.*p.z);
        gl_PointSize=max(2.,size);
        power=ember.y*pow(size/gl_PointSize,2.);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying float power;
      void main(){
        vec2 q=2.*gl_PointCoord-1.;
        float light=1.-smoothstep(.03,1.,dot(q,q));
        gl_FragColor=vec4(1.65,.78,.28,power*light);
      }`,
  }));
  grains.frustumCulled = false;
  const works = new T.Group();
  works.position.copy(stone.position);
  works.rotation.copy(stone.rotation);
  works.add(cut, heat, grains);
  // The wire is stretched between two slender posts that go down with it.
  for (const side of [-1, 1]) { const post = new T.Mesh(new T.CylinderGeometry(.035, .055, 9, 20), new T.MeshStandardMaterial({ color:0x7a5230, metalness:1, roughness:.35 })); post.position.set(side*halfSpan, 0, 1.16); post.castShadow = true; works.add(post); }
  suited.root.scale.setScalar(1.25);
  suited.mesh.castShadow = true;
  scene.add(ground, stone, sun, planet, ring, works, suited.root, new T.HemisphereLight(0x3f6cb0, 0x3a3c4c, .30));

  /** Draws the film as it is NOW, in seconds after its beginning, as large as the computer can (FINE). */
  let drawn;
  function draw(now, fine = 2) {
    // An old film may have fewer pictures in a second, where the computer is small.
    const seconds = fine < 2 ? Math.floor(now*[15, 24][fine])/[15, 24][fine] : now;
    const wide = [768, 1280, T.MathUtils.clamp(32*Math.ceil(renderer.domElement.width/32), 1280, 2880)][fine];
    if (drawn === seconds && target.width === wide) return;
    drawn = seconds;
    grains.material.uniforms.height.value = wide*9/16;
    if (target.width !== wide) { target.samples = fine ? 4 : 0; target.setSize(wide, wide*9/16); }
    const level = .55-.05*seconds, before = renderer.getRenderTarget(), at = falling.attributes.position;
    cut.position.set(0, level, 1.16);
    heat.position.set(0, level, 1.6);
    for (let i = 0; i < many; i++) {
      const a = starts[3*i], b = starts[3*i+1], c = starts[3*i+2], t = (seconds+3+b*2.4)%2.4;
      at.setXYZ(i, (a-.5)*5.12+(c-.5)*.21*t, level-.8*t*t, 1.15+.05*c+.18*c*t);
      heatOfGrain.setXY(i, .006+.017*c*c, (.52+.44*c)*ease(0,.09,t)*Math.exp(-.96*t)*(1-ease(1.95,2.36,t)));
    }
    heatOfGrain.needsUpdate = true;
    at.needsUpdate = true;
    view(camera, [-1.9+.10*seconds, 1.75, 6.2-.12*seconds], [.75, 2.45, -1.4]);
    camera.updateMatrixWorld();
    suited.root.position.set(-.55+.10*seconds, 2.25+.06*Math.sin(seconds*.9), .55);
    suited.root.rotation.set(.62, -.72-.10*seconds, .16, 'YXZ');
    suited.move(20+seconds, { look:.55, left:.35, right:.95, spread:.9, energy:.12 });
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(before);
  }
  return { texture:target.texture, scene, camera, draw, dispose:() => target.dispose() };
}
