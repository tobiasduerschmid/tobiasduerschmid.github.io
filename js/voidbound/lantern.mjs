import { living } from './night-air.mjs';
// Dimensions are relative to the light source, with +y pointing down.
// Keep the light, the glass and the metalwork together as the camera tracks.
export const lantern = [-468,232,108];
const iron=0, steel=1, brass=2, glass=5, vents=-10, knurl=-11;

// A continuous turned profile from the finial to the rolled foot. Each row
// names the finish of the band ending there. Bevels have their own normals.
const profile=[
  [-57,0],[-57,3,brass],[-56,4,brass],[-54,4,iron],
  [-52,13,iron],[-49,17,iron],[-48,17,brass],[-47,13,iron],
  [-42,14,iron],[-40,18,brass],[-39,18,iron],[-39,14,iron],
  [-31,16,vents],[-30,20,brass],[-28,20,iron],[-26,17,iron],
  [-23,20,iron],[-21,22,brass],[-19,22,iron],[-18,16,brass],
  [-6,18,glass],[9,19.5,glass],[16,19,glass],[21,17,glass],
  [22,22,brass],[24,23,iron],[26,26,brass],[29,26,iron],
  [30,24,brass],[33,24,iron],[34,25,brass],[36,25,knurl],
  [37,23,iron],[45,25,iron],[49,28,iron],[55,29,iron],
  [56,30,brass],[58,31,iron],[60,31,iron],[61,30,brass],[64,30,iron],
];

function body({point,quad,indices}) {
  const [x,y,z]=lantern;
  const sides=48;
  const tip=point([x,y+profile[0][0],z],[0,-1,0],brass);
  for (let i=1;i<profile.length;i++) {
    const [a,r]=profile[i-1], [b,s,material]=profile[i];
    let previous;
    for (let j=0;j<=sides;j++) {
      const u=j/sides, c=Math.cos(2*Math.PI*u), d=Math.sin(2*Math.PI*u);
      const n=[(b-a)*c,r-s,(b-a)*d];
      const start=r ? point([x+r*c,y+a,z+r*d],n,material,u,0) : tip;
      const end=point([x+s*c,y+b,z+s*d],n,material,u,1);
      if (previous) {
        if (r) quad(previous.start,start,end,previous.end);
        else indices.push(tip,end,previous.end);
      }
      previous={start,end};
    }
  }
}

export function lamp(mesh) {
  body(mesh);
  const {tube}=mesh;
  // The bail pivots on the two side posts. The wire guard wraps around the
  // chimney with its crossing below the flame, clear of the optical axis.
  const [x,y,z]=lantern;
  const at=(u,h,w=0)=>[x+.96*u+.28*w,y+h,z-.28*u+.96*w];
  for (const sign of [-1,1]) {
    const side=(u,h,w)=>at(sign*u,h,w);
    tube(side(16,-28),side(22,-30),3,iron);
    tube(side(22,-30),side(27,19),2.8,iron);
    tube(side(27,19),side(20,28),2.8,iron);
    tube(side(22,-31,-4),side(22,-31,4),4.1,iron);
    tube(side(22,-31,3),side(22,-31,5),2.8,brass);
    tube(side(22,-31,4),side(22,-31,5.5),1.3,steel,6);
    tube(side(23,-21),side(23.5,-16),3.4,brass);
    tube(side(26,13),side(26.5,18),3.4,brass);
    const guard=t=>side(23*Math.cos(Math.PI*t),-18+44*t,(22+sign)*Math.sin(Math.PI*t));
    for (let i=0;i<12;i++) tube(guard(i/12),guard((i+1)/12),.94,steel,8);
  }
  // Two bends in the carrying bail leave a straight run for the handgrip.
  for (const sign of [-1,1]) {
    const bend=t=>at(sign*(11+11*Math.cos(t)),-55-20*Math.sin(t));
    tube(at(sign*22,-31),bend(0),1.5,steel);
    for (let i=0;i<10;i++) tube(bend(i*Math.PI/20),bend((i+1)*Math.PI/20),1.5,steel,10);
    tube(at(sign*12,-75),at(sign*9,-75),2.8,brass);
  }
  tube(at(-9,-75),at(9,-75),3,iron);
  const eye=t=>at(3.7*Math.cos(t),-55-7.5*Math.sin(t));
  for (let i=0;i<12;i++) tube(eye(i*Math.PI/12),eye((i+1)*Math.PI/12),1,brass,8);
  // Angled refill neck, threaded cap and raised lid.
  const neck=d=>at(-16-.69*d,48-.58*d,9+.44*d);
  tube(neck(0),neck(12),5,iron);
  tube(neck(10),neck(15),6.5,knurl,24);
  tube(neck(15),neck(16),6.5,brass,24,5.5);
  tube(neck(16),neck(17),3.8,iron,12);
}

