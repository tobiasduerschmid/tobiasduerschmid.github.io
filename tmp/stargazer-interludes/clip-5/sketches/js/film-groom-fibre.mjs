// How a human hair answers light: the model Unreal uses for its strands. Everything that shades hair reads it from here.
//   one hair      Karis, "Physically based hair shading in Unreal" (SIGGRAPH 2016 shading course): Marschner's three ways through a hair
//                 (R off the scales, TT through it, TRT back out of it), each one Gaussian along the hair and one fitted curve round it
//   among hairs   dual scattering, Zinke et al. 2008: light that comes through n hairs, and light the hairs behind give back
//   pigment       melanin to colour and colour to absorption, d'Eon et al. 2011 and Chiang et al. 2016
// The path-traced reference (Blender's Principled Hair) uses the same pigment formulas, so one melanin means the same in both pictures.
import * as T from '/three/three.module.js';

// Chiang's fit between what a mass of hair returns and what one hair absorbs, for the roughness round the hair that both renderers use (.3).
const SPREAD=5.969-.215*.3+2.532*.3**2-10.73*.3**3+5.574*.3**4+.245*.3**5;
const EUMELANIN=[.506,.841,1.653],PHEOMELANIN=[.343,.733,1.924];

/** The colour of a mass of hair with this much MELANIN (0 white, .5 brown, 1 black) of which the share REDNESS is red. */
export function melaninColour(melanin,redness,out=new T.Color()){
  const amount=-Math.log(Math.max(1-Math.min(1,Math.max(0,melanin)),1e-4));
  const [r,g,b]=EUMELANIN.map((e,i)=>Math.exp(-SPREAD*Math.sqrt(amount*(e*(1-redness)+PHEOMELANIN[i]*redness))));
  return out.setRGB(r,g,b);
}

// Epic's groom material: MI_Hair (melanin, redness and their variation), MI_hair_unified (range of roughness and of reflection), both in
// film/metahuman/export/shared/materials.json. Epic has no groom value per person. MI_Hair's
// melanin of .8 is brown hair: in the teal strip behind her Sophia's knot shone green. All four have black hair: .95 and more, as in the
// path-traced picture in which she is the woman of the painting. `painted`: the share of the light and dark in the packet's `tone` that is
// pigment and not light of the painting. Redness is below Epic's .25: with it a rim lit from behind is red, painted it is golden brown.
export const EPIC_HAIR={roughness:[.3,.5],specular:[.4,.6]};
export const pigments={
  sophia:{melanin:.95,redness:0,vary:.03,painted:.12},
  mara:{melanin:.93,redness:.05,vary:.03,painted:.12},
  malik:{melanin:.97,redness:.1,vary:.02,painted:.1},
  captain:{melanin:.95,redness:.08,vary:.03,painted:.12}
};

// --------------------------------------------------------------------------------------------- the same formulas, for the table below
const ETA=1.55,F0=((1-ETA)/(1+ETA))**2,SHIFT=.035;
const fresnel=c=>F0+(1-F0)*(1-c)**5;
const bell=(b,x)=>Math.exp(-.5*x*x/(b*b))/(Math.sqrt(2*Math.PI)*b);
function onePath(absorb,colour,rough,l,v){
  // The hair lies along z, root up. l and v are unit vectors.
  const sl=l[2],sv=v[2],cl=Math.sqrt(1-sl*sl),cv=Math.sqrt(1-sv*sv),dot=l[0]*v[0]+l[1]*v[1]+sl*sv;
  const cosD=Math.cos(.5*Math.abs(Math.asin(sv)-Math.asin(sl))),cosPhi=Math.max(-1,Math.min(1,(l[0]*v[0]+l[1]*v[1])/Math.sqrt(cl*cl*cv*cv+1e-4)));
  const half=Math.sqrt(.5+.5*cosPhi),b=rough*rough,a=1/(1.19/cosD+.36*cosD),sum=sl+sv;
  const lean=2*Math.sin(-2*SHIFT)*(Math.cos(2*SHIFT)*half*cv+Math.sin(-2*SHIFT)*sv);
  const r=bell(b*Math.SQRT2*Math.max(half,.02),sum-lean)*.25*half*fresnel(Math.sqrt(Math.max(0,.5+.5*dot)));
  const h=half*(1+a*(.6-.8*cosPhi)),f=fresnel(cosD*Math.sqrt(Math.max(0,1-h*h)));
  const tt=bell(.5*b,sum-SHIFT)*(1-f)**2*Math.exp(-3.65*cosPhi-3.98)*Math.exp(-2*absorb*Math.abs(1-(h*a)**2/cosD));
  const g=fresnel(.5*cosD),trt=bell(2*b,sum-4*SHIFT)*(1-g)**2*g*Math.exp(17*cosPhi-16.78)*colour**(.8/cosD);
  return r+tt+trt;
}

