import { clasp, stripPoints } from './vent-strip.mjs';
import { instrumentGrain } from './instrument-grain.mjs';

// The moving surface stays in the rotor's coordinates. The two cabinet
// lamps and their shadows stay in the frame of the safety cage.
export const ventMetal = `
#ifdef FILM_DETAIL
precision highp int;
in vec3 mounted;
in vec3 cabinetNormal;
in vec3 toEye;
uniform vec3 tape[${stripPoints}];
${instrumentGrain}

float score(float x,float width) {
  float foot=max(.01,fwidth(x));
  return clamp((width-abs(x))/foot+.5,0.,1.)*min(1.,2.*width/foot);
}

// Project a ray from the blade to the cage. The bars have a round
// cross-section. Their shadow widens as the blade falls away behind them.
float cageLight(vec3 toLamp) {
  vec2 slope=toLamp.xy/toLamp.z;
  vec2 hit=mounted.xy+(60.-mounted.z)*slope;
  float r=length(hit), penumbra=3.+(60.-mounted.z)*.085;
  float ring=abs(mod(r-102.+23.,46.)-23.);
  float spoke=abs(sin(4.*atan(hit.y,hit.x)-2.35619))*.25*r;
  float bands=1.-smoothstep(0.,penumbra+5.,min(ring,spoke*.75));
  float outside=1.-smoothstep(288.-penumbra,294.+penumbra,r);
  float inner=smoothstep(52.,66.+penumbra,r);
  float lit=(1.-.54*bands)*(.10+.90*outside)*(.34+.66*inner);
  // The cloth follows the same chain as the visible strip.
  if (slope.x < 0. || hit.x < -96.) {
    vec2 a=tape[0].xy-hit-(tape[0].z-60.)*slope;
    float nearest=10000.;
    for (int i=2;i<${stripPoints};i+=2) {
      vec2 b=tape[i].xy-hit-(tape[i].z-60.)*slope;
      vec2 direction=b-a;
      float t=clamp(-dot(a,direction)/max(.01,dot(direction,direction)),0.,1.);
      vec2 miss=a+direction*t;
      nearest=min(nearest,dot(miss,miss));
      a=b;
    }
    lit*=.38+.62*smoothstep(3.,20.+penumbra,sqrt(nearest));
  }
  return lit;
}

// Stamped seams, relief on the bezel and bolt heads, paint worn through
// where a spanner has passed over the hazard stripes.
float bezel(float r,float a,float wear,inout vec3 base,inout vec3 n) {
  vec2 radial=local.xy/max(.01,r);
  float turn=fract(a*2.54647909)-.5;
  float fastener=length(vec2(r-361.,turn*141.76));
  float slot=abs(mod(a*16./6.2831853+.5,1.)-.5)*141.76;
  float contact=1.;
  if (kind==25. && r<404.) {
    float mark=score(r-335.,.82)+score(r-378.,.82);
    float cuts=score(slot,1.1)*(1.-smoothstep(336.,344.,r));
    float edge=score(r-336.6,.53)+score(r-379.6,.53);
    float worn=smoothstep(.54,.71,wear)*(1.-smoothstep(18.,26.,fastener));
    // A strip of unpainted steel holds down both ends of each transfer.
    float end=(abs(cos(a))-.651)*474.;
    float strap=1.-smoothstep(6.,8.,abs(end));
    float pin=length(vec2(end,abs(r-356.5)-15.));
    float stripe=smoothstep(.04,.21,sin(48.*a+.078*r));
    vec3 hazard=mix(vec3(.026),vec3(.82,.33,.069),stripe);
    base=mix(vec3(.39,.45,.52),hazard,step(0.,end));
    base=mix(base,vec3(.30,.32,.35),strap);
    base=mix(base,vec3(.39,.41,.42),worn);
    base+=.31*(score(end+5.,.86)+score(pin-3.1,.68));
    base*=1.-.82*max(score(end-6.,1.4),score(pin,2.6));
    base*=1.-.75*max(mark,cuts);
    base+=vec3(.22,.26,.33)*edge;
    n=normalize(n+vec3(.29*radial*(edge-mark),0.));
    contact=.50+.50*smoothstep(16.,22.,fastener);
    contact*=.6+.4*smoothstep(0.,7.,min(r-329.,384.-r));
  } else if (kind==25. || r>465.) {
    float split=score(slot,1.);
    float stud=length(vec2(r-474.,turn*186.14));
    float cut=score(r-468.,.83)+score(r-480.,.64);
    float socket=score(stud,3.1);
    base*=1.-.82*max(max(split,cut),socket);
    base+=vec3(.31,.32,.34)*score(stud-4.8,.62);
    contact=.48+.52*smoothstep(438.,448.,r);
  } else if (r>342. && r<380.) {
    // The black hole lies behind the turned lip of the hexagonal head.
    if (kind==20.) {
      base*=local.z>65.5?.085:.48;
      contact=.52;
    } else {
      float bevel=smoothstep(8.,11.,fastener)-smoothstep(5.,7.,fastener);
      n=normalize(n+vec3((st-.5)*bevel,0.));
      base+=.19*score(fastener-8.6,.67);
    }
  } else if (r>295. && r<320.) {
    float head=length(vec2(r-310.,turn*121.74));
    if (kind==21. && local.z>59.8) {
      base*=.08+.92*smoothstep(2.1,3.4,head);
      base+=.22*score(head-5.6,.63);
    } else contact=.32+.68*smoothstep(8.,16.,head);
  }
  return contact;
}

// The plate pinching the ribbon, with a folded return and two socket
// heads. Its face has its own brushed finish across the strip.
void claspFinish(vec2 p,inout vec3 base,inout vec3 n) {
  vec2 q=p-vec2(${clasp[0]}.,${clasp[1]-30}.);
  float bolt=length(vec2(abs(q.x)-14.,q.y));
  if (kind==26.) {
    float edge=min(26.-abs(q.x),21.5-abs(q.y));
    n=normalize(n+vec3(q*.033,0.)*(1.-smoothstep(0.,3.,edge)));
    float lip=score(q.y-16.,.8)+score(q.y+16.,.8);
    base*=.71+.29*smoothstep(6.,10.,bolt);
    base*=1.-.51*lip;
    base+=.23*score(edge-2.,.64);
  } else if (kind==21.) {
    base*=.11+.89*smoothstep(2.,3.,bolt);
    base+=.24*score(bolt-4.,.56);
    n=normalize(n+vec3((st-.5)*1.15,0.));
  } else if (kind==20.) {
    float edge=min(33.-abs(q.x),29.5-abs(q.y));
    base*=.32+.4*smoothstep(2.,7.,edge);
    base+=.17*score(edge-1.,.8);
  }
}

// A broad satin reflection along the tool's cut and a tighter highlight
// on the polished edges. Each lamp is a fixed point inside the cabinet.
vec3 cabinetLamp(vec3 source,vec3 colour,vec3 n,vec3 tangent,float polish,float turned,float grain,vec3 base) {
  vec3 delta=source-mounted;
  vec3 light=normalize(delta), view=normalize(toEye);
  float power=1./(1.+dot(delta,delta)*.0000055);
  if (kind==23. || kind==24.) power*=cageLight(delta);
  vec3 halfWay=normalize(light+view);
  float spec=clamp(dot(halfWay,n),0.,1.);
  float along=abs(dot(tangent,halfWay));
  float flash=pow(spec,116.)+.26*pow(spec,19.);
  float lathe=exp2(-along*along*35.)*pow(spec,5.)*(.46+.9*grain);
  float skin=pow(1.-clamp(dot(view,n),0.,1.),4.);
  return power*colour*(base*(.08+.92*max(0.,dot(n,light)))
    +polish*(.8+.28*grain)*flash+.61*turned*lathe+.18*skin);
}

vec3 finishedVent(vec3 base,float brush,float gloss,float turned,vec3 led,float fail) {
  vec3 n=normalize(cabinetNormal), view=normalize(toEye);
  vec2 p=local.xy;
  float r=length(p), a=atan(p.y,p.x+.0001);
  vec2 radial=mounted.xy/max(.01,r);
  vec3 tangent=vec3(-radial.y,radial.x,0.);
  // The rough substrate is sampled only on its own part. The pipework
  // texture belongs exclusively to the wall behind the ventilator.
  vec2 tex=kind==28.?st*vec2(180.,16.):p;
  float pixel=max(.01,.7*length(fwidth(tex)));
  vec2 pits=grit(tex*.76,pixel*.76);
  float wear=textureLod(alloy,tex*.0027,5.7).g+.39*grit(tex*.093,pixel*.093).x;
  float grain=.32*pits.x+.19*pits.y;
  float contact=1.;
  vec3 accents=vec3(0.);
  if (kind==29.) {
    float edge=length(max(abs(vec2(abs(p.x)-629.,p.y))-vec2(114.,495.),vec2(0.)));
    contact=(.20+.80*smoothstep(0.,52.,edge))*(.19+.81*smoothstep(485.,555.,r));
    // Low relief on the exposed pipe runs.
    vec2 uv=p*.00091+.46, pixel=1./vec2(textureSize(plate,0));
    vec2 high=vec2(texture(plate,uv+vec2(pixel.x,0.)).g,texture(plate,uv+vec2(0.,pixel.y)).g);
    n=normalize(n-vec3((high-texture(plate,uv).gg)*1.8,0.));
    gloss=.12;
  } else if (local.z>69. && kind!=28.) {
    claspFinish(p,base,n);
  } else if (kind==23.) {
    // Brushed along each twisted blade, a rolled edge front and back.
    float border=min(st.y,1.-st.y);
    n=normalize(n+(.42-.84*st.y)*tangent*(1.-smoothstep(.0,.055,border)));
    vec2 stroke=st*vec2(6.,94.);
    float tool=grit(stroke,length(fwidth(stroke))).r;
    base*=.87+.24*brush+.23*tool;
    base+=vec3(.22,.24,.27)*score(border-.031,.005);
    contact=(.42+.58*smoothstep(.0,.15,st.x))*(.58+.42*smoothstep(0.,.095,1.-st.x));
    tangent=vec3(radial,0.);
    turned=.31;
    gloss=.59;
  } else if (kind==27. && r<300.) {
    // Round the otherwise flat front of each wire. The radial struts
    // sit in front and catch both lamps where they hold the rings.
    float ring=mod(r-102.+23.,46.)-23.;
    if (abs(ring)<2.1 && abs(local.z-62.)<.05) n=normalize(n+vec3(radial*ring*.49,0.));
    base*=1.26;
    gloss=.76;
  } else if (r>295. && r<486. && local.z<68.) {
    contact=bezel(r,a,wear,base,n);
    turned=max(turned,kind==21.?.87:.16);
    // Arcs left by the tool under the dull finish of the casing.
    vec2 cut=vec2(a*16.,r*.84);
    float tool=grit(cut,pixel*.84).r;
    base*=1.+.28*tool+.46*(wear-.5);
    n=normalize(n+vec3(radial*(.12*tool+.075*brush),0.));
    if (kind==20. && r>=393. && r<=411.) {
      float segment=smoothstep(.17,.30,abs(cos(a*48.)));
      float socket=1.-smoothstep(.19,.25,abs(st.y-.5));
      float diodes=.73+.37*pow(abs(cos(a*48.)),3.);
      accents+=led*segment*diodes*socket*smoothstep(.72,.76,abs(sin(a)));
    }
  } else if (r>486.) {
    float end=abs(abs(p.x)-629.);
    if (kind==27.) {
      float rim=1.-smoothstep(.0,.25,min(st.y,1.-st.y));
      n=normalize(n+vec3(0.,rim*sign(st.y-.5)*.91,0.));
      base*=.84+.16*st.y;
      base+=.15*score(st.y-.09,.05);
      gloss=.67;
    }
    float slot=abs(mod(p.y+22.,44.)-22.);
    float pin=length(vec2(abs(end-91.),abs(p.y)-471.));
    if (kind==21.) {
      float rim=min(114.-end,495.-abs(p.y));
      base*=.12+.88*smoothstep(3.,4.6,pin);
      base+=.24*score(pin-6.8,.85)+.15*score(rim-2.6,.88);
      contact=.83;
      gloss=.55;
    } else {
      contact=(1.-.56*smoothstep(73.,96.,end))*(.43+.57*smoothstep(17.,48.,local.z));
      if (kind==20.) contact*=.37+.4*smoothstep(3.,14.,slot);
    }
  } else if (kind==18.) {
    float ticks=score(abs(mod(a*32./6.2831853+.5,1.)-.5),.074);
    base*=1.-.74*ticks*smoothstep(40.,46.,r);
    base*=.38+.62*smoothstep(0.,4.,abs(r-35.));
    base+=.20*score(r-28.,.58);
  } else if (kind==28.) {
    float hem=score(abs(st.y)-.86,.038);
    float ribs=sin(st.y*41.)*(1.-smoothstep(.037,.074,fwidth(st.y)));
    base*=1.-.54*hem;
    base*=.83+.24*wear+.26*grain+.07*ribs;
    base*=.55+.45*smoothstep(.0,.09,st.x);
    base+=vec3(.45,.31,.16)*(1.-smoothstep(0.,.16,1.-abs(st.y)));
    n=dot(view,n)<0.?-n:n;
    gloss=.13;
  }
  // Film of dust on the brush marks gathers near the recesses.
  base*=.85+.27*wear+.79*grain;
  n=normalize(n+.13*grain*tangent+.095*(brush-.5)*vec3(radial,0.));
  vec3 left=cabinetLamp(vec3(-397.,-312.,300.),vec3(.65,1.47,2.14),n,tangent,gloss,turned,brush,base);
  vec3 right=cabinetLamp(vec3(474.,-149.,211.),vec3(3.12,1.25,.37),n,tangent,gloss,turned,brush,base);
  vec3 rgb=base*(vec3(.23,.265,.35)+.11*max(0.,-n.y))+left+right;
  if (kind==19.) {
    float ridge=smoothstep(274.,290.,r)*max(0.,n.z);
    rgb=(rgb+.08*max(0.,n.z))*(1.-ridge*.66)*exp(min(0.,local.z)*.0053);
  }
  if (kind==22.) rgb=led*(.74+.58*score(r-35.5,1.65));
  rgb*=contact;
  rgb+=vec3(1.,.37,.06)*fail*exp(-length(mounted.xy-vec2(163.,-272.))*.0045)*.28;
  rgb+=led*(.27*exp(-abs(r-402.)*.055)*smoothstep(.69,.79,abs(sin(a)))+.38*exp(-abs(r-35.)*.054)*(kind==19.?0.:.48));
  return rgb+accents;
}
#endif
`;
