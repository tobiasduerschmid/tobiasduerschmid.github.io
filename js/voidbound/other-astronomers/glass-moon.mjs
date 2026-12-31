// A film in the archive: one of the builders, in a clear skin full of water, before a stone of the library that is being cut on the grey moon. It runs while Sophia says "And even video."
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { picture } from './assets.mjs';
import { ease, sequence } from './sea.mjs';
import { view } from './set.mjs';
import { createSuited } from './suit.mjs';
import { broken, lunarFloor, quarryStone } from './glass-regolith.mjs';
import { opticsSize } from './light-fineness.mjs';
import { rests } from './light-prepare.mjs';
import { engrave, finishFor } from './surface-detail.mjs';

// Low over the camera's left shoulder, so the hand and its shadow reach
// in the same direction. The floor, rings and water suit share this sky.
const toStar = new T.Vector3(-.51, .108, .855).normalize();

/** The stone: straight where it has been cut, rough where it still belongs to the rock. */
async function stoneOf(material,rest) {
  const density=opticsSize(1,3);
  const shape = new T.BoxGeometry(5.2, 11, 2.2, 64*density, 120*density, 28*density), at = shape.attributes.position;
  for (let i = 0; i < at.count; i++) {
    if (i%1024===0) await rest();
    const x = at.getX(i), y = at.getY(i), z = at.getZ(i);
    if (y>=-3.39) continue;
    const rough = 1-ease(-4.16, -3.39, y), out = rough*(.34+.20*broken(x*.9, y*.9, z*.9)), r = Math.hypot(x/2.6, z/1.1);
    at.setXYZ(i, x*(1+out/2.6/Math.max(r, .4)), y, z*(1+out/1.1/Math.max(r, .4)));
  }
  shape.computeVertexNormals();
  return new T.Mesh(shape, material);
}

// Both surfaces share a polar axis and cast shadows on one another.
function ringedPlanet() {
  const vertexShader = `
    varying vec3 local, eye;
    void main(){
      local=position;
      vec4 p=modelViewMatrix*vec4(position,1.);
      eye=-p.xyz*mat3(modelViewMatrix);
      gl_Position=projectionMatrix*p;
    }`;
  const sky = `
    ${finishFor()}
    varying vec3 local, eye;
    uniform vec3 sun;
    // The same particles block more light at a grazing angle.
    float opacity(float r, float angle){
      float blur=.42*fwidth(r);
      float edge=smoothstep(15.,16.7,r)*(1.-smoothstep(24.9,26.,r));
      float gap=smoothstep(.20-blur,.37+blur,abs(r-22.));
      float dust=.148+.044*sin(r*3.)+.027*sin(r*9.)+.053*cos(r*1.12);
      ${engrave(`
        dust+=.034*lineAt(r*30.)+.032*lineAt(r*53.+sin(r*9.));
        gap*=.36+.64*smoothstep(.03,.21+blur,abs(r-24.4));
      `)}
      return 1.-exp(-edge*gap*max(.014,dust)/max(.07,abs(angle)));
    }`;
  const sun = { value:toStar.clone() };
  const planet = new T.Mesh(new T.SphereGeometry(12,opticsSize(128,320),opticsSize(80,160)), new T.ShaderMaterial({
    uniforms:{sun}, vertexShader,
    fragmentShader:sky+`
      void main(){
        vec3 n=normalize(local);
        float h=n.z+.013*sin(7.*n.x+12.*n.z)+.005*cos(9.*n.y);
        // One long-lived storm pulls the neighbouring cloud belts around it.
        vec2 q=vec2(dot(n.xy,vec2(.92,-.39))/.174,(h-.29)/.056);
        float vortex=exp(-.73*dot(q,q));
        h+=.051*(q.x-.75*q.y)*vortex;
        ${engrave(`
          vec3 stream=vec3(n.xy*5.,h*26.);
          h+=.028*(mineral(stream)-.5)*seenAt(stream);
        `)}
        float gas=.51+.21*sin(19.*h)+.17*sin(38.*h+.7)+.083*cos(82.*h)+.057*cos(170.*h);
        ${engrave(`
          vec3 winds=vec3(n.xy*19.,h*105.);
          float curl=mineral(winds+n.yzx*3.)-.5;
          gas+=.31*curl*seenAt(winds)+.069*lineAt(h*443.+3.*curl);
        `)}
        float t=-local.z/sun.z;
        float shadow=opacity(length(local.xy+t*sun.xy),sun.z)*step(0.,t);
        float altitude=dot(n,sun), rim=pow(1.-clamp(dot(n,normalize(eye)),0.,1.),3.);
        float day=smoothstep(-.17,.18,altitude)*(.19+.81*max(0.,altitude));
        vec3 cloud=mix(vec3(.081,.041,.027),vec3(.37,.27,.162),gas);
        cloud=mix(cloud,vec3(.36,.285,.19),vortex*.67);
        vec3 haze=vec3(.018,.025,.034)*rim*smoothstep(-.42,.43,altitude);
        vec3 night=vec3(.003,.0045,.008)*(.54+.59*gas+.54*rim);
        gl_FragColor=vec4((cloud*day+haze)*(1.-shadow)+night,1.);
      }`
  }));
  const ring = new T.Mesh(new T.RingGeometry(15,26,opticsSize(256,768)), new T.ShaderMaterial({
    uniforms:{sun}, vertexShader, transparent:true, side:T.DoubleSide, depthWrite:false,
    fragmentShader:sky+`
      void main(){
        float r=length(local), t=max(0.,dot(-local,sun));
        float penumbra=.41+.061*t;
        float day=smoothstep(12.-penumbra,12.+penumbra,length(local+t*sun));
        float dust=opacity(r,normalize(eye).z);
        vec3 ice=mix(vec3(.125,.096,.075),vec3(.18,.148,.109),dust);
        // Reflected light from the planet remains in its shadow.
        vec3 bounce=vec3(.012,.011,.013)*(144./(r*r));
        gl_FragColor=vec4(ice*day+bounce,dust);
      }`
  }));
  ring.rotation.set(-1.20, -.16, .24, 'ZYX');
  planet.quaternion.copy(ring.quaternion);
  sun.value.applyQuaternion(planet.quaternion.clone().invert());
  return { planet, ring };
}

