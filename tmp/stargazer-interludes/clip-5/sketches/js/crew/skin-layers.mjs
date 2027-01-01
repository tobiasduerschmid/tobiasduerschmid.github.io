// Living skin as three layers: a colourless reflection off its surface (two lobes) over light that travelled a short and a long way inside it.
//
// The way inside is Christensen and Burley's normalized diffusion ("Approximate reflectance profiles", 2015), the model behind Unreal's skin:
//   R(r) = (exp(-r/d) + exp(-r/3d)) / (8 pi d r): a quarter of the light comes out near its entry (shallow), three quarters farther off (deep).
// It is worked out on the skin itself: before a picture is drawn, every lamp is laid into a map of the head's own chart ("skin light"); in
// the picture each point gathers that map around itself, in millimetres, each colour as far as it travels. So shading and cast shadows
// soften and redden by one law, and pores shade what they shade. What enters on the far side of an ear or a nostril's wing comes through by
// the same law, from the thickness that the lamp's own shadow map measures (Jimenez et al. 2010).
//
// `&layers=film`, `shallow`, `deep` (or several, joined by +) in the address shows single parts; `&shade=old` the earlier shading.
import * as T from '/three/three.module.js';
import {emitters,sourceCount} from '../film-crew-light.mjs';
import {lampOcclusion} from '../film-crew-shadow.mjs';
import {ownWrinkles} from '../rig/wrinkles.mjs';
import {skinDetail,portraitPigment,skinCompression,cheekAndNoseFilm,poreScatter} from './sophia-surface.mjs';
import {vermilion,lipHorizon} from './vermilion.mjs';

const asked=name=>new URLSearchParams(globalThis.location?.search??'').get(name);

// d for red, green and blue in millimetres. Epic's proportions (3.5 : 1.36 : .875, materials.json) with the size of Jensen et al. 2001 ("skin1"):
// a straight shadow edge then spreads over 3.03, 1.58 and .95 mm from 20 to 80 %, as in the path-traced reference (sss_scale.py).
export const REACH=[1.279,.667,.401];
// Default dual lobes. The detailed face blends toward the exported skin profile at the nose and cheeks.
// `&rough=.72,1.05,1.` in the address tries another material: factor on the roughness, on the broad lobe, and on the strength.
const [ADJUST,BROAD,STRENGTH]=asked('rough')?.split(',').map(Number)??[.95,1.30,1.];
const TIGHT=.75,BROAD_SHARE=.85;
// Reflection straight on: index 1.4. Epic's specular level counts relative to the .9 of the forehead.
const FACING=.028,LEVEL=.9;
// Variance of the slopes: the scanned relief (faces/<key>-skin-relief.png, one direction, as scanned) and Epic's tiling pores at strength .7.
const TILE_VARIANCE=.0164;

const G=x=>Number(x.toFixed(6)).toString().replace(/^(-?\d+)$/,'$1.');
const vec=a=>`vec${a.length}(${a.map(G).join(',')})`;

// Rings round a point: every ring stands for all light that entered between two distances, so nothing is lost or counted twice.
const EDGES=[0,.3,.8,1.5,2.6,4.3,7.,12.],TAPS=[1,6,8,8,10,10,12];
function rings(show){
  const inside=(r,d)=>[.25*(1-Math.exp(-r/d)),.75*(1-Math.exp(-r/(3*d)))];
  return TAPS.map((taps,k)=>{
    const last=k===TAPS.length-1;
    const weight=REACH.map(d=>{
      const [near0,far0]=inside(EDGES[k],d),[near1,far1]=last?[.25,.75]:inside(EDGES[k+1],d);
      return (show.shallow?near1-near0:0)+(show.deep?far1-far0:0);
    });
    const whole=REACH.map(d=>{const a=inside(EDGES[k],d),b=last?[.25,.75]:inside(EDGES[k+1],d);return b[0]-a[0]+b[1]-a[1];});
    const radius=k?Math.sqrt((EDGES[k]**2+EDGES[k+1]**2)/2):0;
    const wide=k?Math.max(EDGES[k+1]-EDGES[k],2*Math.PI*radius/taps):.3;
    return {taps,radius,wide,weight,whole};
  });
}
const wanted=()=>{
  const list=asked('layers')?.split(/[ +,]/)??['film','shallow','deep'];
  return Object.fromEntries(['film','shallow','deep'].map(name=>[name,list.includes(name)]));
};

/** A person's skin set says so itself (`"shade":"layers"` in faces/<key>-skin.json); `&shade=layers` or `&shade=old` in the address overrules it. */
export const wantsLayers=files=>asked('shade')?asked('shade')==='layers':files?.shade==='layers';

