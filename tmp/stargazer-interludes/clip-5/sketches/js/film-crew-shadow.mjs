// One light-space atlas per performer. Tiles are fixed by fixture index so a
// passing hand, a fading window or an off-camera actor cannot move the others.
import * as T from '/three/three.module.js';

export const sourceCount=8;
const views=sourceCount+1;

function depthFields(texture=null,detailed=false){
  const slots=Type=>Array.from({length:views},()=>new Type());
  const empty=()=>slots(T.Vector4).map(v=>v.set(0,0,0,0));
  return {lampDepth:texture,shadowFocus:new T.Vector3(),shadowScreen:slots(T.Matrix4),shadowLens:empty(),
    shadowTile:empty(),shadowDetail:Number(detailed)};
}

// Groom materials may be built before the face. Link their sampler to the
// correct wearer when gathering the cast, never to a scene-global texture.
export function shadowUniforms(skin){
  const fields=depthFields();
  return Object.fromEntries(Object.entries(fields).map(([name,value])=>
    [name,skin?.uniforms?.[name]??{value}]));
}

// Collar pressure and the posed throat already carry a continuous contact
// term. Casting the low shoulder shell again cuts a second hard edge there.
// Share the original animated positions but draw just the hand triangles.
function movingHands(shape){
  const {pad,position}=shape.attributes;
  const indices=shape.index.array,visible=[];
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    if(pad.getW(a)+pad.getW(b)+pad.getW(c)>0)visible.push(a,b,c);
  }
  const hands=new T.BufferGeometry();
  hands.setAttribute('position',position);
  hands.setIndex(visible);
  return hands;
}

// Preview depth texels cover several millimetres. Group nearby vertices
// once in the rest pose and use the nearest original point for each cell.
// The preview still reads the actor's live positions, including the lips,
// eyelids and headset. Never merge separate tissue or material groups.
function previewShell(shape,metres){
  if(!shape.index||shape.index.count<2950)return null;
  const {position,rest}=shape.attributes;
  // A moving attachment with no bind attribute keeps its full geometry.
  // This makes identical seeks independent of the first pose displayed.
  if(!rest&&position.usage!==T.StaticDrawUsage)return null;
  const source=rest??position;
  const indices=shape.index.array;
  const groups=shape.groups.length?shape.groups:[{start:0,count:indices.length}];
  const cells=new Map(),cost=new Float32Array(source.count);
  const slots=new Uint32Array(source.count),closest=new Uint32Array(source.count);
  const reduced=[];
  for(const {start,count} of groups){
    const end=start+count;
    cells.clear();
    slots.fill(0); // Reserve zero for unassigned vertices.
    for(let j=start;j<end;j++){
      const i=indices[j];
      if(slots[i])continue;
      const x=source.getX(i)/metres,y=source.getY(i)/metres,z=source.getZ(i)/metres;
      const a=Math.round(x),b=Math.round(y),c=Math.round(z);
      const key=(a*2048+b)*2048+c;
      const d=(x-a)**2+(y-b)**2+(z-c)**2;
      let cell=cells.get(key);
      if(cell===undefined){
        cell=cells.size;
        cells.set(key,cell);
        cost[cell]=Infinity;
      }
      slots[i]=cell+1;
      if(d<cost[cell]){
        cost[cell]=d;
        closest[cell]=i;
      }
    }
    for(let j=start;j<end;j+=3){
      const a=closest[slots[indices[j]]-1];
      const b=closest[slots[indices[j+1]]-1];
      const c=closest[slots[indices[j+2]]-1];
      if(a!==b&&a!==c&&b!==c)reduced.push(a,b,c);
    }
  }
  if(!reduced.length||reduced.length>indices.length*.85)return null;
  const proxy=new T.BufferGeometry();
  proxy.setAttribute('position',position);
  proxy.setIndex(reduced);
  return proxy;
}

