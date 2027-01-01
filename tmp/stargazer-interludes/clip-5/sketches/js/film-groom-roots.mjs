// Hair that grows out of the moving skin (brows, beard, stubble, down, the fine hairs of the neck, the shade at their roots), carried by
// the graphics card. Two small pictures hold what a hair has to know: `skinNow` the points of the skin that hold hair, as they are in this
// picture, and `rootRest` for every root its triangle and how the skin lay there when the hair was grown. The vertex stage of the hair
// puts the two together, so nothing is computed per hair on the processor. attachedToSkin() in film-groom-binding.mjs is the same in
// JavaScript; `&roots=cpu` in the address draws with that one.
import * as T from '/three/three.module.js';
import {grownOn,blend} from './film-groom-binding.mjs';

const across=256,words=3;     // skin points and roots per row, texels per root

export const onProcessor=()=>new URLSearchParams(globalThis.location?.search??'').get('roots')==='cpu';

/** Vertex stage: carried(place, normal, fibre) takes a point of a hair at rest to where the skin has carried it. */
export const carriedRoots=`
  attribute float root;
  uniform highp sampler2D skinNow,rootRest;
  uniform mat4 skinToHead;
  vec4 rootWord(int i,int k){
    return texelFetch(rootRest,ivec2(${words}*(i%${across})+k,i/${across}),0);
  }
  void skinPoint(float id,float share,inout vec3 place,inout vec3 facing){
    int i=int(id);
    ivec2 cell=ivec2(2*(i%${across}),i/${across});
    place+=share*texelFetch(skinNow,cell,0).xyz;
    facing+=share*texelFetch(skinNow,cell+ivec2(1,0),0).xyz;
  }
  void carried(inout vec3 p,out vec3 n,inout vec3 f){
    int i=int(root);
    vec4 corners=rootWord(i,0),origin=rootWord(i,1),axis=rootWord(i,2);
    vec3 place=vec3(0.),facing=vec3(0.);
    skinPoint(corners.x,origin.w,place,facing);
    skinPoint(corners.y,axis.w,place,facing);
    skinPoint(corners.z,corners.w,place,facing);
    place=(skinToHead*vec4(place,1.)).xyz;
    n=normalize(mat3(skinToHead)*facing);
    // A compressed lip can temporarily fold over a single triangle. The embedded follicle follows the broader
    // cheek, so the turn fades smoothly if the two normals cease to share a hemisphere.
    float cosine=dot(axis.xyz,n);
    if(cosine<.71)n=normalize(mix(n,axis.xyz,1.-smoothstep(0.,.71,cosine)));
    // The smallest turn between the two normals adds no twist round narrow or stretching triangles.
    vec4 q=normalize(vec4(cross(axis.xyz,n),1.+dot(axis.xyz,n)));
    vec3 arm=p-origin.xyz;
    p=place+arm+2.*cross(q.xyz,cross(q.xyz,arm)+q.w*arm);
    f+=2.*cross(q.xyz,cross(q.xyz,f)+q.w*f);
  }`;

function picture(width,rows){
  const texture=new T.DataTexture(new Float32Array(4*width*rows),width,rows,T.RGBAFormat,T.FloatType);
  texture.minFilter=texture.magFilter=T.NearestFilter;
  return texture;
}

/** `uniforms` gets the three that carriedRoots reads. */
export function carriedBySkin(uniforms){
  const strips=[];
  let total=0,points=null;
  const skinToHead=new T.Matrix4();
  uniforms.skinNow={value:null};
  uniforms.rootRest={value:null};
  uniforms.skinToHead={value:skinToHead};
  function bind(mesh,part,buffer){
    const {geometry}=mesh,position=geometry.getAttribute('position');
    const roots=Math.max(1,Math.round(part.n*part.share)),each=position.count/roots;
    const ids=new Uint16Array(buffer,part.surface,roots*3),weights=new Uint16Array(buffer,part.weights,roots*2);
    geometry.setAttribute('root',new T.BufferAttribute(Float32Array.from({length:position.count},(_,v)=>total+Math.floor(v/each)),1));
    // Every hair of a root faces as its skin does.
    geometry.deleteAttribute('normal');
    // The skin goes this far from its place in the head, at most, when the neck turns and the jaw opens.
    geometry.computeBoundingSphere();
    geometry.boundingSphere.radius+=.09;
    strips.push({initial:position.array,stride:position.array.length/roots,roots,ids:ids.slice(),weights:weights.slice(),first:total});
    total+=roots;
  }
  // Once, when the head is there: the skin points that hold hair get numbers of their own, and every root its rest.
  function settle(head){
    const bindNormal=head.geometry.getAttribute('bindNormal').array,number=new Map(),origin=new T.Vector3(),axis=new T.Vector3();
    const texture=picture(words*across,Math.ceil(total/across)),out=texture.image.data;
    const numbered=id=>{if(!number.has(id))number.set(id,number.size);return number.get(id);};
    for(const strip of strips){
      const {roots,ids,weights,first}=strip,rest=grownOn(head,strip);
      for(let i=0;i<roots;i++){
        const [a,b,c]=ids.subarray(3*i,3*i+3),u=weights[2*i]/65535,v=weights[2*i+1]/65535,w=1-u-v;
        blend(rest,3*a,3*b,3*c,u,v,w,origin);
        blend(bindNormal,3*a,3*b,3*c,u,v,w,axis).normalize();
        out.set([numbered(a),numbered(b),numbered(c),w, ...origin,u, ...axis,v],4*words*(first+i));
      }
    }
    texture.needsUpdate=true;
    uniforms.rootRest.value=texture;
    points=Uint32Array.from(number.keys(),id=>3*id);
    uniforms.skinNow.value=picture(2*across,Math.ceil(points.length/across));
  }
  /** The skin of this picture. DELTA: the pose of the skull from its rest. */
  function express(head,delta){
    if(!total)return;
    if(!points)settle(head);
    const {position:{array:p},normal:{array:n}}=head.geometry.attributes,texture=uniforms.skinNow.value,out=texture.image.data;
    for(let i=0,k=0;i<points.length;i++,k+=8){
      const j=points[i];
      out[k]=p[j];out[k+1]=p[j+1];out[k+2]=p[j+2];
      out[k+4]=n[j];out[k+5]=n[j+1];out[k+6]=n[j+2];
    }
    texture.needsUpdate=true;
    skinToHead.copy(delta).invert();
  }
  return {bind,express,count:()=>({roots:total,skinPoints:points?.length??0}),
    dispose(){uniforms.skinNow.value?.dispose();uniforms.rootRest.value?.dispose();}};
}
