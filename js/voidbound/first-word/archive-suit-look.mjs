// What the new suit looks like at every point, as GLSL: white cloth with seams, webbing, metal, rubber and paint, the light they throw back, and what they mirror. archive-suit-dress.mjs puts it into a material of three.js.
import { real } from './glass-measures.mjs';

/** What wears a small piece of cloth, webbing, metal or rubber, from the picture of tools/tiles.py: the slopes to the right and downwards, how light it is and how deep. LAYER is 0 to 4 in the order that is told there. */
const tile = `
vec4 tileOf(int layer,vec2 at) { return texture(tiles,vec3(at,float(layer))); }
// Leather (0), used metal (1) and soil (2) of the common library, and how steep its slopes are at most.
vec4 stuffOf(int layer,vec2 at) { return texture(stuff,vec3(at,float(layer))); }
vec2 slopesOf(vec2 taken) { vec2 s=2.*taken-1.; return s/sqrt(max(1.-dot(s,s),.08)); }`;

/** So many pieces of cloth of 20 mm go around a part, a whole number, so that it closes, and so long is the part. */
const pieces = { TORSO:[51, .300], CAP:[23, .120], ARM:[18, .460], LEG:[24, .720], WAIST:[46, .400] };
/** A glove: thin white cloth, moulded tips of gray-blue rubber, and pads of worn gray leather on the inside of the hand. */
const glove = `
  #ifdef FINGER
    float finger_=floor(vLocal.z+.5), low_=floor(min(vSteps,4.)); vec4 fallen=mix(texture(folds,vec3(vSheet,6.*finger_+low_)),texture(folds,vec3(vSheet,6.*finger_+low_+1.)),vSteps-low_), sewn=texture(seams,vec3(vSheet,finger_)); vec2 on=vSheet*vec2(4.,5.); float flat_=1.;
  #else
    vec4 fallen=vec4(.5,.5,0.,1.), sewn=texture(seams,vec3(vSheet,vOwn.y > 0. ? 0. : 1.)); vec2 on=vSheet*vec2(6.,8.); float flat_=smoothstep(.12,.45,abs(vOwn.y));
  #endif
  vec4 hide=stuffOf(0,on*vec2(.35,.35));
  // Rubber and leather stand in the upper half of the last number, leather below, and dust in the lower half.
  float rubber_=smoothstep(.46,.56,sewn.a)*flat_, leather_=rubber_*(1.-smoothstep(.635,.665,sewn.a)); vec4 woven_=tileOf(0,on), grain=tileOf(3,on*1.6), crushed=tileOf(4,on/3.);
  vec2 bumps=slopesOf(fallen.rg)*.8*(1.-rubber_)+slopesOf(crushed.gr)*.95*(1.-rubber_)+slopesOf(sewn.rg)*mix(.72,1.,rubber_)*flat_+mix(slopesOf(woven_.gr)*.42,slopesOf(grain.gr)*.40,rubber_);
  woven=1.-rubber_; matt=mix(.95,.66,rubber_); open_=vOpen*mix(1.,fallen.a,.92*(1.-rubber_))*mix(.72+.38*woven_.a,.90,rubber_);
  colour=mix(vec3(.565,.538,.485)*(.84+.32*woven_.b),mix(vec3(.092,.106,.124)*(.62+.80*grain.b),vec3(.52,.505,.475)*hide.b,leather_),rubber_); bumps+=(2.*hide.gr-1.)*.95*leather_; matt=mix(matt,.78-.20*smoothstep(.45,.65,hide.b),leather_); colour=mix(colour,vec3(.50,.485,.45),.75*sewn.b*(1.-rubber_));
  colour=mix(colour,dust,clamp(1.9*sewn.a+.55*(1.-fallen.a)+.12,0.,.85)*(1.-rubber_)*(.55+.75*(1.-woven_.a))*.62);`;