const disc=(count,turn=0)=>Array.from({length:count},(_,k)=>{
  const r=Math.sqrt((k+.5)/count),a=2.399963*k+turn;
  return [r*Math.cos(a),r*Math.sin(a)];
});

// How much of a lamp arrives at a point. A lamp of some size is seen in a cone: what stands a centimetre away can cover it only within a
// narrow spot of the shadow map, what stands ten away within a wide one. So the way to the lamp is cut into lengths (NEAR, metres), each is
// asked in a spot as wide as the cone there, and only things that really stand in that length count. One spot for all of them drew discs and
// hooks with a border beside nose and eyes.
const NEAR=[.0014,.0045,.011,.026,.06],SPOTS={fine:[1,4,6,7,8],quick:[1,2,3,3,4]};
const path=`
  float nearest(int i,vec2 uv,float lod){
    float texel=shadowLens[i].w,pad=.501*texel*exp2(ceil(lod));
    return -log(max(.0004,momentSample(shadowTile[i],uv,lod,pad).x))/7.6;
  }
  // Share of one sample that something covers, and how far before this place that stands. From mean and variance of the depths in the sample
  // (Chebyshev's bound is exact for one thing before one ground): a hair a tenth as wide as the sample takes a tenth of its light, not all.
  vec2 covers(int i,vec2 uv,float lod,float depth,float span){
    float texel=shadowLens[i].w,pad=.501*texel*exp2(ceil(lod));
    vec2 m=momentSample(shadowTile[i],uv,lod,pad).xy;
    float here=exp(-7.6*depth),before=m.x-here;
    if(before<=0.)return vec2(0.);
    float spread=max(m.y-m.x*m.x,.00002*m.x*m.x);
    float share=before*before/(spread+before*before);
    float away=span*(depth+log(clamp(here+before/max(.02,share),here,1.))/7.6);
    // Where the mean itself lies more than a centimetre nearer, the bound would let light leak round the head.
    share=max(smoothstep(.03,.94,share),smoothstep(.008,.02,span*(depth+log(max(.0004,m.x))/7.6)));
    return vec2(share,away);
  }
`;
const arriving=(name,spots)=>`
  float ${name}(int i,vec3 p,vec3 n,vec3 ray,float angle){
    vec4 lens=shadowLens[i];
    if(lens.w<=0.)return 1.;
    float slant=1.-clamp(dot(n,ray),0.,1.);
    vec4 clip=shadowScreen[i]*vec4(p+n*(.0005+.0012*slant),1.);
    if(clip.w<lens.x||clip.w>lens.y)return 1.;
    vec2 uv=.5+.5*clip.xy/clip.w;
    float border=max(abs(uv.x-.5),abs(uv.y-.5));
    if(border>.49)return 1.;
    float scale=lens.z/clip.w,span=lens.y-lens.x,texel=lens.w/scale;
    float depth=(clip.w-lens.x)/span,lit=1.,wide,lod,shade;
    vec2 c;
    ${NEAR.map((near,k)=>{
      const far=NEAR[k+1],middle=far?Math.sqrt(near*far):near*1.9,taps=spots[k];
      const from=k?`smoothstep(${G(.75*near)},${G(1.3*near)},c.y)`:`smoothstep(${G(.6*near)}+.4*texel*slant,${G(1.3*near)}+1.1*texel*slant,c.y)`;
      const to=far?`*(1.-smoothstep(${G(.75*far)},${G(1.3*far)},c.y))`:'';
      return `wide=max(${G(middle)}*angle,.35*texel);lod=clamp(log2(${G(1.5/Math.sqrt(taps))}*wide/texel),0.,5.);shade=0.;
    ${disc(taps,1.3*k).map(([x,y])=>`c=covers(i,uv+wide*scale*vec2(${G(taps>1?x:0)},${G(taps>1?y:0)}),lod,depth,span);shade+=c.x*${from}${to};`).join('\n    ')}
    lit*=1.-shade*${G(1/taps)};`;
    }).join('\n    ')}
    return mix(lit,1.,smoothstep(.42,.49,border));
  }
`;
const thickness=`
  // Millimetres between the lamp's side of the flesh and this point.
  float skinThickness(int i,vec3 p){
    vec4 lens=shadowLens[i];
    if(lens.w<=0.)return 99.;
    vec4 clip=shadowScreen[i]*vec4(p,1.);
    if(clip.w<lens.x||clip.w>lens.y)return 99.;
    vec2 uv=.5+.5*clip.xy/clip.w;
    if(max(abs(uv.x-.5),abs(uv.y-.5))>.48)return 99.;
    float scale=lens.z/clip.w,span=lens.y-lens.x,depth=(clip.w-lens.x)/span;
    // Beside the outline that the lamp sees, a neighbouring sample falls past the head: those say nothing, the nearest one counts.
    vec2 step=vec2(.0011,.0006)*scale;
    float front=min(nearest(i,uv,0.),min(min(nearest(i,uv+step,0.),nearest(i,uv-step,0.)),min(nearest(i,uv+vec2(-step.y,step.x),0.),nearest(i,uv-vec2(-step.y,step.x),0.))));
    if(front>depth)return 99.;
    return 1000.*span*max(0.,depth-front);
  }
`;

