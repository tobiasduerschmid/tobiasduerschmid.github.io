// A ceramic carapace cast in Blender and six independently hinged tools.
// Local +Z points out of the rail. X follows it. The four corner feet
// grip both rails while a pair of torches trace the joints between them.
import { fileRoot } from './file-root.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { welds } from './weld.mjs';
import { answer, masterModel, sculptFor } from './assets.mjs';
import { opticsSize } from './light-fineness.mjs';
import { engrave, finishFor } from './surface-detail.mjs';

export async function shell() {
  const master = await masterModel('solar-weaver');
  if (master) return master.shell;
  const sculpt = sculptFor('solar-weaver');
  const bytes = await (await answer((fileRoot + 'models/solar-weaver.bin'))).arrayBuffer();
  const [n, triangles] = new Uint32Array(bytes, 0, 2);
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.BufferAttribute(new Float32Array(bytes, 8, n*3), 3));
  shape.setAttribute('normal', new T.BufferAttribute(new Float32Array(bytes, 8+n*12, n*3), 3));
  shape.setAttribute('surface', new T.BufferAttribute(new Uint8Array(bytes, 8+n*24, n), 1));
  shape.setAttribute('occlusion', new T.BufferAttribute(new Uint8Array(bytes, 8+n*25, n), 1, true));
  shape.setIndex(new T.BufferAttribute(new Uint16Array(bytes, 8+n*26, triangles), 1));
  await sculpt({ shell:shape });
  return shape;
}

// Metres per model unit, shared by the docking rail and both work sites.
export const weaverScale = .17;

// The Blender girder has chords at ±.42 m with a .034 m radius.
// Narrow its cross section without changing the pitch of the bracing.
const halfGauge = .23, section = halfGauge/.42;
export const rail = { section, halfGauge, top:halfGauge+.034*section };