// Points of a pixel, in sixteenths from its centre. No two share a row or
// a column.
const glances=[[-2,-6],[6,-2],[-6,2],[2,6]];
const part=(1/Math.sqrt(glances.length)).toFixed(3);

export const lanternShader = `
// A reflected strip of light gets wider and dimmer when it is narrower
// than one pixel. This keeps glints on the bail stable during the dolly.
// PART is how much of the pixel one look has to cover.
float stripLight(float x,float width,float part) {
  float footprint=sqrt(width*width+sq(.4*part*fwidth(x)));
  return width/footprint*exp2(-sq(x/footprint));
}
float stripLight(float x,float width) { return stripLight(x,width,1.); }

vec3 chimney(vec3 p,vec3 v,vec3 r,float edge,float grain) {
  // Closest point on this view ray to the vertical wick. Integrate the
  // luminous core in that plane so it stays centred *inside* the glass.
  vec2 axis=normalize(v.xz);
  float x=dot(p.xz,vec2(axis.y,-axis.x));
  float y=p.y-v.y*dot(p.xz,v.xz)/dot(v.xz,v.xz);
  float t=clamp((12.-y)/25.,0.,1.);
  float bend=t*t*${living(air => `(1.7*sin(5.7*${air})+.9*sin(9.4*${air}+.6))`)};
  float width=1.2+5.*(1.-t)*smoothstep(-.04,.24,t);
  float plume=stripLight(x-bend,width)*smoothstep(-15.,-8.,y)*(1.-smoothstep(8.,12.,y));
  float halo=win(vec2(x/12.,y/17.));
  float flare=win(vec2(x/5.,(y-4.)/8.));
  vec3 fire=vec3(.27,.079,.01)+vec3(.94,.53,.051)*halo
            +vec3(1.3,.96,.66)*plume+vec3(.4,.35,.55)*flare;
  // Intersect the ray with the cylindrical burner. The back rim lies
  // behind the wick, while its polished front lip rises in front of it.
  float halfHeight=-v.y/length(v.xz)*sqrt(max(0.,100.-x*x));
  float h=y-15.;
  float aa=max(.35,.58*fwidth(x));
  float burner=smoothstep(-aa,aa,h+halfHeight)*(1.-smoothstep(10.-aa,10.+aa,abs(x)));
  vec3 cup=vec3(.22,.066,.014)+vec3(.42,.204,.027)*stripLight(abs(x)-7.,1.);
  cup+=vec3(.93,.54,.138)*stripLight(h-halfHeight,.77);
  cup+=vec3(.5,.28,.074)*smoothstep(-aa,aa,halfHeight-h);
  float wick=smoothstep(10.4,11.7,y)*(1.-smoothstep(1.6,2.8,abs(x)));
  wick*=1.-smoothstep(-aa,aa,h);
  fire=mix(mix(fire,cup,burner),vec3(.29,.069,.013),wick);
  fire+=vec3(1.,.51,.1)*stripLight(abs(x)-13.,1.6)*(.38+.28*halo);
  float streak=stripLight(r.x+.62,.068)+.61*stripLight(r.x-.91,.09);
  vec3 sky=vec3(.62,.81,1.)*(streak*.63+.53*sq(edge));
  float soot=.52+.48*smoothstep(-19.,-7.,y);
#ifdef FILM_DETAIL
  if (filmDetail()>0.) {
    // The chimney is thicker where it rolls into the ferrule.
    // Reflections stretch around the bulge rather than across the flame.
    vec2 wall=vec2(atan(p.x,p.z)*.34,y*.021);
    float film=texture(basalt,wall*vec2(3.,1.)).g-.32;
    float rib=stripLight(abs(x-bend*.33)-15.5+.055*y,.54);
    float foot=stripLight(y-13.+.023*x*x,1.3);
    float shine=stripLight(r.x+.49+.075*film,.026);
    fire*=(1.-.31*sq(edge))*(1.+.16*film);
    fire+=vec3(.94,.52,.18)*(.45*rib+.24*foot)*flame();
    sky+=vec3(.51,.77,1.)*(.39*shine+.25*stripLight(r.y+.15,.1)*sq(edge));
  }
#endif
  return fire*soot*flame()*(.89+.18*grain)+sky;
}

// The marks and the grain of this pixel. One look is enough for them, as
// their own filters already hold the average.
float grain, pits, slots, notches;

vec3 lanternFinish(vec3 p,vec3 n,vec3 v,vec3 r,float edge) {
  float flecks=.81*(grain-.5)+.93*(pits-.32);
  float hot=flame()*exp2(-sq(p.y/35.));
  float underside=max(0.,dot(n,normalize(-p)));
  float rim=stripLight(r.y+.67,.18,${part});
  float line=stripLight(r.x-.83,.115,${part})+.75*stripLight(r.x+.68,.18,${part});
  float glint=highlight(dot(r,normalize(-p)),6.);
  float buff=kind==${brass}. || kind==${knurl}. ? 1. : kind==${steel}. ? .44 : .15;
  vec3 sky=vec3(.33,.56,.9)*(.05+.12*max(0.,-r.y)+.12*rim+.22*sq(edge));
  vec3 gold=vec3(1.,.56,.19);
  vec3 warm=gold*(.15+.37*line+.24*rim+hot*(.18+underside));
  vec3 metal=(warm*buff+sky*(1.-.57*buff))*(1.+flecks);
  metal+=vec3(1.,.68,.31)*(.13*line+.26*edge+1.1*glint+.38*underside)*hot;
  // Warm horizon on the polished edges, cool sky on the enamel above it.
  float glimmer=stripLight(r.x+.89,.09,${part})*stripLight(r.y-.09,.47,${part});
  float polish=stripLight(r.x-.57,.16,${part})*stripLight(r.y+.67,.24,${part});
  metal+=(vec3(1.,.77,.44)*glimmer+vec3(.5,.7,1.)*polish)*(.41+.62*buff);
  if (kind==${vents}.) {
    float open=slots*smoothstep(.04,.24,st.y)*(1.-smoothstep(.78,.96,st.y));
    metal=mix(metal+.11*gold,vec3(.038,.018,.012)+.19*gold*sq(st.y),open);
  }
  if (kind==${knurl}.) metal*=.59+.55*notches;
  return metal;
}

// A wire or a rolled rim turns through half the sky within a pixel or two.
// The light it reflects there is no blurred highlight but the average over
// that turn. Look at several points of the pixel, each with its own normal.
vec3 glance(vec3 p,vec3 slant,vec3 eye) {
  vec3 v=normalize(eye-p);
  vec3 n=normalize(slant);
  // No visible point faces away, as the slope would claim at a silhouette.
  n=normalize(n-min(0.,dot(v,n))*v);
  return lanternFinish(p-lamp,n,v,reflect(-v,n),1.-grazing(dot(v,n),1./${part}));
}

vec3 lanternLight(vec3 eye) {
  vec3 p=local-lamp;
  vec2 uv=p.xy+vec2(.37,.22)*p.z;
  // Work out both the glass and the metal and choose at the end. Inside a
  // branch the slopes that filter the marks and the glints are undefined:
  // the vents melt away and the glass fills with noise.
  grain=texture(alloy,vec2(.23,.32)+uv*vec2(.003,.009)).g;
  pits=texture(basalt,uv*.006).r;
  slots=engraving(15.*st.x,.57);
  notches=engraving(32.*st.x,.43);
  vec3 v=normalize(eye-world), n=normalize(facing);
  vec3 glow=chimney(p,v,reflect(-v,n),1.-grazing(dot(v,n),1.),grain);
  vec3 px=dFdx(world)/16., py=dFdy(world)/16.;
  vec3 nx=dFdx(facing)/16., ny=dFdy(facing)/16.;
  vec3 sum=vec3(0.);
  ${glances.map(([x,y])=>`sum+=glance(world+${x}.*px+${y}.*py,facing+${x}.*nx+${y}.*ny,eye);`).join('\n  ')}
#ifdef FILM_DETAIL
  if (filmDetail()>0.) {
    float brushed=texture(alloy,uv*vec2(.004,.079)).g-.5;
    vec3 reflected=reflect(-v,n);
    float light=stripLight(reflected.x+.8,.044)*stripLight(reflected.y,.6);
    sum*=.95+.35*brushed+.15*(pits-.28);
    sum+=${glances.length}.*vec3(1.,.7,.34)*.27*light*flame();
  }
#endif
  return kind==${glass}. ? glow : sum/${glances.length}.;
}`;
