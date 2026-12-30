// The single pieces in the dust of the clear floor: stones that lie on it, crumbs that have rolled out of the ridges, and what her glove throws up. Nothing slows that down, because there is no air, so every grain flies a clean low bow, and lies where it falls.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

/** The same numbers in every showing, 0 to 1. */
const chance = n => { const x = Math.sin(n*91.7+4.1)*43758.5453; return x-Math.floor(x); };
/** A broken stone about one unit large: a ball from which a few flat pieces are gone, as OWN says. FINE is how often its faces are cut in four. */
export function stoneShape(own, fine) {
  const shape = new T.IcosahedronGeometry(1, fine), at = shape.attributes.position, place = new T.Vector3(), cuts = Array.from({ length:9 }, (_, k) => { const high = 2*chance(own+k*.37)-1, turn = 6.2832*chance(own+k*.71+.2), flat = Math.sqrt(1-high*high); return [new T.Vector3(flat*Math.cos(turn), high, flat*Math.sin(turn)), .62+.30*chance(own+k*.53+.4)]; });
  for (let i = 0; i < at.count; i++) {
    place.fromBufferAttribute(at, i).normalize();
    const far = Math.min(1, ...cuts.map(([way, away]) => { const along = place.dot(way); return along > .05 ? away/along : 9; })), rough = 1+.030*Math.sin(place.x*11+own)*Math.sin(place.y*13+2*own)+.020*Math.sin(place.z*23+place.x*17);
    at.setXYZ(i, place.x*far*rough, place.y*far*rough*.78, place.z*far*rough);
  }
  shape.computeVertexNormals();
  return shape;
}
/** Stones on the dust, many tiny ones and few large ones, each a little sunk in. In the low light of the lamps each throws a long shadow. BUSY(x, z) says where none may lie, and MATERIAL is what they are of. */
export function createStones(material, busy) {
  // The first three kinds are for stones that one sees as a shape, the others for all that are only a few pixels large.
  const root = new T.Group(), pose = new T.Object3D(), kinds = [[1, 2], [5, 2], [9, 2], [3, 0], [7, 0], [11, 0]].map(([own, fine]) => stoneShape(own, fine)), poses = kinds.map(() => []);
  for (let i = 0; i < 1500; i++) {
    const away = .16+2.7*chance(i)**1.4, turn = 6.2832*chance(i+.31), x = away*Math.cos(turn), z = away*Math.sin(turn)-.1, size = .0011+.0150*chance(i+.62)**8;
    if (busy(x, z)) continue;
    pose.position.set(x, .0042+size*.30, z);
    pose.rotation.set(.7*chance(i+.11), 6.2832*chance(i+.22), .7*chance(i+.44));
    pose.scale.set(size*(.8+.5*chance(i+.77)), size*(.7+.4*chance(i+.88)), size);
    pose.updateMatrix();
    poses[i%3+(size < .0035 ? 3 : 0)].push(pose.matrix.clone());
  }
  kinds.forEach((shape, n) => { const stones = new T.InstancedMesh(shape, material, poses[n].length); poses[n].forEach((matrix, i) => stones.setMatrixAt(i, matrix)); root.add(Object.assign(stones, { castShadow:true, receiveShadow:true })); });
  return root;
}
/**
 * Crumbs of dust that stick together, wherever it has been turned over, and a few on the wiped glass. They are always there; the picture of the moment (RELIEF, `reliefAt` of the ground, with its UNIFORMS) says for each of them whether one sees it now, and how high it lies.
 */
