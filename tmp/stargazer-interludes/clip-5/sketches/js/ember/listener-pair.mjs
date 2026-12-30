// Only the two in the eye of the whirl get this close to the lens.
import * as T from '/three/three.module.js';
import {patched} from '/js/reef-surface.mjs';
import {shape} from '../pair-builder.mjs';
import {pulse} from '../film-architect-camera.mjs';

// Three spans across the palm, then the eighteen finger bones. Radii are
// median distances from the centre lines of the high-resolution bind mesh.
// The hand solver mirrors the left hand about X after posing the joints.
function spans(left) {
  const parts=[];
  function add(index,from,to,radius,offset=0){
    const {at,axes,long}=shape.about.bones[index];
    const [across,up,along]=axes.map(v=>new T.Vector3(...v));
    function end(t){
      const p=new T.Vector3(...at).addScaledVector(along,t*long).addScaledVector(across,offset);
      if(left)p.x*=-1;
      return p;
    }
    if(left)up.x*=-1;
    parts.push({slot:index+4+(left?25:0),start:end(from),stop:end(to),radius,up});
  }
  for(const offset of [0,-.033,.033])add(2,.46,1.26,.028,offset);
  for(let i=0;i<18;i++){
    const segment=i%3, thumb=i<3||i>=15;
    const radius=[thumb ? .0179 : .0156, .0128, .0095][segment];
    add(i+3,.085,segment===2?.855:.99,radius);
  }
  return parts;
}

// Evaluate the other hand in the current pose. Bone matrices already
// include the child's shorter fingers and both heavier thumbs.
function fingers(actor,left){
  const bones=spans(left),count=bones.length;
  const start=Array.from(bones,()=>new T.Vector4());
  const delta=Array.from(bones,()=>new T.Vector4());
  const at=new T.Vector3(),dir=new T.Vector3(),scale=new T.Vector3();
  const frame=new T.Matrix4(),basis=new T.Matrix3();
  function update(){
    for(let i=0;i<count;i++){
      const b=bones[i];
      frame.multiplyMatrices(actor.mesh.matrixWorld,actor.limbs.matrices[b.slot]);
      at.copy(b.start).applyMatrix4(frame);
      dir.copy(b.stop).applyMatrix4(frame).sub(at);
      const width=scale.copy(b.up).applyMatrix3(basis.setFromMatrix4(frame)).length();
      start[i].set(at.x,at.y,at.z,width*b.radius);
      delta[i].set(dir.x,dir.y,dir.z,1/Math.max(1e-8,dir.lengthSq()));
    }
  }
  return {update,count,uniforms:{knuckle:{value:start},segment:{value:delta}}};
}

// The radius of the pad and the opening between two fingers determine
// how much blue sky reaches the crease. Only the held hand pays for this
// calculation. The armature and the position of every digit stay intact.
const shade = /* glsl */ `
  uniform vec4 knuckle[SPANS],segment[SPANS];
  float meeting(vec3 point){
    vec3 relative=point-knuckle[0].xyz;
    if(dot(relative,relative)>.32)return 0.;
    float nearest=1.;
    for(int i=0;i<SPANS;i++){
      vec3 p=point-knuckle[i].xyz;
      vec3 d=segment[i].xyz;
      float along=clamp(dot(p,d)*segment[i].w,0.,1.);
      nearest=min(nearest,length(p-along*d)-knuckle[i].w);
    }
    return 1.-smoothstep(.0004,.026,nearest);
  }
`;

