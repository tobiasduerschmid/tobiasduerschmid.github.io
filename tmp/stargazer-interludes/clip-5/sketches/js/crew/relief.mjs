// A repeatable patch of epidermis in millimetres. Each follicle forms a
// pit with a soft raised lip. Some join flexible furrows in the intervening
// tissue. Store the two partial derivatives, depression and pigment as
// separate channels so that the glints move independently of the freckles.
import * as T from '/three/three.module.js';

const width=1024;
export const patchWidthMM=42;
const mm=patchWidthMM;
const step=mm/width;
const wrap=width-1;
const pixel=(x,y)=>(y&wrap)*width+(x&wrap);

function random(seed){
  let state=seed>>>0;
  return ()=>{
    state^=state<<13;
    state^=state>>>17;
    state^=state<<5;
    return (state>>>0)/4294967296;
  };
}

function relief(){
  const roll=random(12483771);
  const pixels=width*width;
  const floor=new Float32Array(pixels),dye=new Float32Array(pixels);
  // A follicle can sit in the lee of a nearby fold. Its pigment, size,
  // depth and eccentricity are correlated but vary independently.
  function pit(x,y,radius,height,tone){
    const bend=1+roll()*.52,span=Math.ceil(2.48*radius*bend);
    const phase=roll()*Math.PI,c=Math.cos(phase)/radius,s=Math.sin(phase)/radius;
    for(let j=Math.floor(y)-span;j<=y+span;j++){
      for(let i=Math.floor(x)-span;i<=x+span;i++){
        const dx=i-x,dy=j-y;
        const u=c*dx+s*dy,v=(c*dy-s*dx)/bend;
        const r2=u*u+v*v;
        if(r2>6.25)continue;
        const pit=Math.exp(-1.56*r2),rim=Math.exp(-.71*r2);
        const k=pixel(i,j);
        floor[k]+=height*(.59*rim-1.59*pit);
        dye[k]-=tone*(.44*rim+.56*pit);
      }
    }
  }

  function crease(x,y,dx,dy,size){
    const bend=roll()*.32-.16;
    const length=Math.hypot(dx,dy);
    if(length<.5)return;
    const inv=1/length;
    const depth=size*(.32+.68*roll()),radius=1.16+2.45*roll();
    const extent=Math.ceil(radius*2+Math.abs(bend)*length);
    const xmin=Math.floor(Math.min(x,x+dx))-extent,xmax=Math.max(x,x+dx)+extent;
    const ymin=Math.floor(Math.min(y,y+dy))-extent,ymax=Math.max(y,y+dy)+extent;
    for(let j=ymin;j<=ymax;j++){
      for(let i=xmin;i<=xmax;i++){
        const u=((i-x)*dx+(j-y)*dy)*inv*inv;
        if(u<=0||u>=1)continue;
        const w=u*(1-u)*4;
        const v=(((i-x)*dy-(j-y)*dx)*inv+w*bend*length)/radius;
        const q=v*v;
        if(q<5.)floor[pixel(i,j)]+=w*depth*(.28*Math.exp(-.41*q)-Math.exp(-2.1*q));
      }
    }
  }

  const cells=66,spacing=width/cells;
  const points=Array.from({length:cells*cells},(_,k)=>[
    (k%cells+roll())*spacing,(Math.floor(k/cells)+roll())*spacing
  ]);
  for(const [k,[x,y]] of points.entries()){
    const active=roll()**2;
    const radius=.053+.103*active;
    pit(x,y,radius/step,.012+.056*active,.014+.101*active*roll());
    // Neighbouring mouths anchor secondary lines in the tissue. A
    // staggered jitter and periodic wrap avoid any seams or straight rows.
    for(const [i,j] of [[1,0],[0,1],[1,1],[-1,1]]){
      const diagonal=i*j!==0;
      if(roll()<(diagonal?.71:.28))continue;
      const row=Math.floor(k/cells)+j,col=k%cells+i;
      const [tx,ty]=points[row%cells*cells+((col+cells)%cells)];
      const dx=tx-x-Math.round((tx-x)/width)*width;
      const dy=ty-y-Math.round((ty-y)/width)*width;
      if(dx*dx+dy*dy<spacing*spacing*2.7)crease(x,y,dx,dy,diagonal?.012:.019);
    }
  }
  // Long, near-parallel furrows between the fine polygonal cells.
  for(let i=0;i<729;i++){
    const x=roll()*width,y=roll()*width,len=10+roll()*52;
    crease(x,y,len,len*(roll()-.5)*.8,.019+roll()*.016);
  }
  // A smaller number of isolated pigment islands. Do not indent them all.
  for(let i=0;i<650;i++){
    pit(width*roll(),width*roll(),2+roll()**2*11.,.002,roll()**2*.061);
  }
  for(let k=0;k<pixels;k++)floor[k]+=(roll()+roll()-1)*.004;
  const result=new Uint8Array(pixels*4);
  const encode=x=>Math.round(Math.max(0,Math.min(255,x)));
  for(let y=0;y<width;y++)for(let x=0;x<width;x++){
    const k=pixel(x,y),p=4*k;
    result[p]=encode(128+116*(floor[pixel(x+1,y)]-floor[pixel(x-1,y)])/(2*step));
    result[p+1]=encode(128+116*(floor[pixel(x,y+1)]-floor[pixel(x,y-1)])/(2*step));
    result[p+2]=encode(128+1780*floor[k]);
    result[p+3]=encode(255+664*dye[k]);
  }
  return result;
}