// In orbit use the same moving source as the suit and the truss. Inside
// the hull the fixed, warm cabin lamps light the machines from below.
function enamel(starWay) {
  return new T.ShaderMaterial({
    uniforms:{ starWay:{ value:starWay || new T.Vector3() } },
    defaultAttributeValues:{ surface:[0], occlusion:[1] },
    vertexShader:`
      attribute float surface, occlusion;
      varying vec3 N, V, finish, local;
      void main(){
        local = position;
        mat3 basis = mat3(instanceMatrix);
        vec3 scale2 = vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
        N = normalMatrix * (basis * (normal / scale2));
        vec4 p = modelViewMatrix * instanceMatrix * vec4(position,1.);
        V = -p.xyz;
        finish = vec3(instanceColor.x < .5 ? surface : instanceColor.x-1., occlusion, instanceColor.y);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader:`
      uniform vec3 starWay;
      varying vec3 N, V, finish, local;
      ${finishFor()}
      void main(){
        float m = finish.x, ao = .5+.5*finish.y;
        vec3 n = normalize(N), v = normalize(V), r = reflect(-v,n);
        float edge = pow(1.-clamp(dot(n,v),0.,1.),3.);
        vec3 star = dot(starWay,starWay) > .5 ? mat3(viewMatrix)*starWay : normalize(vec3(.24,-.86,-.43));
        vec3 sky = normalize(vec3(-.55,.78,.31));
        vec3 honey = vec3(1.,.46,.115), ice = vec3(.30,.74,1.);
        vec3 base = m < .5 ? vec3(.48,.64,.69) : m < 1.5 ? vec3(.046,.085,.14)
                  : m < 2.5 ? vec3(.85,.41,.095) : vec3(.009,.022,.043);
        vec3 diffuse = vec3(.057,.071,.084) + .54*ice*max(0.,dot(n,sky))
                     + 3.9*honey*max(0.,dot(star,n));
        vec3 reflection = 5.*honey*pow(max(0.,dot(r,star)),12.) + 2.*ice*pow(max(0.,dot(r,sky)),18.)
                        + .6*ice*smoothstep(.4,.96,r.y) + 1.42*honey*smoothstep(.33,.92,dot(r,star));
        float metal = step(.5,m)*(1.-step(2.5,m));
        ${engrave(`
          // Glaze pools around the pores in the pale ceramic. The dark
          // actuators have axial polish and a tighter reflection of the sun.
          float speck=mineral(local*124.);
          float glaze=smoothstep(.63,.94,speck)*seenAt(local*124.)*(1.-metal);
          float lathe=lineAt(1460.*length(local.xy)+110.*local.z);
          base*=1.-.19*glaze+.043*lathe*metal;
          vec3 polish=reflect(-v,raisedBy(n,-V,.000016*speck,seenAt(local*124.)));
          reflection+=honey*(.24+.67*metal)*pow(max(dot(polish,star),0.),96.);
          reflection+=ice*.30*pow(max(dot(polish,sky),0.),78.);
        `)}
        vec3 c = base*diffuse + reflection*mix(vec3(.14+.62*edge),sqrt(base),metal)
               + edge*(ice*.23+honey*max(0.,dot(n,star)));
        // Fine machining lines stay fixed to the part. Let them disappear
        // gradually as the lens recedes past the resolving limit.
        float cut = 85.*length(local.xy) + local.z*42.;
        float detail = 1.-smoothstep(.16,.53,fwidth(cut));
        c *= 1.+detail*(.049*sin(cut*6.283185)+.027*sin(cut*17.));
        if(m>3.5) c = (m<4.5 ? vec3(.035,2.9,5.) : vec3(4.,1.1,.075))*finish.z;
        gl_FragColor = vec4(ao*c,1.);
      }`
  });
}

const point = (x,y,z) => new T.Vector3(x,y,z);
const up = point(0,1,0);
const steel = 1, gold = 2, arc = 4;

/** A batch owns its buffers. Instances of the same part share one draw. */
export async function createWeavers(count, { docked=false, starWay } = {}) {
  const root = new T.Group(), paint = enamel(starWay), matrix = new T.Matrix4(), tag = new T.Color();
  const scale = new T.Vector3(), rotation = new T.Quaternion(), base = new T.Matrix4();
  const batch = (shape, size, material = paint) => {
    const mesh = new T.InstancedMesh(shape, material, size*count);
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  };
  const bodies = batch(await shell(), 1), joints = batch(new T.SphereGeometry(1, opticsSize(12,40), opticsSize(8,24)), 18);
  const shafts = batch(new T.CylinderGeometry(.84,1,1,opticsSize(10,36)), 6*8+4*6);
  const jets = docked ? null : welds(count*2);
  if(jets) root.add(jets.mesh);
  const flares = !docked && batch(new T.PlaneGeometry(1,1), 2, new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 offset;
      void main(){
        vec4 p = modelViewMatrix * instanceMatrix[3];
        offset = position.xy * 2.;
        p.xy += position.xy * length((modelViewMatrix * instanceMatrix)[0].xyz);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader:`
      varying vec2 offset;
      void main(){
        float d = length(offset);
        float ray = exp(-abs(offset.y)*60.-abs(offset.x)*4.);
        ${engrave(`
          float width=max(.016,fwidth(offset.y));
          ray=exp(-abs(offset.y)/width-abs(offset.x)*4.)*(.016/width);
          ray+=.13*exp(-abs(offset.x)/width-abs(offset.y)*7.)*(.016/width);
        `)}
        gl_FragColor = vec4(vec3(.24,.74,1.)*(exp(-7.5*d)*1.8+ray)*smoothstep(0.,.6,1.-d),1.);
      }`
  }));
  const axis = point(1,0,0);
  const direction = new T.Vector3(), centre = new T.Vector3();
  function pose(index, position, attitude, { fold=0, pulse=1, phase=0, tilt=0, height=1.2, welding=1, draw, wheel=0 } = {}) {
    const span = rail.halfGauge/weaverScale;
    base.compose(position, attitude, scale.setScalar(weaverScale));
    bodies.setMatrixAt(index, matrix.makeRotationX(tilt).premultiply(base));
    bodies.setColorAt(index, tag.setRGB(0, pulse, 0));
    let joint = index*18, rod = index*72;
    function ball(p, r, metal) {
      matrix.makeScale(r,r,r).setPosition(p).premultiply(base);
      joints.setMatrixAt(joint, matrix);
      joints.setColorAt(joint++, tag.setRGB(metal+1, pulse, 0));
    }
    function bar(a,b,r,metal) {
      direction.subVectors(b,a);
      scale.set(r,direction.length(),r);
      rotation.setFromUnitVectors(up,direction.normalize());
      matrix.compose(centre.lerpVectors(a,b,.5), rotation, scale).premultiply(base);
      shafts.setMatrixAt(rod, matrix);
      shafts.setColorAt(rod++, tag.setRGB(metal+1,pulse,0));
    }
    for(let k=0;k<6;k++) {
      const angle = Math.PI/6 + k*Math.PI/3, x = Math.cos(angle), y = Math.sin(angle), tool = k%3===1;
      const hip = point(.855*x,.855*y,-.035).applyAxisAngle(axis, tilt);
      const reach = 1-fold, side = Math.sign(y);
      const foot = point(tool ? .78*Math.sin(phase+side)*reach : x*(1.69-.72*fold),
        y*.76*fold + side*span*reach, -.82*fold-height*reach);
      // The running shoes stay seated while the two welding tips scan the
      // edges or travel at a fixed distance ahead of the chassis.
      if(tool && draw !== undefined) foot.x = T.MathUtils.lerp(foot.x,draw,reach);
      const elbow = point(x*(1.77-.50*fold), y*(1.66-.38*fold), hip.z+.14-.45*fold);
      if(tool) elbow.x += foot.x*.65;
      // A rigid upper arm pivots at the hip. Only the lower piston slides.
      elbow.sub(hip).setLength(.98-.50*fold).add(hip);
      const wrist = foot.clone().add(point(0,0,tool ? .27 : .36));
      ball(hip,.101,gold);
      ball(elbow,.108,steel);
      ball(wrist,.078,gold);
      bar(hip,elbow,.072,steel);
      bar(hip.clone().lerp(elbow,.14),hip.clone().lerp(elbow,.69),.088,0);
      bar(elbow,wrist,.049,gold);
      bar(elbow,elbow.clone().lerp(wrist,.56),.073,steel);
      bar(elbow.clone().lerp(wrist,.48),elbow.clone().lerp(wrist,.54),.079,arc);
      if(tool) {
        // A narrow plasma bridge between the ceramic nozzle and the metal.
        bar(wrist,foot,.031,arc);
        bar(wrist,foot.clone().add(point(0,0,.11)),.082,steel);
        bar(foot.clone().add(point(0,0,.16)),foot.clone().add(point(0,0,.066)),.064,gold);
      } else {
        // Each running shoe straddles the crest. The roller is tangent to
        // the rail, with a flange on either side and a rotating brass pin.
        const hub = foot.clone().add(point(0,0,.102));
        const onShoe = (y,z=0) => hub.clone().add(point(0,y,z));
        bar(wrist,hub,.071,steel);
        bar(onShoe(-.145),onShoe(.145),.043,gold);
        bar(onShoe(-.094),onShoe(.094),.11,steel);
        for(const sign of [-1,1]) {
          bar(onShoe(.092*sign),onShoe(.131*sign),.149,gold);
          bar(onShoe(.131*sign),onShoe(.148*sign),.091,steel);
          const pin = point(.069*Math.sin(wheel),0,.069*Math.cos(wheel));
          bar(onShoe(.153*sign).add(pin),onShoe(.153*sign).sub(pin),.017,gold);
        }
      }
      if(tool && jets) {
        const tip = index*2 + (k===1?0:1), size = .001+welding*pulse*1.67;
        const hot = foot.clone().add(point(0,0,.05));
        jets.spray(tip,matrix.makeTranslation(hot).premultiply(base),side,welding*pulse,phase);
        flares.setMatrixAt(tip,matrix.makeScale(size,size,size).setPosition(hot).premultiply(base));
      }
    }
  }
  const batches = docked ? [bodies,joints,shafts] : [bodies,joints,shafts,flares,jets.mesh];
  function finish() {
    for(const mesh of batches) {
      mesh.instanceMatrix.needsUpdate = true;
      if(mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  return { root, pose, finish };
}