// Read the existing rest coordinates so that the grip ridges flex with
// the pad. Filter out unresolved relief before it turns to white noise.
const ridges = /* glsl */ `
  {
    vec3 tissue=texture2D(fine,vSkin*6.12).xyz;
    vec3 offset=vec3(abs(vRest.x),vRest.yz)-palmAt;
    float pad=step(.634,vSkin.x)*(1.-smoothstep(.18,.38,length(offset)));
    float lines=dot(offset,vec3(187.,-103.,1570.))+8.4*sin(72.*offset.x)+.86*tissue.z;
    float visible=1.-smoothstep(.75,3.1,fwidth(lines));
    float ridge=.45*visible*sin(lines);
    roughnessFactor=clamp(roughnessFactor+pad*(.12*(tissue.z-.5)+.086*ridge-.044),.23,.8);
    vec2 slope=(tissue.xy-.5)*.24+vec2(.014,.058)*ridge;
    vec3 x=cross(dFdy(-vViewPosition),normal),y=cross(normal,dFdx(-vViewPosition));
    vec2 du=dFdx(vSkin),dv=dFdy(vSkin);
    vec3 a=x*du.x+y*dv.x,b=x*du.y+y*dv.y;
    float inv=inversesqrt(max(max(dot(a,a),dot(b,b)),1e-20));
    normal=normalize(normal+pad*inv*(a*slope.x+b*slope.y));
    diffuseColor.rgb*=1.+pad*(.17*(tissue.z-.5)+.08*ridge);
    skin.through*=1.-pad*(.075+.13*ridge);
  }
`;

function pads(actor,partner,left){
  const hand=fingers(partner,!left), mesh=actor.mesh;
  const draw=mesh.onBeforeRender;
  mesh.onBeforeRender=function(){
    draw.apply(this,arguments);
    hand.update();
  };
  const side=left?-1:1;
  patched(mesh.material,'joined '+side,{
    uniforms:hand.uniforms,
    declare:'varying vec3 heldAt;\n',
    vertex:{project_vertex:'heldAt=(modelMatrix*vec4(transformed,1.)).xyz;'},
    fragmentDeclare:'#define SPANS '+hand.count+'\n'+shade,
    fragment:{
      clearcoat_normal_fragment_maps:ridges,
      opaque_fragment:`
        if(vSkin.x>.634 && vRest.x*(${side}.)>0.){
          float cover=meeting(heldAt);
          gl_FragColor.rgb*=1.-cover*vec3(.33,.455,.48);
        }`
    }
  });
}

// A lamp on the crown turns with the neck just like the skin underneath.
// The head lamps brighten more than the shoulder lamps. A broad, dim
// reflection from that signal lights a little of the surrounding skin.
function expression(actor,colour) {
  const points=actor.mesh.children.find(child=>child.isPoints);
  const level={value:0};
  points.material.uniforms.response=level;
  const posed=points.material.vertexShader
    .replace('vec3 rest = grown(position, 0.),','vec3 rest = position,')
    .replaceAll('flex(rest','put(rest');
  points.material.vertexShader='uniform float response;\n'+posed.replace(
    'gl_PointSize =', `
      float nearHead=1.-smoothstep(-.76,.14,position.z);
      float highlight=response*nearHead*(.32+.68*own.z);
      glow*=1.+2.52*highlight;
      gl_PointSize =`);
  const light=new T.PointLight(colour,0,1.76);
  light.position.set(0,.37,-.61);
  light.userData.noHaze=true;
  actor.root.add(light);
  return value=>{
    level.value=value;
    light.intensity=.078*value;
  };
}

export function reassurance(pair){
  const child=expression(pair.little,0x6ad9ff);
  const parent=expression(pair.big,0xffba65);
  pads(pair.big,pair.little,true);
  pads(pair.little,pair.big,false);
  return ({time,cues},gesture)=>{
    // The child searches first. The adult meets that look, then cups
    // the near wing a little tighter. The joined hands keep their grip.
    const own=time-cues.pair, young=time-cues.little, dark=time-cues.drop;
    const seek=pulse(1.74,3.63,5.14,7.1,own)+pulse(.09,2.13,3.25,6.89,young);
    const meet=pulse(3.05,4.6,6.83,8.89,own)+pulse(2.21,3.59,7.19,11.09,young);
    child(seek+.7*pulse(-.50,.05,.83,1.98,dark));
    parent(meet+.53*pulse(.18,.99,1.98,3.78,dark));
    const {big,little}=gesture;
    little.gaze[0]=Math.min(.29,little.gaze[0]+.227*seek);
    little.gaze[1]+=.087*seek;
    big.gaze[0]=Math.max(-.29,big.gaze[0]-.225*meet);
    big.gaze[1]+=.046*meet;
    big.cradle.left-=.122*meet;
    big.look+=.108*meet;
  };
}
