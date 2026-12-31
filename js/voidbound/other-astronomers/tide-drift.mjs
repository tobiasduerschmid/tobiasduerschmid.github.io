// What the water moves over the bed: a thin veil of sand that leaves the crests whenever the flow turns, and single grains that roll to and fro.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { opticsSize } from './light-fineness.mjs';
import { engrave } from './surface-detail.mjs';
import { patched } from './reef-surface.mjs';
import { sequence } from './sea.mjs';
import { land } from './tide-bed.mjs';
import { optics, water } from './water-optics.mjs';

/** One swing to and fro takes so many seconds. */
const SWING = 4.8;
/** Where the water is in its swing: how far it has gone from the middle, from -1 to 1, and an angle that goes round once for every half swing. */
export const swingAt = seconds => ({ goes:Math.sin(2*Math.PI*seconds/SWING), phase:4*Math.PI*seconds/SWING });

const windward = `
    // Every puff lives for one half swing. Then the next one rises somewhere else.
    float half_=seconds/${(SWING/2).toFixed(3)}+.25+.22*(own.z-.5), number=floor(half_), t=fract(half_), way=mod(number,2.)<.5?1.:-1.;
    vec2 p=(vec2(lot(vec3(own.xy*91.,number)),lot(vec3(own.yx*57.,number+7.)))-.5)*vec2(9.,8.)*(.35+.65*own.w)+vec2(.0,-.4);
    // Uphill to the nearest crest: only there the water takes sand along.
    for (int i=0;i<5;i++) { vec4 b=textureLod(bed,bedPlace(p),bedLod(2.5)); p+=clamp(b.gb*.10,-.03,.03); }
    vec4 crest=textureLod(bed,bedPlace(p),bedLod(1.)); float proud=clamp((crest.r-textureLod(bed,bedPlace(p),bedLod(5.5)).r)/.016,0.,1.);
    // The eddy behind the crest lifts it, the returning water carries it back over the crest and lets it fall.
    float up=sin(3.14159*pow(t,.6));
    vec3 at=vec3(p.x+way*(.045-.24*t*t*(1.+.5*own.w))+.015*sin(6.*t+own.z*20.),0.,p.y+.05*(own.w-.5)*t);
    at.y=crest.r+swells(p)+.006+proud*up*(.018+.055*own.z*own.z);
    float density=.11*proud*proud;
    vec3 bounce=vec3(0.);
    float size=(.020+.045*t+.022*own.w)*(.5+.5*proud);`;

// A small cloud dislodged by a single passing pad. The heavy flecks
// settle first, while the fine veil turns back with the tide.
const stirred = `
    float released = (own.w-.5)*1.10;
    float age = skim.z-released;
    float fine = smoothstep(.12,.87,own.y);
    float t = clamp(age/(.82+1.85*fine),0.,1.);
    float up = t<1. ? sin(3.14159*pow(t,.69)) : 0.;
    float angle = 6.2831853*own.x + t*(3.4+1.7*own.w);
    float range = (.017+(.073+.076*fine)*t)*sqrt(own.z);
    float phase = ${(2*Math.PI/SWING).toFixed(6)}*seconds;
    float tide = sin(phase)-sin(phase-${(2*Math.PI/SWING).toFixed(6)}*age);
    vec2 p = skim.xy + released*vec2(-.034,.046);
    p += vec2(.082*tide,.007*up) + range*vec2(cos(angle),sin(angle));
    vec4 crest = textureLod(bed,bedPlace(p),0.);
    float density = mix(.74,.19,fine);
    vec3 bounce = vec3(.163,.098,.042)*(1.08-.56*fine+.54*pow(own.z,4.));
    vec3 at = vec3(p.x,crest.r+.001+up*(.011+.051*own.y+.026*own.z),p.y);
    float size = mix(.0035+.002*own.z,.014+.031*t,fine);`;