// ---- before the picture: all light on the head's chart
const laidVertex=`
  uniform float second;
  attribute vec4 chart,features;
  attribute vec3 rest;
  varying vec3 P,N,local;
  varying vec2 at;
  varying vec4 masks;
  void main(){
    P=(modelMatrix*vec4(position,1.)).xyz;
    N=mat3(modelMatrix)*normal;
    local=rest;
    masks=features;
    at=mix(chart.xy,chart.zw,second);
    gl_Position=vec4(2.*at-1.,0.,1.);
  }`;
const laidFragment=`
  uniform vec3 lamp;
  uniform float warmth;
  uniform float tilt;
  #ifdef OWN_RIG
    struct Chart{vec2 at,dx,dy;};
    ${ownWrinkles}
  #endif
  // &laid=direct or &laid=through in the address lays only the light on the lamp's side, or only what comes through.
  const bool DIRECT=${asked('laid')!=='through'},THROUGH=${asked('laid')!=='direct'};
  uniform sampler2D skinPores;
  vec3 warm=vec3(1.,.578,.326);
  varying vec3 P,N,local;
  varying vec2 at;
  varying vec4 masks;
  ${emitters}
  ${lampOcclusion}
  ${path}
  ${arriving('arrives',SPOTS.fine)}
  ${thickness}
  // A lamp of some size sets slowly behind the skin's horizon (Unreal's sphere lights: SphereHorizonCosWrap).
  float facingLamp(float c,float size){
    float s=clamp(size,.001,1.);
    if(c>=s)return c;
    float over=max(c,-s)+s;
    return over*over/(4.*s);
  }
  void main(){
    vec3 n=normalize(N);
    #ifdef SCANNED
      // Relief that spans more than a texel shades the light before it spreads.
      vec2 lean=tilt*(texture2D(skinPores,at).rg-.5);
      #ifdef OWN_RIG
        // Resolve a millimetre of crease before gathering the light.
        // Derivatives of the UV target have a fixed pitch in head space.
        Chart spot=Chart(at,2.5*dFdx(at),2.5*dFdy(at));
        vec2 acted=2.*tilt*foldGain*foldLayer(foldTilt,spot,foldShares(spot)).rg;
        lean+=0.96*acted*inversesqrt(1.+16.*dot(acted,acted));
      #endif
      n=normalize(n+normalize(dFdx(P))*lean.x+normalize(dFdy(P))*lean.y);
    #endif
    vec3 light=vec3(0.);
    for(int i=0;i<=${sourceCount};i++){
      if(i!=${sourceCount}&&flux[i].x+flux[i].y+flux[i].z==0.)continue;
      Ray ray=illuminate(i,P);
      if(dot(ray.energy,ray.energy)<1.e-10)continue;
      vec3 e=.548*ray.energy*(i==${sourceCount}?vec3(.941,1.374,1.563):vec3(1.));
      float c=dot(n,ray.direction),lit=facingLamp(c,ray.span);
      if(DIRECT&&lit>.0005)light+=e*lit*arrives(i,P,n,ray.direction,ray.span);
      // Through an ear or a wing of the nose: what enters on the other side of a sheet of this thickness.
      float behind=-dot(normalize(N),ray.direction),sheet=smoothstep(.04,.35,behind);
      if(THROUGH&&sheet>0.){
        float t=skinThickness(i,P);
        if(t<16.)light+=e*behind*sheet*(.25*exp(-t/${vec(REACH)})+.75*exp(-t/${vec(REACH.map(d=>3*d))}));
      }
    }
    vec3 plate=normalize(pagePosition-P);
    light+=.74*page*max(0.,dot(n,plate));
    gl_FragColor=vec4(min(light,vec3(60.)),1.);
  }`;

/**
 * The map of light on one head. UNIFORMS are the skin's own (lamps, shadow atlas): shared, never copied.
 * texture: read by `skinGather` below. draw(root): lays the light on, after the shadow maps and before the picture.
 */
