// The full MetaHuman body and the individual garments in their fitted arm pose.
// Every triangle and material comes from the editable cast files in film/blender.
import * as T from '/three/three.module.js';
import { deform } from './film-actor.mjs';

const cast=new Set(['sophia','mara','malik','captain']);

async function read(url,method){
  const reply=await fetch(url);
  if(!reply.ok)throw new Error('Missing costume asset '+url+' ('+reply.status+')');
  return reply[method]();
}

const vertexShader=`
  attribute float contact;
  varying float clothLight;
  varying vec3 point,rest,facing;
  void main() {
    clothLight=contact;
    rest=position;
    facing=mat3(modelMatrix)*normal;
    vec4 p=modelMatrix*vec4(position,1.);
    point=p.xyz;
    gl_Position=projectionMatrix*viewMatrix*p;
  }`;

// The fibre pattern is in the cut and follows the body. Resolve the individual
// threads only when the pixel footprint is smaller than a thread crossing.
const fragmentShader=`
  varying vec3 point,rest,facing;
  varying float clothLight;
  uniform vec3 dye,lamp;
  uniform float power,metal,rough,wear,fibre;
  float speckle(vec3 v){
    v=fract(v*vec3(.183,.169,.211));
    v+=dot(v,v.yzx+31.3);
    return fract((v.x+v.y)*v.z);
  }
  float mottled(vec3 p) {
    vec3 a=floor(p),w=fract(p);
    w=w*w*(3.-2.*w);
    vec3 x=vec3(1,0,0),y=vec3(0,1,0),z=vec3(0,0,1);
    float u=mix(mix(speckle(a),speckle(a+x),w.x),mix(speckle(a+y),speckle(a+x+y),w.x),w.y);
    float v=mix(mix(speckle(a+z),speckle(a+x+z),w.x),mix(speckle(a+y+z),speckle(a+x+y+z),w.x),w.y);
    return mix(u,v,w.z);
  }
  float specular(vec3 n,vec3 l,vec3 v,float spread){
    return pow(max(0.,dot(n,normalize(l+v))),spread);
  }
  void main(){
    vec3 N=normalize(facing)*(gl_FrontFacing?1.:-1.);
    vec3 V=normalize(cameraPosition-point);
    vec3 L=normalize(lamp-point);
    vec3 amber=vec3(1.,.592,.331),cool=vec3(.182,.527,1.);
    vec3 soft=normalize(vec3(.62,.33,.87)),rim=normalize(vec3(-.70,.34,-.81));
    float lampLevel=.95*power/(.35+dot(lamp-point,lamp-point)*7.);
    float facingSoft=max(dot(N,soft),0.);
    float facingRim=max(dot(N,rim),0.);
    float facingLamp=max(dot(N,L),0.);
    float fringe=pow(max(0.,1.-abs(dot(N,V))),3.);
    float dyeField=mottled(rest*49.)-.5;
    float dust=mottled(rest*381.)-.5;
    float weave=0.;
    #ifdef MASTER
      float footprint=max(length(dFdx(rest)),length(dFdy(rest)));
      float scale=1.-smoothstep(.00021,.00069,footprint);
      vec2 thread=vec2(rest.x+rest.y*.31,rest.y-rest.x*.37+rest.z*.64)*4920.;
      weave=scale*(.42*sin(thread.x)+.32*sin(thread.y)+.46*mottled(rest*1769.)-.23);
    #endif
    float irregularity=.32*dyeField+.66*dust+.47*weave;
    float height=.00013*irregularity*fibre;
    vec3 dx=dFdx(point),dy=dFdy(point),X=cross(dy,N),Y=cross(N,dx);
    float area=dot(dx,X);
    vec3 micro=normalize(N-sign(area)*(dFdx(height)*X+dFdy(height)*Y)/max(1.e-11,abs(area)));
    float fray=mottled(rest*vec3(274.,637.,133.));
    float scuff=wear*smoothstep(.1,.84,.8*dust-.54*dyeField+fray-.39);
    vec3 pigment=mix(dye,dye*vec3(.36,.408,.48),scuff);
    pigment*=1.+irregularity*(.47*fibre+.19);
    vec3 incident=vec3(.161,.202,.289)+.88*facingSoft+cool*(1.72*facingRim)
                 +amber*lampLevel*facingLamp;
    float exponent=mix(235.,21.,rough);
    vec3 highlights=vec3(.71,.85,1.)*specular(micro,soft,V,exponent)
        +cool*specular(micro,rim,V,exponent*.71)*1.58
        +amber*lampLevel*specular(micro,L,V,exponent*1.3);
    vec3 diffuse=pigment*incident*(1.-metal*.75);
    vec3 spec=mix(vec3(.075*(1.-rough)),pigment*1.86,metal)*highlights;
    vec3 sheen=fringe*fibre*(cool*(.018+.079*facingRim)+amber*.033*facingLamp*lampLevel);
    vec3 ceiling=reflect(-V,micro);
    float strip=exp(-pow(abs(ceiling.y-.41)*13.,2.));
    spec+=metal*vec3(.66,.74,.84)*(.12+.89*strip)*pigment;
    float contactShadow=mix(.18,1.,pow(clothLight,1.35));
    vec3 colour=diffuse*contactShadow+(spec+sheen)*sqrt(clothLight);
    gl_FragColor=vec4(max(vec3(0.),colour),1.);
  }`;