const COLOURS=48,ANGLES=16,DARKEST=10;         // colours exp(-DARKEST … 0), sines of the angle to the hair 0 … 1
/** What a hair sends on (red) and back (green) of the light on it, for every colour (across) and angle to the hair (down). */
export function scatterTable(rough=.4,many=[72,48]){
  const out=new Float32Array(4*COLOURS*ANGLES);
  const [M,N]=many,l=[0,0,0];
  for(let j=0;j<ANGLES;j++){
    const s=Math.min(.985,(j+.5)/ANGLES),v=[Math.sqrt(1-s*s),0,s];
    for(let i=0;i<COLOURS;i++){
      const colour=Math.exp(-DARKEST*(1-(i+.5)/COLOURS)),absorb=(Math.log(colour)/SPREAD)**2;
      let on=0,back=0;
      for(let y=0;y<M;y++){
        const z=-1+2*(y+.5)/M,q=Math.sqrt(1-z*z);
        for(let x=0;x<N;x++){
          const phi=Math.PI*(x+.5)/N;            // both halves are alike
          l[0]=q*Math.cos(phi);l[1]=q*Math.sin(phi);l[2]=z;
          const w=onePath(absorb,colour,rough,l,v);
          if(l[0]>0)back+=w;else on+=w;
        }
      }
      const area=4*Math.PI/(M*N),k=4*(j*COLOURS+i);
      out[k]=Math.min(1,on*area);out[k+1]=Math.min(1,back*area);out[k+3]=1;
    }
  }
  return out;
}
let table=null;
/** One texture for all four people. */
export function scatterTexture(){
  if(table)return table;
  const half=Uint16Array.from(scatterTable(),x=>T.DataUtils.toHalfFloat(x));
  table=new T.DataTexture(half,COLOURS,ANGLES,T.RGBAFormat,T.HalfFloatType);
  table.minFilter=table.magFilter=T.LinearFilter;
  table.needsUpdate=true;
  return table;
}