export function skinLight(renderer,uniforms,{size=1024,pores=null,tilt=1}={}){
  const target=new T.WebGLRenderTarget(size,size,{type:T.HalfFloatType,generateMipmaps:true,depthBuffer:false,stencilBuffer:false,
    minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter});
  target.texture.name='Crew • Light on the skin';
  const scene=new T.Scene(),camera=new T.Camera(),clear=new T.Color();
  let links=null;
  function material(second){
    const m=new T.ShaderMaterial({vertexShader:laidVertex,fragmentShader:laidFragment,depthTest:false,depthWrite:false,side:T.DoubleSide,toneMapped:false,
      uniforms:{...uniforms,second:{value:second},skinPores:{value:pores},tilt:{value:tilt}}});
    if(pores)m.defines.SCANNED=1;
    if(pores&&uniforms.foldTilt&&uniforms.skinDetailAtlas)m.defines.OWN_RIG=1;
    m.defaultAttributeValues.chart=[0,0,0,0];
    return m;
  }
  // A triangle on a cut of the chart is right in one of its two sets of places only: each set gets its own list of triangles.
  function build(head){
    const {geometry}=head,{chart,position,normal,rest,features}=geometry.attributes,sets=[[],[]],index=geometry.index.array;
    for(const {start,count,materialIndex} of geometry.groups){
      if(materialIndex!==0)continue;
      for(let k=start;k<start+count;k+=3){
        const p=[index[k],index[k+1],index[k+2]];
        const reach=(x,y)=>Math.max(...p.map((a,i)=>Math.hypot(chart.getComponent(a,x)-chart.getComponent(p[(i+1)%3],x),chart.getComponent(a,y)-chart.getComponent(p[(i+1)%3],y))));
        sets[reach(0,1)<=reach(2,3)?0:1].push(...p);
      }
    }
    return sets.map((list,second)=>{
      const shape=new T.BufferGeometry();
      for(const [name,value] of Object.entries({chart,position,normal,rest,features}))shape.setAttribute(name,value);
      shape.setIndex(list);
      const mesh=new T.Mesh(shape,material(second));
      mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;mesh.matrixWorldAutoUpdate=false;
      scene.add(mesh);
      return mesh;
    });
  }
  return {texture:target.texture,draw(root){
    let head=null;
    root?.traverse(node=>{if(!head&&node.geometry?.attributes.bindNormal&&node.geometry.attributes.chart)head=node;});
    if(!head)return;
    links??=build(head);
    for(const mesh of links)mesh.matrixWorld.copy(head.matrixWorld);
    const before=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel();
    const auto=renderer.autoClear,alpha=renderer.getClearAlpha();
    renderer.getClearColor(clear);
    try{
      renderer.autoClear=false;renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.clear(true,false,false);
      renderer.render(scene,camera);
    }finally{
      renderer.setClearColor(clear,alpha);renderer.setRenderTarget(before,face,level);renderer.autoClear=auto;
    }
  },dispose(){
    for(const mesh of links??[]){mesh.material.dispose();mesh.geometry.dispose();}
    target.dispose();
  }};
}