let samples;
export function epidermis(){
  samples??=relief();
  const texture=new T.DataTexture(samples,width,width,T.RGBAFormat);
  texture.name='Skin • pore slopes, relief and pigment';
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.magFilter=T.LinearFilter;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.generateMipmaps=true;
  texture.anisotropy=4;
  texture.needsUpdate=true;
  return texture;
}

// Relative pore prominence, micro contrast, amount of visible flush and
// offset on the common stochastic patch. Pigment never depends on a lens.
const response={
  sophia: [1.024,.721,.833,1.87],
  mara:   [.96,1.08,.93,6.75],
  malik:  [1.15,1.04,.68,14.81],
  captain:[1.16,1.27,1.13,23.62]
};
export function tissueFields(key){
  return {pores:epidermis(),tissueProfile:new T.Vector4(...response[key])};
}

// Identical neutral coordinates in both stages keep the normal field
// registered to the surface displacement through a change in expression.
const patch=`
  uniform sampler2D pores;
  uniform vec4 tissueProfile;
  void addressPatch(vec3 p,vec3 n,float r,out vec3 site,out vec3 bias){
    vec3 g=p*vec3(.078,.056,.071);
    float a=sin(g.x+r)*cos(g.y+.63*g.z);
    float b=sin(g.y-.71*r)*cos(.84*g.x-.91*g.z);
    site=p+vec3(r+1.26*b,.95*a-r,r*1.71+1.34*(a-b));
    bias=max(abs(n),vec3(.001));
    bias*=bias;
    bias*=bias;
    bias/=bias.x+bias.y+bias.z;
  }
`;

// The coarse dark part of a painted wrinkle is often shadow. Use only
// the difference between nearby scales, and suppress high contrast rims,
// deep occlusions, lips, hair and the area next to a wet lid. The relief
// is stable in the bind pose and independent of the viewing direction.
export const skinDisplacement=`
  #ifdef DERMAL_SURFACE
    ${patch}
    uniform vec3 jaw,orbit;
    uniform sampler2D pigment,second;
    float reliefBand(sampler2D skin,vec2 uv,float level){
      vec4 a=textureLod(skin,uv,level);
      vec4 b=textureLod(skin,uv,level+1.63);
      float d=(a.g-b.g)/(.052+b.g);
      float weight=a.a*b.a*smoothstep(.012,.074,b.g)*(1.-smoothstep(.21,.72,abs(d)));
      return weight*clamp(d,-.23,.16);
    }
    float displacement(){
      if(uv.x>=1.)return 0.;
      vec3 p=(rest-jaw)*1000.;
      float clear=1.-smoothstep(.08,.57,lidRegion.x);
      clear*=1.-smoothstep(.05,.44,max(features.b,abs(features.a)));
      clear*=smoothstep(.05,.39,features.g);
      clear*=smoothstep(-.067,-.032,rest.y-jaw.y)*smoothstep(-.105,-.064,rest.z-orbit.z);
      clear*=1.-smoothstep(.157,.191,rest.y-jaw.y);
      if(clear<=0.)return 0.;
      vec3 site,bias;
      addressPatch(p,bindNormal,tissueProfile.w,site,bias);
      vec3 zone=site/${mm}.;
      vec3 relief=vec3(textureLod(pores,zone.yz,1.26).b,
                      textureLod(pores,zone.xz,1.26).b,
                      textureLod(pores,zone.xy,1.26).b);
      float depth=(255.*dot(relief,bias)-125.)/1780.;
      float front=reliefBand(pigment,uv,.31)*features.r;
      float turn=reliefBand(second,turning.xy,1.46);
      float ridge=mix(front,turn,.73*turning.z);
      float z=depth*tissueProfile.x+.39*ridge*tissueProfile.y;
      return .001*clear*clamp(z,-.131,.088);
    }
  #endif
`;

