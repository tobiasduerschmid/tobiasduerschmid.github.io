import { alarmLight, wireEnd } from './bay-light.mjs';
import { noiseShader } from './night-noise.mjs';
import { scratchShader } from './worn-surface.mjs';

// The still part of the engine bay: the painting without Mara, enlarged for
// the size of the film, and the front of the console, which the painting left
// black. It is painted once. The light that changes comes later, so the
// picture keeps the red light of the alarm apart from all other light.
export const gate = [1672,941];
// The camera of the torn cable counts in units of 1600 x 900. One is so many
// pixels of the painting.
export const cabinUnit = [gate[0]/1600,gate[1]/900];
export const baySpace = `
const vec2 gate = vec2(${gate.map(v => v+'.').join(',')});
const vec3 cold = vec3(.22,.74,.86);
const vec3 fire = vec3(1.,.5,.17);
const vec2 tornWire = vec2(${wireEnd.map((v,i) => (v*cabinUnit[i]).toFixed(1)).join(',')});
// How far back the bay lies here, from 0 to 1. The frame of the window and the
// rib beside it stand nearer, and so does the drum on the right.
float distanceAt(vec2 p) {
  float far=mix(.92,.76,smoothstep(1280.,1340.,p.x)*smoothstep(90.,150.,p.y)*(1.-smoothstep(390.,450.,p.y)));
  far=mix(far,.59,smoothstep(1430.,1490.,p.x));
  far=mix(.59,far,smoothstep(-20.,20.,p.x-630.+.26*abs(p.y-250.)));
  return mix(.35,far,smoothstep(-18.,18.,p.x-510.+.3*abs(p.y-180.)));
}
// Light from the deck above. One lamp stands behind the grating, so all edges
// of the shafts run away from one point.
float shafts(vec2 p) {
  vec2 q=p-vec2(441.,-232.);
  float a=q.x/q.y, r=length(q);
  float light=smoothstep(.575,.6,a)*(1.-smoothstep(.735,.775,a));
  light+=.55*smoothstep(.395,.415,a)*(1.-smoothstep(.485,.515,a));
  light+=.3*smoothstep(.335,.345,a)*(1.-smoothstep(.36,.375,a));
  float slats=.96+.16*ripple(vec2(a*84.,3.5))+.11*ripple(vec2(a*230.,9.5));
  return light*slats*smoothstep(290.,345.,r)*exp(-max(0.,r-350.)/330.);
}`;