/** The strip with the name on the left of the chest and the patch of the ship on the right one, both of thread, see tools/badges.py: their middles on the chest, in metres. */
const embroidered = `
  #ifdef TORSO
    // Whoever stands before the suit reads them from left to right, and that is to the left hand of its owner.
    vec2 name_=vec2(-.048,.412)-vLocal.xy, ship_=vec2(.0485,.395)-vLocal.xy; bool onName=abs(name_.x) < .0199 && abs(name_.y) < .0064, onShip=length(ship_) < .0188;
    if (vLocal.z > 0. && (onName || onShip)) {
      vec2 at=(onName ? vec2(20.,7.5+20.*person)+name_*1000. : vec2(60.,20.)+ship_*1000.)/vec2(80.,40.); at.y=1.-at.y; vec4 sewnOn=texture(badges,at);
      float right_=texture(badges,at+vec2(.003,0.)).b-texture(badges,at-vec2(.003,0.)).b, over_=texture(badges,at+vec2(0.,.006)).b-texture(badges,at-vec2(0.,.006)).b;
      colour=mix(vec3(.020,.028,.050),vec3(.62,.60,.55),sewnOn.r); colour=mix(colour,vec3(.60,.37,.10)*(.35+.9*sewnOn.r),sewnOn.g); bumps=slopesOf(fallen.rg)+vec2(over_,-right_)*.55; matt=.72; open_=vOpen*fallen.a;
    }
  #endif`;
const cloth = `
  vec4 fallen=mix(texture(folds,vec3(vSheet,floor(min(vSteps,4.)))),texture(folds,vec3(vSheet,floor(min(vSteps,4.))+1.)),vSteps-floor(min(vSteps,4.)));
  #ifdef TORSO
    fallen=texture(folds,vec3(vSheet,0.));
  #endif
  vec4 sewn=texture(seams,vSheet), woven_=tileOf(0,vSheet*vec2(pieces.x,pieces.y/.020));
  vec4 crushed=tileOf(4,vSheet*vec2(pieces.x/6.,pieces.y/.120));
  // In the pictures the first slope goes along the rows and the second one around.
  vec2 bumps=slopesOf(fallen.rg)+slopesOf(sewn.rg)*1.15+slopesOf(woven_.gr)*.50*(1.-.55*sewn.b)+slopesOf(crushed.gr)*(.45+.11*vSteps);
  open_=vOpen*mix(1.,fallen.a,.92)*(.72+.38*woven_.a); woven=1.; matt=.95;
  // Where a fold stands out it has been rubbed pale, and no piece of cloth is quite as white as the next one.
  float shade_=(.84+.32*woven_.b)*(.95+.07*smoothstep(.25,.65,fallen.b)+.06*(crushed.b-.5)); colour=vec3(.595,.565,.508)*shade_;
  // The band in the colour of its owner is a tape that is sewn on, of the same weave.
  float inBand=0.;
  #ifdef TORSO
    inBand=line(vLocal.y,.3603,.3777)*step(.1235+.16*max(vLocal.y-.30,0.),abs(vLocal.x))*step(-.01,vLocal.z);
  #endif
  #ifdef ARM
    inBand=line(vLocal.x,.0953,.1187);
  #endif
  #ifdef LEG
    inBand=line(vLocal.x,.1513,.1827);
  #endif
  colour=mix(colour,owner*1.35*shade_,inBand);
  // The thread is stronger than the cloth and a little darker, because it stays gray where hands have touched it.
  colour=mix(colour,vec3(.50,.485,.45)*(.7+.5*woven_.a),.75*sewn.b);
  // What years leave: stains, and ways where something has rubbed.
  vec4 years=stuffOf(2,vSheet*vec2(floor(pieces.x*.04+.5),pieces.y/.5)+owner.xz); colour*=mix(vec3(1.),vec3(.70,.67,.61),.62*years.b); colour*=1.+.07*years.a;
  // What has stayed of the dust of this moon sits deep in the weave and beside the seams.
  float gray=clamp(sewn.a*1.05-.10,0.,.8)*(.55+.75*(1.-woven_.a)); colour=mix(colour,dust,gray*.52);`;

