// What the sea does when the vessel comes through it: it bulges, tears, clings to the hull, and runs out as a ring. GLSL, for every place and every second.
import { moments } from './launch-path.mjs';

const number = x => x.toFixed(4);

export const heave = /* glsl */`
  float ridge(vec2 q){ return textureLod(ripples,q,0.).z; }
  float heave(vec2 p){
    float b=seconds-${number(moments.nose)}, r=length(p); if(b<-.35||r>170.) return 0.;
    vec2 round_=p/max(r,.01); float uneven=ridge(round_*.17+.3)+.5*ridge(round_*.43)-.75;
    float dome=5.8*smoothstep(-.32,.02,b)*(1.-smoothstep(.02,.30,b))*exp(-r*r/(2.*(58.+90.*max(b,0.))));
    float collar=4.2*smoothstep(.0,.25,b)*(1.-smoothstep(1.0,1.45,b))*exp(-max(r-6.5,0.)/3.1)*(1.+uneven*1.4);
    float front=5.+15.5*max(b,0.), wide=3.2+1.6*max(b,0.), d=(r-front-uneven*3.)/wide;
    float ring=smoothstep(.02,.4,b)*2.7*(exp(-d*d)-.55*exp(-(d+1.9)*(d+1.9))+.22*exp(-(d+3.7)*(d+3.7)*1.2))/(1.+front*.018)*(1.+uneven);
    float hole=-2.6*smoothstep(1.0,1.35,b)*exp(-r*r/420.);
    return dome+collar+ring+hole;
  }
  float foamAt(vec2 p){
    float b=seconds-${number(moments.nose)}, r=length(p); if(b<-.12||r>170.) return 0.;
    vec2 round_=p/max(r,.01); float front=5.+15.5*max(b,0.), uneven=ridge(round_*.17+.3)+.5*ridge(round_*.43)-.75;
    float web=ridge(p*.031+.2)*.40+ridge(p*.093)*.30+ridge(p*.29+.4)*.24+ridge(p*.9)*.16, inside=1.-smoothstep(front-5.,front+2.,r);
    float crest=(r-front-uneven*3.+1.2)/2.4;
    float amount=smoothstep(-.12,.1,b)*((.60+.35*smoothstep(.3,.9,b))*exp(-max(r-6.,0.)/(2.5+4.*max(b,0.)))+inside*.30+.42*exp(-crest*crest));
    // Torn into streaks that point outwards.
    amount*=.55+.9*ridge(vec2(atan(p.y,p.x)*1.9,r*.012+.3));
    return (1.-smoothstep(.58,1.,web+.52-amount*.9))*min(1.,amount*2.5);
  }`;