export function createCrumbs({ field, relief, uniforms, colour }) {
  const many = 9000, shape = stoneShape(3, 0), places = new Float32Array(4*many), turns = new Float32Array(4*many);
  for (let i = 0; i < many; i++) {
    places.set([field.middle[0]+(chance(i+.13)-.5)*field.wide[0], field.middle[1]+(chance(i+.57)-.5)*field.wide[1], .00045+.0030*chance(i+.91)**6, chance(i+.29)], 4*i);
    turns.set([6.2832*chance(i+.05), 6.2832*chance(i+.41), .75+.5*chance(i+.66), .7+.6*chance(i+.83)], 4*i);
  }
  const instanced = new T.InstancedBufferGeometry();
  instanced.index = shape.index;
  for (const name of ['position', 'normal']) instanced.setAttribute(name, shape.attributes[name]);
  instanced.setAttribute('lies', new T.InstancedBufferAttribute(places, 4));
  instanced.setAttribute('turns', new T.InstancedBufferAttribute(turns, 4));
  instanced.instanceCount = many;
  const own = `attribute vec4 lies, turns; ${relief}
    mat3 crumbTurned() { float a=turns.x, b=turns.y, ca=cos(a), sa=sin(a), cb=cos(b), sb=sin(b); return mat3(ca,0.,-sa,0.,1.,0.,sa,0.,ca)*mat3(1.,0.,0.,0.,cb,sb,0.,-sb,cb); }`, puts = `
    { vec4 here=reliefAt(lies.xy); float worked=smoothstep(.25,.75,here.w), onGlass=step(here.x,.00035); bool there=lies.w < mix(worked*.95,.15,onGlass); float size=there ? lies.z*mix(1.,.55,onGlass) : 0.;
      transformed=crumbTurned()*(transformed*vec3(turns.z,.85,turns.w))*size; transformed+=vec3(lies.x,here.x+size*.38,lies.y); }`;
  const material = new T.MeshStandardMaterial({ color:new T.Color(...colour), roughness:1, metalness:0 }), shadow = new T.MeshDepthMaterial({ depthPacking:T.RGBADepthPacking });
  for (const one of [material, shadow]) {
    one.customProgramCacheKey = () => 'crumbs'+(one === shadow);
    one.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n'+own).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal=crumbTurned()*objectNormal;').replace('#include <begin_vertex>', '#include <begin_vertex>\n'+puts);
    };
  }
  return Object.assign(new T.Mesh(instanced, material), { customDepthMaterial:shadow, castShadow:true, receiveShadow:true, frustumCulled:false });
}
/**
 * Grains that fly without air. Each is told by where it begins, its way in metres a second, when it leaves, how large it is, and on what height it comes to rest. It is drawn as the streak that it leaves on the film while the shutter is open, a short time, because all
 * other things here are sharp, too. `live(after, renderer, lights)` shows them at a second, in the light of two spot lights.
 */