const roomShader = `#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform vec2 origin;
uniform vec2 unit;
uniform sampler2D chart;
uniform sampler2D matte;
uniform sampler2D steel;
uniform sampler2D stains;
${noiseShader}
${scratchShader}
${alarmLight}
${baySpace}
vec2 onPicture(vec2 at) { return vec2(at.x,gate.y-at.y)/gate; }
vec3 painted(vec2 at) { return texture(chart,onPicture(at)).rgb; }

// SOFT 1 rounds every pixel of the painting away, for things behind the plane
// of focus. 0 keeps their edges and restores what the enlarging takes.
vec3 enlarged(vec2 at,float soft) {
  vec2 q=at-.5, i=floor(q), f=q-i, f2=f*f, f3=f2*f;
  vec2 low=(5.-3.*f-3.*f2+2.*f3)/6., high=1.-low;
  vec2 from=i-.5+(4.-6.*f2+3.*f3)/6./low, to=i+1.5+f3/6./high;
  vec3 rounded=low.y*(low.x*painted(from)+high.x*painted(vec2(to.x,from.y)))
    +high.y*(low.x*painted(vec2(from.x,to.y))+high.x*painted(to));
  vec3 sharp=painted(at);
  return mix(max(vec3(0.),sharp+clamp((sharp-rounded)*1.9,-.06,.09)),rounded,soft);
}

// Worn steel, about -.3 to .3. A second look at the same texture, turned and
// larger, takes over here and there, so that no mark shows up twice in a row.
float worn(vec2 q) {
  vec2 other=mat2(.81,.59,-.59,.81)*q*.71+.37;
  float a=texture(steel,q).g-textureLod(steel,q,5.).g;
  float b=texture(steel,other).g-textureLod(steel,other,5.).g;
  return mix(a,b,smoothstep(-.15,.15,ripple(q*1.3+vec2(3.7,.4))));
}

// Cast covers that people in gloves have carried, leaned on and knocked for
// years: a rough skin, oily patches, and scratches down to the metal.
vec3 covered(vec3 paint,vec2 p) {
  float light=dot(paint,vec3(.3,.5,.2)), lamps=smoothstep(.3,.6,light);
  float skin=.55*cloudy(p*.62,3)+.45*ripple(p*1.7);
  float oily=smoothstep(-.12,.3,cloudy(p*vec2(.021,.027)+4.3,5));
  float bare=scratches(p,vec2(74.,58.),ivec2(64),3,.5,1.1,.7,56.,.42);
  bare=max(bare,.8*scratches(p,vec2(21.,19.),ivec2(97),7,.28,.4,1.6,17.,.36));
  bare*=(1.-lamps)*(.4+.6*smoothstep(-.1,.25,cloudy(p*.05,3)));
  paint*=1.+(1.-lamps)*(.34*skin-.26*oily);
  // The little light of the bay catches on the skin and in every scratch.
  vec3 stray=vec3(.8,1.,1.08)*(1.-lamps)*(.3+min(1.,light*5.));
  return paint+stray*(.03*max(0.,.3+skin-.7*oily)+.13*bare)+.6*bare*paint;
}

// The console top stands in front of the lens. Give it steel that is finer
// than the painting could hold.
vec3 plated(vec3 paint,vec2 p) {
  float light=dot(paint,vec3(.3,.5,.2)), lamps=smoothstep(.3,.6,light);
  float grain=(1.-lamps)*worn(p*vec2(.0021,.0046));
  return paint*(1.+clamp(grain*2.6,-.5,.6))+max(0.,grain)*.055*(.25+light*4.)*vec3(.8,1.,1.1);
}

float plate(vec2 q,vec2 size,float corner) {
  vec2 d=abs(q)-size+corner;
  return length(max(d,0.))+min(max(d.x,d.y),0.)-corner;
}

// A tray with the six breakers of this deck. The fourth has tripped.
const vec2 tray=vec2(1176.,822.);
const float slots=6., tripped=3., spacing=35.;
// The slot at this place and the way across it.
vec2 slotAt(vec2 r) {
  float along=r.x/spacing+.5*slots;
  return vec2(floor(along),(fract(along)-.5)*spacing);
}
const float ofSteel=0., ofTray=1., ofLever=2.;
struct Relief { float height, material; };
Relief breakers(vec2 r) {
  vec2 slot=slotAt(r);
  if (slot.x<0. || slot.x>=slots) return Relief(-9.,ofTray);
  vec2 q=vec2(slot.y,r.y-5.);
  float height=-9.+7.*smoothstep(1.5,-1.5,plate(q,vec2(12.5,23.),3.))-5.*smoothstep(1.,-1.,plate(q,vec2(6.5,17.),2.));
  float lever=plate(vec2(q.x,r.y-(slot.x==tripped ? 15. : -5.)),vec2(5.4,7.6),2.2);
  return Relief(height+11.*smoothstep(2.,-2.5,lever),lever<0. ? ofLever : ofTray);
}
// The front in pixels of height: armoured plates and their screws.
Relief front(vec2 p) {
  float gap=min(min(plate(p-vec2(296.,838.),vec2(280.,84.),10.),plate(p-vec2(806.,838.),vec2(206.,84.),10.)),
    min(plate(p-vec2(1184.,838.),vec2(148.,84.),10.),plate(p-vec2(1510.,838.),vec2(154.,84.),10.)));
  float height=3.4*smoothstep(0.,5.,-gap);
  vec2 s=vec2(abs(fract((p.x+7.)/137.)-.5)*137.-52.,abs(p.y-838.)-68.);
  float screw=length(s);
  height+=1.7*smoothstep(5.2,2.6,screw)-1.1*smoothstep(1.2,.4,abs(s.x+.5*s.y))*step(screw,4.);
  float rim=plate(p-tray,vec2(116.,38.),6.);
  height+=2.2*exp(-pow((rim-3.)/2.4,2.));
  if (rim>1.6) return Relief(height,ofSteel);
  Relief sunk=breakers(p-tray);
  return Relief(mix(sunk.height,height,smoothstep(-1.6,1.6,rim)),sunk.material);
}
float lamp(vec2 q) { return smoothstep(3.4,2.2,length(q))+.13*exp(-length(q)/9.); }
vec3 consoleFront(vec3 paint,vec2 p) {
  const float e=.7;
  Relief here=front(p);
  vec2 slope=vec2(here.height-front(p+vec2(e,0.)).height,here.height-front(p+vec2(0.,e)).height)/e;
  float scratches=worn(p*vec2(.0031,.0067)), stain=texture(stains,p*vec2(.0019,.0011)+.13).r;
  vec3 n=normalize(vec3(slope,1.4)+vec3(0.,1.1*scratches,0.));
  // A strip of light runs under the lip, a hand's breadth in front of it.
  vec3 way=vec3(0.,696.-p.y,34.), l=normalize(way);
  float reach=1./(1.+pow(length(way)/74.,2.));
  // What stands out keeps the light from what lies below it.
  float above=0.;
  for (int i=1;i<5;i++) above=max(above,front(p-vec2(0.,3.4*float(i))).height-here.height-1.6*float(i));
  float open=1.-.8*smoothstep(0.,5.,above);
  float gloss=pow(max(0.,dot(n,normalize(l+vec3(0.,0.,1.)))),here.material==ofLever ? 34. : 16.);
  vec3 paintwork=vec3(.105,.122,.135)*(.62+.7*stain);
  if (here.material==ofTray) paintwork=vec3(.055,.06,.066);
  if (here.material==ofLever) paintwork=vec3(.30,.31,.31);
  paintwork*=1.+2.4*scratches;
  // Paint worn down to bare metal along the edges.
  paintwork=mix(paintwork,vec3(.34,.35,.35),.55*smoothstep(.12,.5,length(n.xy))*smoothstep(.34,.62,stain+.7*scratches));
  float strip=1.15*(.72+.28*smoothstep(1650.,900.,p.x));
  vec3 lit=vec3(.62,.93,1.)*strip*open*(paintwork*(2.1*max(0.,dot(n,l))*reach+.05)+gloss*reach*.17*(1.-.5*stain));
  vec2 r=p-tray, slot=slotAt(r);
  if (slot.x>=0. && slot.x<slots && slot.x!=tripped) lit+=vec3(.11,.27,.18)*lamp(vec2(slot.y,r.y+27.));
  vec2 alarm=r-vec2((tripped+.5-.5*slots)*spacing,-27.);
  lit+=lampRed*(1.8*lamp(alarm)+.06*exp(-length(alarm-vec2(0.,31.))/20.));
  // The painting still says where red light falls on it.
  float glow=max(0.,paint.r-1.3*max(paint.g,paint.b)-.006);
  return lit+vec3(1.25,.1,.07)*glow*(1.+1.5*scratches);
}

void main() {
  vec2 p=origin+vec2(gl_FragCoord.x,-gl_FragCoord.y)*unit;
  vec2 mask=texture(matte,onPicture(p)).rg;
  vec3 paint=enlarged(p,(1.-mask.r)*smoothstep(.3,.62,distanceAt(p)));
  if (mask.r>0. && p.y>430. && p.y<709.) paint=mix(paint,p.y>640. ? plated(paint,p) : covered(paint,p),mask.r);
  if (p.y>702.) paint=mix(paint,consoleFront(enlarged(p,1.),p),smoothstep(703.,709.,p.y));
  // Two colours of light fell on this room. Take them apart, and the lamps can
  // breathe without touching the other.
  float lamps=max(0.,paint.r-1.25*max(paint.g,paint.b)-.004);
  vec3 still=max(vec3(0.),paint-lamps*lampRed);
  // A dark room is dim, not empty.
  still=1.12*pow(still,vec3(.86));
  // The shafts themselves, in the dust that is always there.
  still+=cold*shafts(p)*.06*(1.-mask.r)*(1.-mask.g);
  color=sqrt(vec4(still,lamps))+dither(gl_FragCoord.xy);
}`;