// The wire runs in insulating guides. Only the collars travel down the
// posts, which stay fixed in sockets sunk through the loose surface.
const halfSpan = 3.85, wireDepth = 1.106;
function wireSaw(works) {
  const slide = new T.Group();
  const brass = new T.MeshStandardMaterial({ color:0x99704a, metalness:.79, roughness:.33 });
  const sleeve = new T.MeshStandardMaterial({ color:0x463f40, metalness:.48, roughness:.46 });
  const hot = new T.MeshBasicMaterial({ color:new T.Color(14, 7, 2.2) });
  slide.add(new T.Mesh(new T.BoxGeometry(2*halfSpan,.022,.022),hot));
  function mount(parent, radius, length, material, x, y, z=0) {
    const part = new T.Mesh(new T.CylinderGeometry(radius,.94*radius,length,opticsSize(20,44)), material);
    part.position.set(x,y,z);
    part.castShadow = part.receiveShadow = true;
    parent.add(part);
  }
  for (const side of [-1,1]) {
    const x = side*halfSpan;
    mount(works, .044, 9, brass, x,0,wireDepth);
    mount(works, .128,.36, sleeve, x,-4.28,wireDepth);
    mount(works, .114,.046, brass, x,-4.08,wireDepth);
    mount(slide, .068,.155, sleeve, x,0);
    for (const end of [-1,1]) mount(slide, .077,.024, brass, x,end*.079);
  }
  works.add(slide);
  return slide;
}