const veilMoves = movement => `
  ${optics}
  ${land}
  attribute vec4 own; uniform vec3 skim; uniform float seconds,height; uniform vec2 lens; uniform vec3 sun;
  varying vec4 light; varying float turn;
  precision highp sampler2DShadow; uniform sampler2DShadow shadow; uniform mat4 toShadow;
  float lot(vec3 p) { p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
  void main(){
    ${movement}
    vec4 v=viewMatrix*vec4(at,1.); float z=max(-v.z,.03);
    gl_Position=projectionMatrix*v;
    float disc=min(lens.y*abs(1.-lens.x/z),.036)*2.*height, seen=size*2.*projectionMatrix[1][1]*height*.5/z, wide=sqrt(seen*seen+disc*disc);
    gl_PointSize=min(wide,260.);
    vec3 look=normalize(at-cameraPosition); float ahead=max(dot(look,water.toSun),0.);
    // Where a builder, or the next crest, keeps the sun away, the veil is dark too.
    vec4 q=toShadow*vec4(at,1.); vec2 edge=1.-smoothstep(vec2(.46),vec2(.5),abs(q.xy/q.w-.5));
    float open=mix(1.,texture(shadow,vec3(q.xy/q.w,q.z/q.w-.0004)),edge.x*edge.y)*mix(crest.a,1.,.5*up);
    float alpha=density*up*(1.-t)*(seen*seen)/(wide*wide)*smoothstep(.10,.45,z);
    float metres=length(at-cameraPosition);
    light=vec4((sun*open*sunInWater(at)*(.045+.10*pow(ahead,3.))+water.veil*.5+bounce)*vec3(1.,.86,.62)*exp(-water.clear*metres),alpha*(1.-smoothstep(4.,8.,metres)));
    turn=own.z*6.28;
  }`;
const veilLooks = `
  varying vec4 light; varying float turn; uniform sampler2D cloud;
  void main(){
    vec2 q=(gl_PointCoord-.5)*2.; float round_=max(1.-dot(q,q),0.);
    float c=cos(turn),s=sin(turn), wisps=texture2D(cloud,mat2(c,s,-s,c)*q*.13+turn*.31).b;
    float a=light.a*round_*round_*smoothstep(.25,.75,wisps+.25*round_);
    ${engrave(`
    // Fine suspended grains are most visible in the thin lee of the eddy.
    float fines=texture2D(cloud,mat2(c,s,-s,c)*q*.72+turn).b;
    a*=.5*mix(.62,1.38,smoothstep(.26,.73,fines));
    `)}
    gl_FragColor=vec4(light.rgb*a,a*.55);
  }`;

function veil(scene, bed, shared, cloud, count, movement) {
  const random = sequence(61), shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.BufferAttribute(new Float32Array(3*count), 3));
  shape.setAttribute('own', new T.BufferAttribute(Float32Array.from({ length:4*count }, random), 4));
  const uniforms = { ...bed.uniforms, ...shared, water:{ value:water }, cloud:{ value:cloud }, height:{ value:1080 }, lens:{ value:new T.Vector2(1, 0) }, sun:{ value:new T.Color() }, shadow:{ value:null }, toShadow:{ value:null } };
  const puffs = new T.Points(shape, new T.ShaderMaterial({ uniforms, vertexShader:veilMoves(movement), fragmentShader:veilLooks, transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor }));
  puffs.frustumCulled = false;
  puffs.renderOrder = 4;
  puffs.onBeforeRender = (renderer, inScene, camera) => {
    const { focus = 1, aperture = 0 } = camera.userData, { sun } = inScene.userData;
    uniforms.lens.value.set(focus, aperture*.0375/focus**.75);
    uniforms.height.value = renderer.getRenderTarget()?.height ?? 1080;
    uniforms.sun.value.copy(sun.color).multiplyScalar(sun.intensity);
    uniforms.shadow.value = sun.shadow.map?.depthTexture ?? null;
    uniforms.toShadow.value = sun.shadow.matrix;
    puffs.material.uniformsNeedUpdate = true;
  };
  scene.add(puffs);
  return share => {
    puffs.visible = share>0;
    puffs.geometry.setDrawRange(0, Math.round(share*count));
  };
}