// The lamps that were painted: two ends, how far their light carries, and the
// delay with which the breath of the alarm reaches them.
const lamps = [
  [64,80,48,114,70,.62],[12,340,3,398,90,.66],[552,226,543,256,60,.34],[497,415,487,452,60,.4],
  [702,340,728,339,50,.1],[862,345,903,323,54,.06],[1294,91,1337,82,70,.12],[1386,157,1413,151,70,.16],
  [1502,43,1538,113,170,.26],[1575,479,1609,476,90,.3],[1628,395,1660,391,70,.3],[100,583,115,582,50,.6],
  [1181,795,1184,795,40,.7],
];

// What the light and the air need to know at each place, as four small maps:
// the delay of the alarm, its glow in the air, the distance and the shafts.
const lightShader = `#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform vec2 origin;
uniform vec2 unit;
${noiseShader}
${baySpace}
float beside(vec2 p,vec2 a,vec2 b) {
  vec2 d=b-a;
  return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.));
}
// AWAY is the distance of a lamp in parts of its reach.
void shine(float away,float late,inout float glow,inout float delay,inout float share) {
  glow+=exp(-away);
  float near=1./(1.+8.*away*away*away);
  delay+=near*late;
  share+=near;
}
void main() {
  vec2 p=origin+vec2(gl_FragCoord.x,-gl_FragCoord.y)*unit;
  float glow=0., delay=0., share=.0001;
  // Each lamp has a line of its own. Read from an array in a loop they took
  // Firefox more than a second to compile, just when Mara began to speak.
${lamps.map(([x,y,toX,toY,reach,late]) =>
    `  shine(beside(p,vec2(${x}.,${y}.),vec2(${toX}.,${toY}.))/${reach}.,${late},glow,delay,share);`).join('\n')}
  color=vec4(delay/share,.5*glow,distanceAt(p),.6*shafts(p))+dither(gl_FragCoord.xy);
}`;

// A painter for painted-plates.mjs. IMAGES names the pictures that a shader
// reads besides the painting.
export function bayPainter(gl,compile,shader,images = () => ({})) {
  const background=compile(gl,shader);
  if (!background) throw new Error('Engine bay program unavailable');
  return { background, bind:textures => Object.entries(images(textures)).forEach(([name,image],i) => {
    gl.activeTexture(gl.TEXTURE1+i);
    gl.bindTexture(gl.TEXTURE_2D,image);
    gl.uniform1i(gl.getUniformLocation(background.program,name),1+i);
  }) };
}
export const roomPainter = (gl,compile,matte) => bayPainter(gl,compile,roomShader,
  textures => ({ matte, steel:textures.get('hull'), stains:textures.get('clouds') }));
export const lightPainter = (gl,compile) => bayPainter(gl,compile,lightShader);