export async function createMoon({ renderer, rest = rests() }) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(36, 16/9, .05, 300), target = new T.WebGLRenderTarget(16, 9, { type:T.HalfFloatType, samples:4, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter });
  target.texture.userData.ownPicture = true;      // see waterLayer() in suit.mjs
  const [suited, grain] = await Promise.all([createSuited({ seed:5, star:{ way:toStar.clone(), wide:.4, skyReflection:true, solidBehind:true, colour:new T.Color(3.4, 2.5, 1.5) } }), picture('glass-metal')]);
  scene.background = new T.Color(.0003, .0004, .0006);
  const floor = await lunarFloor(toStar,rest);
  const wire = { value:.55 };
  const slab = new T.MeshStandardMaterial({ color:0x4c4a4b, roughness:.9, bumpMap:grain, bumpScale:.14 });
  const stone = await stoneOf(quarryStone(slab,wire),rest);

  stone.position.set(3.5, 4.2, -2.6);
  stone.rotation.y = -.34;
  const sun = new T.DirectionalLight(new T.Color(1, .78, .50), 2.72);
  sun.position.copy(toStar).multiplyScalar(24);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(opticsSize(2048,4096));
  Object.assign(sun.shadow.camera, { left:-6, right:6, top:8, bottom:-3, near:1, far:60 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -.00012;
  sun.shadow.normalBias = .006;
  // Low reflected light from the regolith reaches the base of the cut.
  const bounce = new T.DirectionalLight(0xc6bbae, 2.12);
  bounce.position.set(-2, -2, 3);
  scene.add(bounce);
  stone.castShadow = stone.receiveShadow = true;
  // The great ringed planet stands over the ridge and lights the night side a little.
  const { planet, ring } = ringedPlanet();
  planet.position.set(-9, 40, -190);
  ring.position.copy(planet.position);
  // Where the wire goes through the stone it glows, and the dust falls straight, because there is no air.
  const heat = new T.PointLight(0xff9a4a, 3.6, 6, 2), random = sequence(4), many = 900;
  const falling = new T.BufferGeometry(), starts = Float32Array.from({ length:many*3 }, () => random());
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
  works.add(heat, grains);
  const cut = wireSaw(works);
  suited.root.scale.setScalar(1.25);
  suited.mesh.castShadow = true;
  scene.add(...floor, stone, sun, planet, ring, works, suited.root, new T.HemisphereLight(0x3f6cb0, 0x3a3c4c, .30));

  /** Draws the film as it is NOW, in seconds after its beginning, as large as the computer can (FINE). */
  let drawn;
  function draw(now, fine = 2) {
    // An old film may have fewer pictures in a second, where the computer is small.
    const seconds = fine < 2 ? Math.floor(now*[15, 24][fine])/[15, 24][fine] : now;
    const wide = [768, 1280, T.MathUtils.clamp(32*Math.ceil(renderer.domElement.width/32), 1280, opticsSize(2880,6144))][fine];
    if (drawn === seconds && target.width === wide) return;
    drawn = seconds;
    grains.material.uniforms.height.value = wide*9/16;
    if (target.width !== wide) { target.samples = fine ? 4 : 0; target.setSize(wide, wide*9/16); }
    const level = .55-.05*seconds, before = renderer.getRenderTarget(), at = falling.attributes.position;
    wire.value = level;
    cut.position.set(0, level, wireDepth);
    heat.position.set(0, level, 1.6);
    for (let i = 0; i < many; i++) {
      const a = starts[3*i], b = starts[3*i+1], c = starts[3*i+2], t = (seconds+3+b*2.4)%2.4;
      at.setXYZ(i, (a-.5)*5.12+(c-.5)*.21*t, level-.8*t*t, wireDepth+.018+.03*c+.18*c*t);
      heatOfGrain.setXY(i, .006+.017*c*c, (.52+.44*c)*ease(0,.09,t)*Math.exp(-.96*t)*(1-ease(1.95,2.36,t)));
    }
    heatOfGrain.needsUpdate = true;
    at.needsUpdate = true;
    view(camera, [-1.9+.10*seconds, 1.75, 6.2-.12*seconds], [.75, 2.45, -1.4]);
    camera.updateMatrixWorld();
    suited.root.position.set(-.55+.10*seconds, 2.25+.06*Math.sin(seconds*.9), .55);
    suited.root.rotation.set(.62, -.72-.10*seconds, .16, 'YXZ');
    suited.move(20+seconds, { look:.55, left:.35, right:.95, aside:{ right:.18 }, spread:.9, energy:.12 });
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(before);
  }
  return { texture:target.texture, scene, camera, draw, dispose:() => target.dispose() };
}