/** The hard parts: what each is made of when it is new, and what lies bare where it sticks out and is rubbed. */
const hard = `
  vec3 flat_=abs(vOwn); bool webbed=is(ofWebbing) || is(ofElastic); vec2 on=(webbed || is(ofCover)) && dot(vSheet,vSheet) > 0. ? vSheet.yx : flat_.y > .7 ? vLocal.xz : flat_.x > .7 ? vLocal.zy : vLocal.xy; vec2 bumps=vec2(0.); open_=vOpen; woven=0.;
  vec4 used=tileOf(2,on/.040+.13*vKind); float rubbed=smoothstep(.55,1.05,vEdge*(.75+.45*used.a)), scratch=smoothstep(.62,.95,used.b); vec3 bare=vec3(.56,.545,.515);
  vec4 alloy=stuffOf(1,on/.080+.13*vKind); float chipped=(1.-smoothstep(.25,.55,alloy.b));
  if (is(ofDark) || is(ofBuckle)) { colour=is(ofDark) ? vec3(.088,.082,.076) : vec3(.118,.113,.106); metal=.72; matt=.50+.10*(used.a-.5); float shown_=max(max(rubbed*.85,scratch*.30),.8*chipped); colour=mix(colour*(1.-.30*alloy.a),bare,shown_); matt+=.14*alloy.a; metal=mix(metal,1.,shown_); bumps=slopesOf(used.gr)*.7; }
  else if (is(ofSteel)) { colour=vec3(.50,.49,.47)*(.88+.24*used.b); metal=1.; matt=.34+.14*used.a; }
  else if (is(ofWorn)) { colour=vec3(.235,.228,.215)*(.85+.3*used.b); metal=.85; matt=.40+.12*used.a; colour=mix(colour,bare,.7*rubbed); }
  else if (is(ofBox)) { colour=vec3(.128,.122,.112)*(.90+.18*used.a); metal=0.; matt=.56; float shown_=max(max(smoothstep(.72,1.,rubbed)*.8,.35*scratch*step(.5,used.a)),.8*chipped); colour*=1.-.25*alloy.a; colour=mix(colour,bare,shown_); metal=.9*shown_; bumps=slopesOf(tileOf(3,on/.007).gr)*.10; }
  else if (is(ofPanel) || is(ofGlass) || is(ofDial)) {
    vec4 told=texture(labels,vec2(vLocal.x/.134+.5,(vLocal.y-.272)/.082+.5));
    if (is(ofPanel)) { colour=vec3(.050,.049,.048)*(.9+.3*used.b); matt=.60; colour=mix(colour,vec3(.62,.60,.55),told.r*smoothstep(.1,.35,used.a+.25)*step(.9,vOwn.z)); }
    if (is(ofGlass)) { colour=vec3(.004); matt=.10; shines=vec3(.10,.42,.36)*told.b*screen; }
    if (is(ofDial)) { colour=mix(vec3(.58,.565,.52),vec3(.02),told.g); matt=.55; }
  }
  else if (is(ofRubber) || is(ofHose)) { vec4 grain=tileOf(3,is(ofHose) ? on/.010 : on/.012); colour=(is(ofHose) ? vec3(.105,.098,.088) : vec3(.040,.039,.038))*(.75+.5*grain.b); matt=.78; bumps=slopesOf(grain.gr)*.35; }
  else if (webbed) { vec4 band=tileOf(1,on/.016); colour=(is(ofElastic) ? vec3(.055,.052,.048) : vec3(.158,.142,.118))*(.45+1.1*band.b); matt=.90; bumps=slopesOf(band.rg).yx*.9; open_*=.55+.55*band.a; woven=.6; colour=mix(colour,dust*.8,.22*(1.-band.a)); }
  else if (is(ofCover)) { vec4 woven_=tileOf(0,vSheet/.020); colour=vec3(.565,.538,.485)*(.84+.32*woven_.b); matt=.95; woven=1.; open_*=.72+.38*woven_.a; bumps=slopesOf(woven_.gr)*.5+slopesOf(tileOf(4,vSheet/.120).gr)*.7; colour=mix(colour,dust,.30*(1.-woven_.a)); }
  else if (is(ofPiping)) { colour=vec3(.33,.32,.295); matt=.9; woven=.6; }
  else if (is(ofPad) || is(ofSole)) { vec4 grain=tileOf(3,(is(ofPad) ? vSheet : on)/.012); colour=(is(ofPad) ? vec3(.072,.070,.068) : vec3(.050,.049,.048))*(.70+.6*grain.b)*(1.+.9*rubbed); matt=.80; bumps=slopesOf(grain.gr)*.45; }
  else if (is(ofMirror)) { colour=vec3(.80,.81,.80); metal=1.; matt=.07; }
  else if (is(ofThread)) { colour=vec3(.44,.42,.38); matt=.9; woven=.6; }
  else if (is(ofCollar)) { colour=mix(vec3(.36,.045,.035),vec3(.040,.095,.26),step(.5,vEdge)); metal=.75; matt=.36; }
  else if (is(ofButton)) { colour=vec3(.50,.115,.040); matt=.45; }
  else if (is(ofMark)) { colour=vec3(.64,.62,.57); matt=.6; }
  else { colour=is(ofRed) ? vec3(.22,.02,.015) : is(ofAmber) ? vec3(.26,.12,.02) : vec3(.03,.20,.06); matt=.18; shines=is(ofGreen) ? vec3(.04,.55,.12)*screen : vec3(0.); }
  // Dust lies where nothing rubs, in the corners.
  colour=mix(colour,dust*.85,.42*(1.-smoothstep(.25,.62,vOpen))*(1.-metal*.4));`;