/** Loose grains near the lens. Each rolls as far as the water takes it, turning as a ball of its size has to, and hops a little. */
function rolling(scene, bed, shared, count) {
  const random = sequence(23), shape = new T.IcosahedronGeometry(1, opticsSize(1,3)), at = shape.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)], r = 1 - .22*Math.max(0, x*.8 + y*.5 - .45) - .30*Math.max(0, -z*.9 + y*.3 - .5) - .2*Math.max(0, -x*.7 + z*.6 - .5);
    at.setXYZ(i, x*r*1.2, y*r*.9, z*r);
  }
  shape.computeVertexNormals();
  const material = patched(new T.MeshStandardMaterial({ roughness:.42, metalness:0 }), 'tide rolling', {
    uniforms:{ ...bed.uniforms, ...shared }, vertexDeclare:`uniform float seconds; ${land}
      mat3 rolled; vec3 rollsTo; mat3 turned(float a,float b){float c=cos(a),s=sin(a),d=cos(b),e=sin(b);return mat3(c,s,0.,-s,c,0.,0.,0.,1.)*mat3(d,0.,e,0.,1.,0.,-e,0.,d);}\n`,
    vertex:{
      beginnormal_vertex:`
        { vec3 stands=instanceMatrix[3].xyz; float r=instanceMatrix[0].x, own=fract(stands.x*71.3+stands.z*37.1);
          float a=${(2*Math.PI/SWING).toFixed(5)}*seconds-.5*own, goes=(.010+.030*own*own)*sin(a), hop=abs(sin(a*7.+own*20.))*pow(abs(cos(a)),3.)*r*2.2*own;
          // Three coarser grains crest in the forward swing and lodge on
          // the lee slope. Sample the moving bed even after they settle.
          if (gl_InstanceID<3) {
            float t=smoothstep(8.43,9.88,seconds-.085*float(gl_InstanceID));
            goes=.086*t;
            hop=1.35*r*sin(3.14159*t)*abs(sin(t*10.+own));
          }
          vec2 p=stands.xz+vec2(goes,.2*goes*(own-.5)); vec4 b=textureLod(bed,bedPlace(p),0.);
          rollsTo=vec3(p.x,b.r+swells(p)+r*.72+hop,p.y); rolled=turned(-goes/r*.5+own*40.,own*90.); objectNormal=rolled*objectNormal; }`,
      begin_vertex:'transformed=rolled*transformed+(rollsTo-instanceMatrix[3].xyz)/instanceMatrix[0].x;' },
    // Clear grains: from the dark side one sees the sun through them.
    fragment:{ lights_fragment_begin:`
      #if NUM_DIR_LIGHTS > 0
        reflectedLight.directDiffuse+=directLight.color*diffuseColor.rgb*(.10+.55*pow(max(dot(-geometryViewDir,directLight.direction),0.),3.))*vec3(1.1,.9,.6);
      #endif` },
  });
  const grains = new T.InstancedMesh(shape, material, count), pose = new T.Matrix4(), color = new T.Color();
  const tones = [[.58,.46,.30],[.66,.58,.44],[.42,.27,.13],[.10,.08,.06],[.72,.68,.58]];
  for (let i = 0; i < count; i++) {
    const a = random()*2*Math.PI, r = 1.5*Math.sqrt(random())*random()**.35, size = (.0004 + .0009*random()**3)*(i<4600?1:.48);
    grains.setMatrixAt(i, pose.makeScale(size, size, size).setPosition(-.3 + r*Math.cos(a), 0, .75 + r*Math.sin(a)));
    grains.setColorAt(i, color.setRGB(...tones[Math.floor(random()**1.4*tones.length)]).multiplyScalar(.75 + .5*random()));
  }
  // Beside the dark pebble at (.42,.22). Reuse the first three instances
  // at every quality, keeping the rest of the bed and the water unchanged.
  for (const [i,x,z,r] of [[0,.189,.232,.0020],[1,.199,.250,.0016],[2,.204,.268,.00185]]) {
    grains.setMatrixAt(i, pose.makeScale(r,r,r).setPosition(x,0,z));
    grains.setColorAt(i, color.setRGB(.68,.52,.27));
  }
  grains.name = 'rolling grains';
  grains.frustumCulled = false;
  scene.add(grains);
  return share => { grains.count = Math.round(share*count); };
}

export function createDrift(scene, bed, cloud) {
  const shared = { seconds:{ value:0 } };
  const skim = { value:new T.Vector3() };
  const veils = veil(scene,bed,shared,cloud,opticsSize(15000,30000),windward);
  const eddy = veil(scene,bed,{ ...shared,skim },cloud,opticsSize(900,1120),stirred);
  const grains = rolling(scene,bed,shared,opticsSize(4600,9400));
  return (seconds, fineness, {x,z,age}) => {
    skim.value.set(x,z,age);
    eddy(age>-.55 && age<3.22 ? [.47,.74,1][fineness] : 0);
    shared.seconds.value = seconds;
    veils([.3, .6, 1][fineness]);
    grains([.15, .45, 1][fineness]);
  };
}