// --------------------------------------------------------------------------------------------- the shader
export const fibreModel=`
  uniform sampler2D scatterTable;
  // One hair at one point: its colour, what it absorbs, the way to its ROOT, the lens, and what does not change from lamp to lamp.
  struct Hair{
    vec3 colour,absorb,root,eye,on,back;
    float rough,shine,sinV,cosV,blur;
  };
  float hairFresnel(float c){
    float k=1.-clamp(c,0.,1.),q=k*k;
    return .04652+.95348*q*q*k;
  }
  float bell(float variance,float x){
    return exp(-.5*x*x/variance)*.3989423*inversesqrt(variance);
  }
  vec2 onAndBack(float colour,float sine){
    return texture(scatterTable,vec2(1.+log(max(colour,4.6e-5))/${DARKEST.toFixed(1)},abs(sine))).rg;
  }
  // BLUR: the variance of the direction of the hairs that one point of the picture holds.
  Hair hairAt(vec3 colour,vec3 root,vec3 eye,float rough,float shine,float blur){
    Hair a;
    a.colour=clamp(colour,vec3(4.6e-5),vec3(.98));
    vec3 deep=log(a.colour)/${SPREAD.toFixed(5)};
    a.absorb=deep*deep;
    a.root=root;a.eye=eye;a.rough=rough;a.shine=shine;a.blur=blur;
    a.sinV=clamp(dot(root,eye),-1.,1.);
    a.cosV=sqrt(1.-a.sinV*a.sinV);
    vec2 r=onAndBack(a.colour.r,a.sinV),g=onAndBack(a.colour.g,a.sinV),b=onAndBack(a.colour.b,a.sinV);
    a.on=vec3(r.x,g.x,b.x);a.back=vec3(r.y,g.y,b.y);
    return a;
  }
  // The three ways through one hair, for light from L out of a lamp of angular radius SPAN.
  vec3 throughHair(Hair a,vec3 L,float span){
    float sinL=clamp(dot(a.root,L),-1.,1.),cosL=sqrt(1.-sinL*sinL),both=dot(a.eye,L);
    float cosPhi=clamp((both-sinL*a.sinV)/sqrt(cosL*cosL*a.cosV*a.cosV+1.e-4),-1.,1.);
    float halfPhi=sqrt(max(4.e-4,.5+.5*cosPhi));
    // cos of half the difference of the two angles to the hair, exact for the two sines.
    float cosD=sqrt(clamp(.5*(1.+cosL*a.cosV+sinL*a.sinV),.01,1.));
    float b=a.rough*a.rough,sum=sinL+a.sinV,extra=a.blur+.25*span*span;
    float lean=-.139886*(.997551*halfPhi*a.cosV-.069943*a.sinV);
    vec3 S=vec3(bell(2.*b*b*halfPhi*halfPhi+extra,sum-lean)*.25*halfPhi*hairFresnel(sqrt(max(0.,.5+.5*both)))*2.*a.shine);
    float n=1./(1.19/cosD+.36*cosD),h=halfPhi*(1.+n*(.6-.8*cosPhi));
    float f=1.-hairFresnel(cosD*sqrt(max(0.,1.-h*h)));
    S+=bell(.25*b*b+extra,sum-.035)*f*f*exp(-3.65*cosPhi-3.98)*exp(-2.*a.absorb*abs(1.-h*h*n*n/cosD));
    float g=hairFresnel(.5*cosD);
    S+=bell(4.*b*b+extra,sum-.14)*(1.-g)*(1.-g)*g*exp(17.*cosPhi-16.78)*pow(a.colour,vec3(.8/cosD));
    return S;
  }
  // Light of one lamp on a hair that lies under COUNT others (a mean: exp(-COUNT) of the light meets none of them). What met some
  // was passed on by each, weaker and wider. LOCAL is how much hair lies behind this one to give light back (0 lone, 1 a mass).
  vec3 hairLight(Hair a,vec3 L,float span,float count,float local,float luck,float apart){
    float soft=.12+.5*span;
    vec3 on=min(vec3(.99),a.on),back=min(vec3(.99),a.back),on2=on*on,back2=back*back,rest=1.-on2;
    float rough=clamp(a.rough,.18,.6),b=rough*rough;
    vec3 widths=vec3(b,.25*b,4.*b);
    float front=dot(widths,on/max(1.e-5,on.r+on.g+on.b)),behind=dot(widths,back/max(1.e-5,back.r+back.g+back.b));
    float half_=.5*(asin(clamp(dot(a.root,L),-1.,1.))+asin(a.sinV)),wide=front*front*max(1.,count)+a.blur;
    vec3 given=back*on2/rest*(1.+back2/(rest*rest));
    vec3 S=throughHair(a,L,span)+local*1.4*given*exp(-.5*half_*half_/(wide+behind*behind))*.3183099;
    // exp(-COUNT) is the mean over many hairs. A single hair is in the light or in the shadow of the one before it: that is the
    // contrast between neighbours in a photograph. LUCK (0 to 1, one hair's own) decides, with the soft border of a wide lamp.
    float none=exp(-count);
    none=mix(none,smoothstep(luck-soft,luck+soft,none*(1.+2.*soft)-soft),apart);
    vec3 passed=max(vec3(0.),exp(-count*(1.-on))-none)*.7*.3183099*exp(-.5*half_*half_/wide);
    return S*(none+passed);
  }
  // The same light from everywhere at once.
  vec3 hairRoom(Hair a,float open){
    return (a.on+a.back)*open;
  }`;