function casters(root,scene,depth,fields,full,single,size){
  const links=[];
  root.traverse(object=>{
    if(!object.isMesh||object.isInstancedMesh)return;
    const uniforms=object.material?.uniforms;
    if(uniforms?.shadowLens&&uniforms.shadowLens.value!==fields.shadowLens){
      for(const [name,value] of Object.entries(fields))uniforms[name].value=value;
    }
    const shape=object.geometry;
    const {fibre,contact,rest,bindNormal,pad}=shape.attributes;
    const body=rest&&!bindNormal;
    if(!full&&(fibre||contact||body||object.name==='Cilia'))return;
    if(!single&&(contact||body&&!pad))return;
    // The closed undercoat casts the main hair silhouette. Only the strands
    // draped directly across the face need their own moving shadow.
    if(fibre&&!['Fringe','Tendrils','Face tendrils'].includes(object.name))return;
    let proxy=null;
    // A preview cell spans 1.2 texels of a 39 cm half-resolution view.
    if(full&&shape.userData.shadowIndex){
      // The light-map texels cover more than a strand or follicle.
      // The articulated cage shares the dense surface's original points.
      proxy=new T.BufferGeometry();
      proxy.setAttribute('position',shape.attributes.position);
      proxy.setIndex(shape.userData.shadowIndex);
    }else if(!single&&pad)proxy=movingHands(shape);
    else if(!full&&!single)proxy=previewShell(shape,.94/size);
    const mesh=new T.InstancedMesh(proxy??shape,depth,views);
    mesh.matrixAutoUpdate=false;
    mesh.matrixWorldAutoUpdate=false;
    mesh.frustumCulled=false;
    scene.add(mesh);
    links.push({object,mesh,proxy});
  });
  return links;
}

function depthTarget(size,single){
  const width=single?size:2*size,height=single?size:1.5*size;
  const target=new T.WebGLRenderTarget(width,height,{type:T.HalfFloatType,generateMipmaps:true,
    minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,stencilBuffer:false});
  target.texture.name='Crew • Exponential depth moments';
  return target;
}

function tileFor(slot,single,rectangle){
  if(single)return rectangle.set(0,0,1,1);
  // The portable lamp gets four half-size squares, exactly its own old
  // resolution. Two columns and the upper row hold the eight other views.
  if(slot===sourceCount)return rectangle.set(0,0,.5,2/3);
  const x=slot<4?2+slot%2:slot-4;
  const y=slot<4?Math.floor(slot/2):2;
  return rectangle.set(x/4,y/3,.25,1/3);
}

function depthMaterial(fields,active){
  return new T.ShaderMaterial({
    uniforms:{activeSlots:{value:active},shadowScreen:{value:fields.shadowScreen},
      shadowLens:{value:fields.shadowLens},shadowTile:{value:fields.shadowTile}},
    side:T.DoubleSide,toneMapped:false,
    vertexShader:`
      uniform mat4 shadowScreen[${views}];
      uniform vec4 shadowLens[${views}],shadowTile[${views}];
      uniform int activeSlots[${views}];
      varying vec3 inView;
      varying vec2 limits;
      void main(){
        int slot=activeSlots[gl_InstanceID];
        vec4 tile=shadowTile[slot];
        vec4 clip=shadowScreen[slot]*modelMatrix*vec4(position,1.);
        inView=clip.xyw;
        limits=shadowLens[slot].xy;
        clip.xy=clip.xy*tile.zw+(2.*tile.xy+tile.zw-1.)*clip.w;
        gl_Position=clip;
      }`,
    fragmentShader:`
      varying vec3 inView;
      varying vec2 limits;
      void main(){
        // A displaced sleeve or shoulder must not write into the next view.
        if(max(abs(inView.x),abs(inView.y))>inView.z)discard;
        float d=clamp((inView.z-limits.x)/(limits.y-limits.x),0.,1.);
        vec2 moments=exp(7.6*vec2(-d,d-1.));
        gl_FragColor=vec4(moments.x,moments.x*moments.x,moments.y,moments.y*moments.y);
      }`
  });
}

// How wide the picture will be. The first scene of a page builds its people before the canvas has its size (300 points): counted by the
// canvas alone they got shadow maps of a quarter of the size, with borders six millimetres wide, and the same people later in the film did not.
export function pictureWidth(renderer){
  const canvas=renderer.domElement,room=(canvas.parentElement?.clientWidth??0)*(globalThis.devicePixelRatio??1);
  return Math.max(canvas.width,room);
}