function createGrains(grains) {
  const shape = new T.InstancedBufferGeometry(), listed = { from:[], way:[], about:[] };
  for (const { from, way, leaves, size, rests = 0 } of grains) { listed.from.push(...from); listed.way.push(...way); listed.about.push(leaves, size, rests); }
  shape.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, list] of Object.entries(listed)) shape.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(list), 3));
  shape.instanceCount = grains.length;
  const uniforms = { clock:{ value:0 }, sheet:{ value:new T.Vector2(1920, 1080) }, lightAt:{ value:[new T.Vector3(), new T.Vector3()] }, lightTo:{ value:[new T.Vector3(), new T.Vector3()] }, strong:{ value:[0, 0] }, wide:{ value:[0, 0] } }, material = new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:`attribute vec3 from, way, about; uniform float clock, strong[2], wide[2]; uniform vec2 sheet; uniform vec3 lightAt[2], lightTo[2]; varying vec4 light; varying vec2 on;
      const float falls=.81; vec4 seen(vec3 p) { return projectionMatrix*viewMatrix*vec4(p,1.); }
      vec3 litBy(vec3 p,int n) { vec3 to=lightAt[n]-p; float far2=dot(to,to), beam=smoothstep(wide[n]-.25,1.,dot(-to/sqrt(far2),lightTo[n])); return vec3(.26,.29,.33)*strong[n]*(.05+.95*beam)/(.02+far2)*.32; }
      void main() {
        // It flies until it is down, and lies there.
        float lands=(way.y+sqrt(way.y*way.y+4.*falls*max(0.,from.y-about.z)))/(2.*falls), t=clock-about.x, a=clamp(t,0.,lands), b=clamp(t-1./180.,0.,lands); vec3 p=from+way*a-vec3(0.,falls*a*a,0.), q=from+way*b-vec3(0.,falls*b*b,0.); on=position.xy;
        vec4 one=seen(p), two=seen(q); vec2 u=one.xy/one.w*sheet*.5, v=two.xy/two.w*sheet*.5, d=u-v; float long_=length(d), own=about.y*projectionMatrix[1][1]*.5*sheet.y/one.w, half_=max(own,.62); d=long_ > .01 ? d/long_ : vec2(1.,0.);
        vec2 at=mix(v,u,.5+.5*position.x)+d*position.x*half_+vec2(-d.y,d.x)*position.y*half_; gl_Position=vec4(at/sheet*2.*one.w,one.z-.0004,one.w); if (t <= 0.) gl_Position=vec4(9.,9.,9.,1.);
        // As much light as the grain really sends, however thin it is drawn.
        float covers=min(1.,own*own*1.57/(half_*(half_+.5*long_))); light=vec4((litBy(p,0)+litBy(p,1)+vec3(.004,.008,.020))*covers,covers);
      }`,
    fragmentShader:'varying vec4 light; varying vec2 on; void main() { float far=max(0.,dot(on,on)-.4); gl_FragColor=light*exp(-1.6*far); }',
  });
  return Object.assign(new T.Mesh(shape, material), {
    frustumCulled:false,
    live(after, renderer, lights) {
      uniforms.clock.value = after;
      renderer.getDrawingBufferSize(uniforms.sheet.value);
      lights.forEach((light, n) => { uniforms.lightAt.value[n].copy(light.position); uniforms.lightTo.value[n].copy(light.target.position).sub(light.position).normalize(); uniforms.strong.value[n] = light.intensity; uniforms.wide.value[n] = Math.cos(light.angle); });
    },
  });
}
/** What jumps aside when a knee comes down: LANDS says when, AT where in the x and z of three.js, and WIDE how large it is. */
const pushedAside = ({ lands, at:[x, z], wide }, n) => Array.from({ length:500 }, (_, i) => {
  const own = 9001+3001*n+i, turn = 6.2832*chance(own), goes = .05+.36*chance(own+.4)**2, [c, s] = [Math.cos(turn), Math.sin(turn)];
  return { from:[x+wide*c, .004+.006*chance(own+.3), z+wide*s], way:[goes*c, .05+.55*goes*chance(own+.6), goes*s], leaves:lands+.05*chance(own+.9), size:.00014+.00130*chance(own+.5)**4 };
});
/** What the glove throws up while it wipes. STROKES are lists of moments { time, edge, way, speed } of the edge that goes ahead. And what flies when somebody kneels down, KNEES as `pushedAside` has them. */
export function createFlyingGrains(strokes, knees) {
  return createGrains([...knees.flatMap(pushedAside), ...strokes.filter(moments => moments.length > 2).flatMap((moments, n) => Array.from({ length:1500 }, (_, i) => {
    const own = 3001*n+i, { time, edge:[x0, z0, x1, z1], way:[wx, wz], speed } = moments[Math.floor(chance(own)*moments.length)], t = chance(own+.2), high = chance(own+.6), goes = speed*(.25+1.30*chance(own+.4)**1.4), aside = ((2*t-1)*.30+.35*(chance(own+.8)-.5))*speed;
    return { from:[x0+(x1-x0)*t+wx*.012, .004+.010*chance(own+.3), z0+(z1-z0)*t+wz*.012], way:[wx*goes-wz*aside, .06+.62*high*high*Math.min(1, speed), wz*goes+wx*aside], leaves:time+chance(own+.9)/60, size:.00014+.00120*chance(own+.5)**4 };
  }))]);
}
/**
 * What falls when the pane of the door comes out of its bed: the dust that has lain in the gap for all the time, first a breath of it that the seal throws out before the glass, then a thin curtain, and some more when the pane lands and when it goes aside. FROM and
 * TO are the ends of the gap, FRONT how far the glass is from the middle, and LEDGE the height of the lower bar, on which some of it stays.
 */
export function createFallingDust({ from, to, front, ledge, sinks, slides }) {
  const lands = sinks+.80;
  return createGrains(Array.from({ length:4200 }, (_, i) => {
    const a = chance(i+.11), breath = a < .34, thud = a > .80, out = chance(i+.27), wide = to-from, x = from+wide*chance(i+.53), leaves = breath ? sinks+.10*chance(i+.35) : thud ? lands+.16*chance(i+.35)**2 : sinks+.12+1.5*chance(i+.35)**1.6;
    // In places there was more of it than in others.
    const lumps = .5+.5*Math.sin(x*17+1)*Math.sin(x*41+2), size = (.00009+.00060*chance(i+.71)**6)*(.5+.8*lumps);
    return { from:[x, -.004-.010*chance(i+.83), front+.0010+.006*out], way:[(chance(i+.19)-.5)*(breath ? .22 : .05), breath ? -.05+.16*chance(i+.61) : -.03*chance(i+.61), breath ? .03+.26*out*out : .004+.03*out*out*out], leaves:leaves+(leaves > slides ? .3*chance(i+.4) : 0), size, rests:out < .30 && !breath ? ledge : -2 };
  }));
}