export const microstructure=`
  ${patch}
  struct Surface {
    vec3 slope;
    vec3 tint;
    float wet;
    float blood;
    float height;
  };
  // Average subpixel cavities before the specular calculation. A close
  // cheek spans hundreds of follicles, a distant eye spans only a few.
  vec4 tissueLayer(vec2 p){
    vec4 layer=texture2D(pores,p/${mm}.);
    return vec4((layer.rg*255.-128.)/116.,(layer.b*255.-124.)/128.,(layer.a*255.-245.)/255.);
  }
  Surface skinRelief(float pixel){
    vec3 p=(local-jaw)*1000.;
    float r=tissueProfile.w;
    vec3 site,bias;
    addressPatch(p,restNormal,r,site,bias);
    float a=grain(site*.081+r)-.5;
    float b=grain(site.yxz*.073+vec3(81.,r,73.))-.5;
    vec4 yz=tissueLayer(site.yz)*bias.x;
    vec4 xz=tissueLayer(site.xz)*bias.y;
    vec4 xy=tissueLayer(site.xy)*bias.z;
    vec3 slope=vec3(xz.x+xy.x,xy.y+yz.x,xz.y+yz.y);
    float height=yz.z+xz.z+xy.z;
    float pigment=yz.w+xz.w+xy.w;
    float eyeHeight=(orbit.y-local.y)*1000.;
    vec2 wing=vec2(abs(p.x)-10.,(local.y-nose.y)*1000.);
    float nasal=(1.-smoothstep(9.,22.,length(wing)))*smoothstep(-.008,.021,local.z-orbit.z);
    vec2 malar=vec2((abs(p.x)-34.)*.039,(eyeHeight-30.)*.054);
    float cheek=exp(-.7*dot(malar,malar))*smoothstep(-.056,.001,local.z-orbit.z);
    float temple=smoothstep(42.,72.,abs(p.x))*smoothstep(-28.,13.,p.y);
    float lips=clamp(masks.b,0.,1.);
    // The follicle pattern continues around the jaw, down the throat
    // and through the shoulder join. Keep its scale in bind millimetres.
    float flesh=(1.-.91*lips)*(1.-.79*smoothstep(.31,.76,rim.x));
    flesh*=1.-smoothstep(.12,.65,-masks.a);
    // Some wetness persists in the central forehead. A stronger sparse
    // pore relief breaks the two ridges of the nose into little glints.
    float forehead=smoothstep(7.,31.,-eyeHeight)*(1.-smoothstep(22.,61.,abs(p.x)));
    float force=flesh*tissueProfile.x*(1.042+.218*nasal-.035*earWeight);
    float rush=(grain(site*.133+r)-.5)*.52+.72*a+.17*b;
    float veins=grain(site*vec3(.59,.37,.46))-.5;
    float motes=smoothstep(.712,.916,.5+veins+.18*b);
    float life=tissueProfile.z*mix(.44+.71*cheek+.54*nasal+.65*peripheralSkin(local),
                                    .72+.29*cheek+.41*nasal,intrinsicStrength);
    float freckles=mix(.207*cheek+.24*temple+.14*nasal+.276*peripheralSkin(local),
                       .054+.127*cheek+.022*temple+.096*nasal,intrinsicStrength);
    float flush=life*(.234*rush+.075*veins)*flesh;
    float cavity=clamp(.46*pigment+.249*height,-.135,.095);
    float pigmentDepth=(cavity-.211*motes*freckles)*tissueProfile.y;
    vec3 hue=vec3(.33,-.36,-.23)*flush;
    // The lip has no pores. Its fine vertical creases radiate out from
    // the oral fissure with narrow variations of water and reflectance.
    vec3 mouth=1000.*(local-bite);
    float arc=mouth.x*(1.-.007*abs(mouth.y))+.32*a;
    float ridge=grain(vec3(arc*2.29,mouth.y*.264,r))-.5;
    ridge*=1.-smoothstep(.27,.74,pixel);
    Surface tissue;
    tissue.slope=slope*force;
    tissue.tint=vec3(1.)+hue+flesh*pigmentDepth*vec3(.82,.96,1.);
    tissue.tint+=lips*ridge*.21;
    tissue.blood=flesh*(cheek+.36*nasal);
    tissue.height=lips*ridge*.000057;
    // The same oil film continues from the cheek all the way to the
    // body. Portrait coverage must never affect specular response.
    float lacquer=dermal.a+.254*nasal+.041*forehead;
    tissue.wet=flesh*(lacquer+.169*b+.164*veins-.348*height);
    return tissue;
  }
`;