export function castShadows(light,meta,directors){
  const renderer=light.renderer;
  if(!renderer)return {fields:depthFields(),shade:directors?.refresh};
  const pixels=pictureWidth(renderer);
  // A rig can start in total darkness. Its first frame cannot determine
  // whether the next lamp also needs a shadow tile.
  const single=!directors;
  const detailed=light.master??pixels>2100;
  const nativeSize=pixels>2100?1024:pixels>=1320?512:256;
  const size=single||detailed?nativeSize:Math.min(512,nativeSize);
  const target=depthTarget(size,single);
  const fields=depthFields(target.texture,detailed);
  const active=new Int32Array(views);
  const camera=new T.PerspectiveCamera(48,1,.015,4);
  const scene=new T.Scene();
  const depth=depthMaterial(fields,active);
  const clearColour=new T.Color();
  const centre=new T.Vector3(...meta.eyes[0]).lerp(new T.Vector3(...meta.eyes[1]),.5);
  centre.y-=.042;
  centre.z-=.051;
  const posed=centre.clone(),aim=fields.shadowFocus;
  let links=null,head=null;
  for(let i=0;i<views;i++)tileFor(i,single,fields.shadowTile[i]);

  function project(slot,position){
    const portable=slot===sourceCount;
    camera.position.set(position.x,position.y,position.z);
    const distance=aim.distanceTo(camera.position);
    if(!Number.isFinite(distance)||distance<.075)return false;
    const extent=portable?.189:.195;
    camera.fov=T.MathUtils.radToDeg(2*Math.atan(extent/Math.max(.099,distance-.071)));
    camera.near=Math.max(.015,distance-.42);
    camera.far=distance+.28;
    camera.lookAt(aim);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    fields.shadowScreen[slot].multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    fields.shadowLens[slot].set(camera.near,camera.far,
      .5*camera.projectionMatrix.elements[5],(portable?1:2)/size);
    return true;
  }

  function viewsAtHead(){
    let count=0;
    if(light.power>0&&light.practical!==0&&project(sourceCount,light.lamp)){
      active[count++]=sourceCount;
    }
    if(!single)for(let i=0;i<sourceCount;i++){
      const power=directors.flux[i];
      if(power.x+power.y+power.z<=0||power.w===1&&light.star===0)continue;
      if(project(i,directors.fixture[i]))active[count++]=i;
    }
    return count;
  }

  function shade(root){
    for(const lens of fields.shadowLens)lens.w=0;
    directors?.refresh();
    if(!root)return;
    root.updateWorldMatrix(true,true);
    if(!links){
      links=casters(root,scene,depth,fields,size>=1024||detailed&&!single,single,size);
      head=links.find(({object})=>object.geometry.attributes.bindNormal)?.object;
    }
    if(!head)return;
    aim.copy(posed).applyMatrix4(head.matrixWorld);
    const count=viewsAtHead();
    if(!count)return;
    for(const {object,mesh} of links){
      mesh.visible=object.visible;
      mesh.count=count;
      mesh.matrixWorld.copy(object.matrixWorld);
    }
    const destination=renderer.getRenderTarget();
    const face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
    const clear=renderer.autoClear,alpha=renderer.getClearAlpha();
    renderer.getClearColor(clearColour);
    try{
      renderer.autoClear=false;
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x0000ff,1);
      renderer.clear(true,true,false);
      // One draw per casting mesh, one mip chain for every light together.
      renderer.render(scene,camera);
    }finally{
      renderer.setClearColor(clearColour,alpha);
      renderer.setRenderTarget(destination,face,level);
      renderer.autoClear=clear;
    }
  }
  return {fields,shade,
    pose(headFrame){posed.copy(centre).applyMatrix4(headFrame);},
    dispose(){
      for(const {mesh,proxy} of links??[]){
        mesh.dispose();
        proxy?.dispose();
      }
      scene.clear();
      depth.dispose();
      target.dispose();
    }
  };
}