// ---- in the picture (inside film-complexion.mjs; needs chartFragment, the emitters and the shadow atlas)
export function layered(){
  const show=wanted(),ring=rings(show);
  return `
  #ifdef LAYERED
  uniform sampler2D skinLit;
  #ifdef SKIN_SURFACE
    uniform sampler2D skinSurface;
  #endif
  ${path}
  ${arriving('glances',SPOTS.quick)}
  // Where a millimetre along the skin, in two directions square to each other, leads on the chart.
  void chartSteps(Chart c,out vec2 along,out vec2 across){
    vec3 X=1000.*dFdx(P),Y=1000.*dFdy(P);
    float x=max(1.e-5,length(X));
    vec3 t=X/x;
    float lean=dot(Y,t),y=max(1.e-5,length(Y-lean*t));
    along=c.dx/x;
    across=(c.dy-along*lean)/y;
    // The chart holds a millimetre as .0048 of its width, give or take the stretch at nose and ears.
    float a=length(along),b=length(across);
    along*=clamp(a,.0022,.0105)/max(1.e-7,a);
    across*=clamp(b,.0022,.0105)/max(1.e-7,b);
  }
  vec4 lightAt(vec2 at,float wide,float texel){return textureLod(skinLit,at,max(0.,log2(wide/texel)));}
  // All light that comes out here, as a white skin would return it.
  vec3 skinGather(Chart c){
    vec2 u,v;
    chartSteps(c,u,v);
    float texel=1./(float(textureSize(skinLit,0).x)*.5*(length(u)+length(v)));
    vec3 sum=vec3(0.),whole=vec3(0.);
    vec4 s;
    ${ring.map(({taps,radius,wide,weight,whole},k)=>`s=vec4(0.);
    ${Array.from({length:taps},(_,i)=>{
      const a=2*Math.PI*(i+.5*(k%2))/taps+.7*k;
      return `s+=lightAt(c.at+${G(radius*Math.cos(a))}*u+${G(radius*Math.sin(a))}*v,${G(wide)},texel);`;
    }).join('')}
    sum+=${vec(weight.map(w=>w/taps))}*s.rgb;whole+=${vec(whole.map(w=>w/taps))}*s.a;`).join('\n    ')}
    return sum/max(vec3(.02),whole);
  }
  float lobe2(float alpha2,float nh){
    float k=1.+(alpha2-1.)*nh*nh;
    return alpha2/(3.14159265*k*k);
  }
  float masking(float alpha2,float nl,float nv){
    return .5/max(1.e-4,nl*sqrt(alpha2+(1.-alpha2)*nv*nv)+nv*sqrt(alpha2+(1.-alpha2)*nl*nl));
  }
  // What a smooth sky gives back off a rough surface (Karis 2014, the fit for phones): scale and offset of the straight reflection.
  vec2 skyShare(float rough,float nv){
    vec4 r=rough*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);
    float a=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;
    return vec2(-1.04,1.04)*a+r.zw;
  }
  struct Gloss{float rough;float straight;float spread;};
  // Two lobes of one colourless surface under every lamp. SPREAD is the variance of slopes too fine for this pixel.
  ${lipHorizon}
  vec3 skinFilm(vec3 n,vec3 broad,vec3 v,Gloss g,vec3 lobes,float shoulder,out vec3 shallow){
    shallow=vec3(0.);
    float nv=clamp(abs(dot(n,v)),.02,1.);
    float tight=pow(clamp(lobes.x*g.rough,.02,1.),4.)+2.*g.spread,wide=pow(clamp(lobes.y*g.rough,.02,1.),4.)+2.*g.spread;
    vec3 sum=vec3(0.);
    for(int i=0;i<=${sourceCount};i++){
      if(i!=${sourceCount}&&flux[i].x+flux[i].y+flux[i].z==0.)continue;
      Ray ray=illuminate(i,P);
      if(dot(ray.energy,ray.energy)<1.e-10)continue;
      float nl=dot(n,ray.direction),open=smoothstep(-.02,.10,dot(broad,ray.direction));
      if(open<=0.)continue;
      #ifndef SKIN_DETAIL
        if(nl<=0.)continue;
      #endif
      vec3 h=normalize(ray.direction+v);
      float nh=clamp(dot(n,h),0.,1.),hv=clamp(dot(v,h),0.,1.),size=.15*ray.span*ray.span;
      float a=min(1.,tight+size),b=min(1.,wide+size);
      float f=g.straight+(1.-g.straight)*pow(1.-hv,5.)*min(1.,50.*g.straight);
      float back=((1.-lobes.z)*lobe2(a,nh)*masking(a,nl,nv)+lobes.z*lobe2(b,nh)*masking(b,nl,nv))*f*nl;
      vec3 e=${G(.548*Math.PI)}*ray.energy*(i==${sourceCount}?vec3(.941,1.374,1.563):vec3(1.));
      #ifdef LIP_FILM
        open*=pastCheek(ray.direction,ray.span);
        // The sides of the lower roll are partly screened by the wall
        // of the cheek, especially under light coming from behind.
        if(shoulder>0.){
          vec3 source=ray.direction*mat3(modelMatrix)*headBasis;
          float aft=1.-smoothstep(-.275,.08,source.z);
          float outwards=smoothstep(-.06,.39,source.x*sign(local.x-jaw.x));
          open*=1.-shoulder*outwards*aft;
        }
      #endif
      float pass=glances(i,P,broad,ray.direction,ray.span);
      if(nl>0.)sum+=e*back*open*pass;
      #ifdef SKIN_DETAIL
        shallow+=e*(1./3.14159265)*(max(0.,nl)-max(0.,dot(broad,ray.direction)))*open*pass;
      #endif
    }
    vec3 plate=normalize(pagePosition-P);
    float nl=dot(n,plate);
    if(nl>0.&&page.x+page.y+page.z>0.){
      vec3 h=normalize(plate+v);
      float nh=clamp(dot(n,h),0.,1.);
      sum+=3.14159265*.74*page*lobe2(min(1.,wide+.03),nh)*masking(min(1.,wide+.03),nl,nv)*g.straight*nl;
    }
    return ${show.film?'sum':'vec3(0.)'};
  }
  vec3 skyFrom(vec3 d){return ambient*(vec3(.4165,.43,.456)+vec3(.106,.1665,.24)*d.y);}
  // Light that falls into a hollow bounces inside it and takes the skin's colour (Jimenez et al. 2016).
  vec3 hollowLight(float open,vec3 tone){
    vec3 a=2.0404*tone-.3324,b=-4.7951*tone+.6417,c=2.7552*tone+.6903;
    return max(vec3(open),((open*a+b)*open+c)*open);
  }
  const float LEVEL_FACING=${G(STRENGTH*FACING/LEVEL)},ROUGH_ADJUST=${G(ADJUST)},TILE_VARIANCE=${G(TILE_VARIANCE)};
  const bool SHOW_BODY=${show.shallow||show.deep},SHOW_FILM=${show.film};
  uniform float reliefVariance;
  #ifdef SKIN_TILE
    uniform sampler2D skinTile;
  #endif
  #endif
`;
}