export const look = `
uniform highp sampler2DArray tiles, stuff;
#ifdef CLOTH
  uniform highp sampler2DArray folds;
#endif
#ifdef GLOVE
  uniform highp sampler2DArray seams;
#elif defined(CLOTH)
  uniform sampler2D seams, badges; uniform float person; // 0 for her and 1 for him
  const vec2 pieces=vec2(${Object.keys(pieces).map(part => `\n  #ifdef ${part}\n    ${real(pieces[part][0])},${real(pieces[part][1])}\n  #endif`).join('')}
  );
#endif
#ifndef CLOTH
  uniform sampler2D labels;
#endif
uniform float screen; // how bright the display is beside everything else
const vec3 dust=vec3(.205,.212,.222);
${tile}
float line(float x,float from,float to) { float e=max(.0002,.7*fwidth(x)); return smoothstep(from-e,from+e,x)-smoothstep(to-e,to+e,x); }
bool is(float kind) { return abs(vKind-kind) < .5; }
// What a place is made of, and its slopes along the part and around it.
vec2 madeOf(out vec3 colour,out float matt,out float metal,out vec3 shines) {
  metal=0.; matt=.9; shines=vec3(0.);
  #ifdef GLOVE
    ${glove}
  #elif defined(CLOTH)
    ${cloth}
    ${embroidered}
  #else
    ${hard}
  #endif
  return bumps;
}
// The dust of this moon is blue-gray and finer than flour. It fills the weave first, lies thick only here and there, and takes away every shine.
void underDust(inout vec3 colour,inout float matt,inout float metal,inout vec2 bumps) {
  vec3 flat_=abs(vOwn); vec2 on=flat_.y > .7 ? vLocal.xz : flat_.x > .7 ? vLocal.zy : vLocal.xy; vec4 patches=tileOf(2,on/.11), fine=tileOf(3,on/.017); float here=smoothstep(.12,.72,vSoil*(.55+.55*patches.a+.35*fine.b+.25*(1.-vEdge)))*.92;
  colour=mix(colour,dust*(.85+.35*fine.b),here); matt=mix(matt,.97,here); metal*=1.-here; bumps*=1.-.5*here;
}`;