// The two exponential pairs separate near and far receivers. Every sample
// is clamped inside its own tile at both levels of the trilinear footprint.
export const lampOcclusion=`
  uniform mat4 shadowScreen[${views}];
  uniform vec4 shadowLens[${views}],shadowTile[${views}];
  uniform sampler2D lampDepth;
  uniform vec3 shadowFocus;
  uniform float shadowDetail;
  vec4 momentSample(vec4 tile,vec2 uv,float lod,float pad){
    vec2 point=clamp(uv,vec2(pad),vec2(1.-pad));
    return textureLod(lampDepth,tile.xy+tile.zw*point,lod);
  }
  vec4 momentsAt(int i,vec2 uv,float radius,bool fine){
    float texel=shadowLens[i].w;
    float level=clamp(log2(radius/texel),0.,-log2(texel)-2.);
    float pad=.501*texel*exp2(ceil(level));
    vec4 tile=shadowTile[i];
    vec4 centre=momentSample(tile,uv,level,pad);
    if(!fine)return centre;
    vec2 a=vec2(.45,.73)*radius;
    vec2 b=vec2(.45,-.73)*radius;
    return .39*centre+.1525*(
      momentSample(tile,uv+a,level,pad)+momentSample(tile,uv-a,level,pad)+
      momentSample(tile,uv+b,level,pad)+momentSample(tile,uv-b,level,pad));
  }
  float upperBound(vec2 moments,float receiver){
    float variance=max(.00118*moments.x*moments.x,moments.y-moments.x*moments.x)+1.e-10;
    float delta=max(0.,receiver-moments.x);
    return variance/(variance+delta*delta);
  }
  float visibility(vec4 moments,float depth){
    float a=upperBound(vec2(-moments.x,moments.y),-exp(-7.6*depth));
    float b=upperBound(moments.zw,exp(7.6*(depth-1.)));
    return smoothstep(.038,.962,min(a,b));
  }
  // Return the unobstructed fraction and a separate test for deep cover.
  // A lid can scatter light over a millimetre. A skull cannot do so over
  // the entire distance from the rear rim to the bridge of the nose.
  vec2 emitterPath(int i,vec3 point,vec3 n,vec3 ray,float angle,bool quick){
    vec4 lens=shadowLens[i];
    if(lens.w<=0.)return vec2(1.,0.);
    vec4 clip=shadowScreen[i]*vec4(point,1.);
    if(clip.w<lens.x||clip.w>lens.y)return vec2(1.,0.);
    vec2 uv=.5+.5*clip.xy/clip.w;
    float border=max(abs(uv.x-.5),abs(uv.y-.5));
    if(border>.49)return vec2(1.,0.);
    float scale=lens.z/clip.w;
    float span=lens.y-lens.x;
    float depth=(clip.w-lens.x)/span;
    float facing=clamp(dot(n,ray),0.,1.);
    float bias=(.00094+.0018*(1.-facing))/span;
    bool portable=i==${sourceCount};
    bool fine=portable&&!quick;
    float edge=smoothstep(.405,.489,border);
    if(!portable)bias=max(bias,(.64+1.11*(1.-facing))*lens.w/(scale*span));
    float spread=portable?.0085:clamp(.0037+.021*angle,.004,.013);
    vec4 broad=momentsAt(i,uv,spread*scale,fine);
    float blocker=-log(max(.0005,broad.x))/7.6;
    float travel=max(0.,(depth-blocker)*span);
    float contact=visibility(broad,depth-1.5*bias);
    if(!quick&&(portable||shadowDetail>.5)){
      float radius=portable?clamp(.127*travel/clip.w,.00152,.011):
        clamp(.71*angle*travel,.0012,.022);
      vec4 nearMoments=momentsAt(i,uv,radius*scale,portable||shadowDetail>.5);
      contact=mix(visibility(nearMoments,depth-bias),contact,portable?.44:.27);
    }
    if(!portable&&!quick){
      // Wide filters can include the background beside a temple. A narrow
      // central ray limits that bleed if it meets a substantial occluder.
      // Lower on the neck, a broad penumbra extends from the collar
      // towards the jaw. Retain the area filter over this transition.
      float centreWeight=1.-smoothstep(.086,.133,length(point-shadowFocus));
      vec4 centre=momentsAt(i,uv,lens.w,false);
      float core=(depth+log(max(.0005,centre.x))/7.6)*span;
      // The helix and microphone cast a penumbra across the cheek, never
      // the silhouette of a point emitter. Reserve the axis test for the
      // longer path through the skull. Use the full source area otherwise.
      centreWeight*=smoothstep(.076,.116,core);
      float blocked=smoothstep(.012+.016*angle,.037+.06*angle,core);
      contact*=1.-.84*centreWeight*blocked*(1.-visibility(centre,depth-1.5*bias));
      travel=max(travel,core*centreWeight);
      contact=mix(sqrt(contact),contact,.52+.48*centreWeight);
    }
    return vec2(mix(contact,1.,edge),smoothstep(.007,.039,travel)*(1.-edge));
  }
  float occlusionAt(vec3 point,vec3 n,vec3 ray){
    return emitterPath(${sourceCount},point,n,ray,.0,false).x;
  }
  float strandVisibility(int i,vec3 point,vec3 radial,vec3 ray,float angle){
    if(shadowDetail<.5)return 1.;
    return emitterPath(i,point,radial,ray,angle,true).x;
  }
`;