// The skin of the head, from its maps and those three layers. It takes the place of the long main() of film-complexion.mjs for the head;
// lids' creases, lash roots, wet rims, nostrils and the inside of the lips keep the functions of their own modules.
export const layeredSkin=`
  #ifdef LAYERED
  ${vermilion}
  ${skinDetail}
  vec2 chartLean(Chart spot){
    vec2 lean=vec2(0.);
    #ifdef SKIN_RELIEF
      lean=textureGrad(skinPores,spot.at,spot.dx,spot.dy).rg-.5;
      #ifdef SKIN_LINES
        vec4 acted=mix(creaseR,creaseL,smoothstep(-.004,.004,local.x-jaw.x));
        float down=1.-spot.at.y;
        float strip=(1.-smoothstep(.035,.06,abs(spot.at.x-.5)))*(1.-smoothstep(.375,.395,down));
        float low=smoothstep(.325,.35,down);
        float share=mix(mix(acted.z,mix(acted.w,acted.x,smoothstep(.43,.49,down)),low),acted.y,strip);
        if(share>.004)lean+=1.15*share*(textureGrad(skinLines,spot.at,spot.dx,spot.dy).rg-.5);
      #endif
      #ifdef OWN_RIG
        lean+=2.*foldGain*foldLayer(foldTilt,spot,foldShares(spot)).rg;
      #endif
    #endif
    return lean;
  }
  void layeredHead(){
    vec3 V=normalize(cameraPosition-P),broad=normalize(N);
    Chart place=chartAt();
    vec3 tone=textureGrad(skinColour,place.at,.62*place.dx,.62*place.dy).rgb;
    #ifdef LIP_FILM
      Lip lip=lipSurface(place,tone);
    #endif
    #ifdef OWN_RIG
      vec3 shares=foldShares(place);
      vec3 shift=foldGain*foldLayer(foldTone,place,shares);
      float movingFilm=0.;
      #ifdef LIP_FILM
        // The signed deltas were measured on the original face, before the new vermilion.
        float volume=smoothstep(.09,.83,lip.red);
        shift*=1.-.91*volume;
        float tension=clamp(shares.z-.30*shares.x,0.,1.);
        float bottomLip=1.-smoothstep(.407,.419,place.at.y);
        movingFilm=lip.wet*tension*bottomLip;
      #endif
      tone=flushed(tone,shift);
    #endif
    vec4 fine=textureGrad(skinFine,place.at,place.dx,place.dy);
    float cropped=fine.g,sooty=0.;
    #ifdef SKIN_DETAIL
${portraitPigment}
    #endif
    #ifdef SKIN_SOOT
      vec3 sootFilm=mix(vec3(1.),textureGrad(skinSoot,place.at,place.dx,place.dy).rgb,sootAmount);
      tone*=sootFilm;
      sooty=1.-dot(sootFilm,vec3(.3,.5,.2));
    #endif
    float footprint=1000.*max(length(dFdx(local)),length(dFdy(local)));
    vec3 ground=dot(undercoat,undercoat)>.0001?undercoat:dermal.rgb;
    Ala wing=nostrils();
    tone=alarSkin(wing,tone,ground);
    #ifdef SKIN_DETAIL
      tone=alarPigment(place,wing,tone);
    #endif
    tone=upperLid(tone,ground,midTone,local,rim,lidClosure);
    tone*=mix(vec3(1.),vec3(.067,.032,.025),neckSurface(footprint).mark);

    // The surface as this pixel sees it, and the variance of all slopes that are finer.
    vec3 X=dFdx(P),Y=dFdy(P),s=cross(Y,broad),t=cross(broad,X);
    vec2 lean=reliefTilt*chartLean(place),pores=vec2(0.);
    float texel=max(length(place.dx),length(place.dy)),lod=max(0.,log2(max(1.e-6,texel*4096.)));
    float finer=reliefVariance*reliefTilt*reliefTilt*(1.-1./(1.+.1*exp2(1.7*lod)));
    float smoothLip=1.-.75*clamp(masks.b,0.,1.);
    #ifdef SKIN_TILE
      vec3 tile=textureGrad(skinTile,44.*place.at,44.*place.dx,44.*place.dy).rgb;
      pores=(tile.rg-.5)*2.*smoothLip;
      float tileLod=max(0.,log2(max(1.e-6,texel*44.*1024.)));
      float tileLoss=TILE_VARIANCE*smoothLip*smoothLip*(1.-1./(1.+pow(exp2(tileLod)/12.,2.2)));
      finer+=tileLoss;
      #ifdef SKIN_DETAIL
        float cleft=surfaceSlope(place,site,tileLoss,lean,pores,finer,tone);
        #ifdef OWN_RIG
${skinCompression}
        #endif
      #endif
    #endif
    vec3 along=s*place.dx.x+t*place.dy.x,up=s*place.dx.y+t*place.dy.y;
    float unit=inversesqrt(max(1.e-24,max(dot(along,along),dot(up,up))));
    #ifdef LIP_FILM
      float lipBorder=lipRelief(lip,place,dot(V,broad),lod,lean,pores,tone);
    #endif
    vec3 n=normalize(broad+unit*(along*(lean.x+pores.x)+up*(lean.y+pores.y)));
    if(dot(n,V)<.02)n=normalize(n+V*(.02-dot(n,V)));

    // How open to the room a place is; hair near its roots takes part of the sky from the forehead.
    float open=clamp(masks.g,.02,1.);
    open=mix(open,max(open,.8),smoothstep(.1,.6,masks.b));
    #ifdef SOPHIA_EYES
      float exposed=uncovered(rim);
      open=mix(open,max(open,.9),0.900*exposed);
    #endif
    // The openness stored per point was measured with the head sunk between its shoulders: a throat sees more of the room than that.
    float throatHere=smoothstep(-.004,.014,jaw.y-local.y);
    open=mix(open,.62+.38*open,throatHere);
    float roof=mix(1.,hairShade(),.3)*collarShade(posed);
    vec3 sky=ambient*mix(vec3(.346,.319,.296),vec3(.487,.541,.616),n.y*.5+.5)*hollowLight(open,tone)*roof;
    float litTexel=1./(.0048*float(textureSize(skinLit,0).x));
    vec4 around=lightAt(place.at,22.,litTexel);
    around.rgb/=max(.05,around.a);
    vec3 entered=skinGather(place);
    vec3 incident=entered+sky;

    vec2 surface=vec2(.6,.85);
    vec3 lobes=vec3(${G(TIGHT)},${G(BROAD)},${G(BROAD_SHARE)});
    #ifdef SKIN_DETAIL
      surface=surfaceFilm(place,site,cleft,finer,lobes);
      surface*=exp(vec2(-.54,1.)*site.region.y*site.furrow.b*dermalGrainResponse.w);
      #ifdef OWN_RIG
${cheekAndNoseFilm}
      #endif
    #elif defined(SKIN_SURFACE)
      surface=textureGrad(skinSurface,place.at,place.dx,place.dy).rg;
    #endif
    Gloss gloss=Gloss(clamp(ROUGH_ADJUST*surface.x*(1.+.5*sooty),.05,1.),LEVEL_FACING*surface.y*(1.-.85*sooty)*(1.-.7*cropped),finer);
    #ifdef LIP_FILM
      float slant=1.-smoothstep(.4,.87,dot(V,broad));
      gloss=moistLip(gloss,lip,slant);
      #ifdef OWN_RIG
        gloss.straight=mix(gloss.straight,.0244,min(1.,movingFilm));
        gloss.rough+=.049*movingFilm;
      #endif
    #endif
    vec3 shallow;
    float shoulder=0.;
    #ifdef LIP_FILM
      shoulder=smoothstep(.08,.42,lip.red)*lip.lower*smoothstep(.0025,.008,abs(local.x-jaw.x));
    #endif
    vec3 spec=skinFilm(n,broad,V,gloss,lobes,shoulder,shallow);
    #ifdef LIP_FILM
      spec*=1.+(.39+mix(.80936,.164592,lip.lower))*lip.wet+(.70+.851373)*lipBorder;
    #endif
    float nv=clamp(dot(n,V),.02,1.);
    vec2 share=skyShare(gloss.rough,nv);
    float mirrored=gloss.straight*share.x+share.y*min(1.,50.*gloss.straight);
    float seen=clamp(pow(nv+open,exp2(-16.*pow(gloss.rough,2.)-1.))-1.+open,0.,1.);
    if(SHOW_FILM)spec+=mirrored*skyFrom(reflect(-V,n))*seen*roof;

    vec3 dome=around.rgb+ambient*vec3(.416,.436,.473);
    vec3 diffuse=SHOW_BODY?tone*incident*(1.-mirrored):vec3(0.);
    #ifdef LIP_FILM
      acrossLips(lip,slant,dot(broad,V),tone*dome*(1.-mirrored),diffuse,spec);
      // Close to the silhouette the film reflects across the wet margin.
      // Its visibility follows the moving roll and the closed seam.
      float slide=1.-smoothstep(.08,.38,dot(broad,V));
      float coast=lip.red*(1.-lip.seal)*smoothstep(.12,.74,masks.g);
      float perimeter=coast*(1.-smoothstep(.005,.014,abs(local.x-jaw.x)));
      float fresnel=pow(1.-nv,4.);
      float horizon=slide*perimeter;
      vec3 reflectedSky=skyFrom(reflect(-V,n))*roof;
      if(SHOW_FILM)spec+=reflectedSky*(horizon*(lipHorizonLight-lip.lower*.056108)+fresnel*perimeter*.036826);
      diffuse*=1.-.026179*horizon;
    #endif
    // The lash roots and the lid's fold stand before the upper lid's shelf.
    float tarsus=upperShelf(rim);
    #ifdef SOPHIA_EYES
      tarsus*=1.-0.920*exposed;
    #endif
    spec*=1.-.8*tarsus;
    spec*=1.-.9*wing.interior;
    #ifdef SKIN_DETAIL
      vec4 scatter=lightAt(place.at,6.35,litTexel);
      vec3 through=scatter.rgb/max(.12,scatter.a)+sky;
      float cavity=cavityDepth(fine.a)*noseWeight();
      float cosine=dot(V,broad);
      foldedWing(site,wing,through,tone,dome,mirrored,diffuse,spec);
      tissueLight(place,site,tone,entered,incident,through,dome,shallow,litTexel,cosine,diffuse);
${poreScatter}
      surfaceShelter(site,wing,cleft,cavity,cosine,incident,sky,diffuse,spec);
      skinReturn(place,site,incident,sky,through,litTexel,cosine,diffuse);
      alarBounce(wing,tone,through,dome,incident,sky,diffuse);
    #endif

    // Behind the wet line of the lips little of the room is left; what comes is thrown back by wet red skin.
    float inside=clamp(-masks.a,0.,1.);
    spec*=1.-.971*max(smoothstep(.5,.9,inside),oralCavity());
    vec3 wetRose=vec3(.150,.040,.034)*(.30*ambient+.30*luminance(incident));
    vec3 back=mix(wetRose,vec3(.053,.0081,.0073)*(.234*ambient+.064*luminance(incident)),smoothstep(.55,1.,inside));
    #ifdef LIP_FILM
      back*=1.291516;
      float folded=lip.lower*(1.-smoothstep(.20,.71,inside))*smoothstep(.11,.36,inside);
      if(SHOW_BODY)diffuse-=lip.red*lip.part*folded*tone*dome*.231092;
      spec*=1.+lip.part*lip.wet*lip.lower*(.084655+.247982*slant);
      if(SHOW_BODY)diffuse+=.04*lip.red*tone*dome*smoothstep(.25,.6,inside);
      lowerReturn(lip,place,V,inside,slant,litTexel,tone*(1.-mirrored),sky,dome,spec,diffuse);
    #endif
    if(SHOW_BODY)diffuse=mix(diffuse,back,smoothstep(.6,1.,inside));
    vec3 radiance=diffuse+spec;
    if(SHOW_BODY&&SHOW_FILM)lidEdge(radiance,n,V,incident,ground,spec,dome);
    radiance=vestibule(wing,radiance);
    #ifdef SKIN_DETAIL
      radiance=noseVisibility(wing,radiance,fine.a,incident);
      radiance*=lipVisibility(lip,cavityDepth(fine.a)*(1.-noseWeight()));
    #endif
    gl_FragColor=vec4(clamp(radiance,vec3(.0001),vec3(4.)),reflectionMask);
  }
  #endif
`;