function finish(part,master,light){
  const dye=new T.Color(...part.colour);
  const {roughness,metallic}=part;
  if(!light)return new T.MeshStandardMaterial({
    color:dye,roughness,metalness:metallic,side:T.DoubleSide
  });
  const cloth=roughness>.7;
  return new T.ShaderMaterial({
    name:part.name,vertexShader,fragmentShader,side:T.DoubleSide,
    defines:master?{MASTER:1}:{},
    uniforms:{lamp:{value:light.lamp},power:{value:light.power},dye:{value:dye},
      metal:{value:metallic},rough:{value:roughness},
      wear:{value:part.name==='Fired canvas' ? .77 : .23},
      fibre:{value:cloth ? 1. : metallic ? .10 : .43}}
  });
}

function geometry(points,indices){
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.BufferAttribute(points,3));
  mesh.setIndex(new T.BufferAttribute(indices,1));
  mesh.computeVertexNormals();
  return mesh;
}

function garment(part,bytes,master,light){
  const raw=new Uint16Array(bytes,...part.position);
  const points=new Float32Array(raw.length);
  for(let i=0;i<points.length;i++)points[i]=part.origin[i%3]+raw[i]*part.scale[i%3];
  const cloth=geometry(points,new Uint16Array(bytes,...part.triangles));
  const contact=part.ambient?new Uint8Array(bytes,...part.ambient):new Uint8Array(raw.length/3).fill(255);
  cloth.setAttribute('contact',new T.BufferAttribute(contact,1,true));
  const mesh=new T.Mesh(cloth,finish(part,master,light));
  mesh.name=part.name;
  return mesh;
}

// The neck itself belongs to the head. All four current FBXs end the body
// at the shoulders. Retain any non-root influences if a future cut reaches higher.
function movingSkin(mesh,rest,meta,bytes){
  const ids=new Uint16Array(bytes,...meta.moving);
  if(!ids.length)return null;
  const target=mesh.attributes.position;
  target.setUsage(T.DynamicDrawUsage);
  const weights=new Float32Array(bytes,...meta.skin);
  const points=new Float32Array(3*ids.length);
  for(let j=0;j<ids.length;j++)points.set(rest.subarray(3*ids[j],3*ids[j]+3),3*j);
  const animated=new T.BufferAttribute(points.slice(),3);
  return frames=>{
    deform(animated,points,weights,frames);
    for(let j=0;j<ids.length;j++){
      target.setXYZ(ids[j],animated.getX(j),animated.getY(j),animated.getZ(j));
    }
    target.needsUpdate=true;
    mesh.computeVertexNormals();
  };
}

function body(meta,bytes,skin){
  const rest=new Float32Array(bytes,...meta.position);
  const raw=new Uint16Array(bytes,...meta.uv);
  const uv=new Float32Array(raw.length);
  const count=rest.length/3;
  const features=new Float32Array(count*4);
  for(let i=0;i<count;i++){
    features[i*4+1]=1;
    uv[i*2]=1+raw[i*2]/65535;
    uv[i*2+1]=raw[i*2+1]/65535;
  }
  const geometry3D=geometry(rest.slice(),new Uint16Array(bytes,...meta.triangles));
  geometry3D.setAttribute('rest',new T.BufferAttribute(rest,3));
  geometry3D.setAttribute('uv',new T.BufferAttribute(uv,2));
  geometry3D.setAttribute('features',new T.BufferAttribute(features,4));
  const mesh=new T.Mesh(geometry3D,skin);
  mesh.name='MetaHuman body';
  return {mesh,move:movingSkin(geometry3D,rest,meta,bytes)};
}

export async function costume(key,{master=false,light,skin,seated=false}={}){
  if(!cast.has(key))throw new Error('Unknown costume for '+key);
  const path='/assets/clip5/costumes/'+(seated?'seated/':'')+key;
  const [meta,bytes]=await Promise.all([read(path+'.json','json'),read(path+'.bin','arrayBuffer')]);
  const group=new T.Group();
  group.name=meta.name+' • Uniform';
  if(seated)group.userData.seating=meta.seating;
  const material=skin||new T.MeshStandardMaterial({color:new T.Color(...meta.tone),roughness:.52});
  const {mesh,move}=body(meta.body,bytes,material);
  const uniforms=meta.wardrobe.map(part=>garment(part,bytes,master,light));
  group.add(mesh,...uniforms);
  group.userData.pose=frames=>{
    if(move)move(frames);
    if(light)for(const part of uniforms)part.material.uniforms.power.value=light.power;
  };
  return group;
}
