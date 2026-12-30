import { hangs, lock, wall } from './glass-lock-measures.mjs';
import { real } from './glass-measures.mjs';

// What stands in the glass before Sophia's face, for the shaders of archive-face.mjs. `place` says where she is: 0 at the door in the crater, 1 in the lock, 2 in the hall. The night of the crater and the lock are worked out from where they are, so they
// move as they have to when she or we move. The hall is a picture of all that is around one place in it, see archive-around.mjs, and is shifted by how far somebody is from there.


export const mirrored = `
uniform sampler2D aroundGold, aroundNight; uniform float gold, night, reached, place, bright, padding, shade; uniform vec2 mouthAt; uniform vec4 blinds; uniform vec4 takenAt; uniform vec3 toStar, toBright, stands, lampAt[2], lampLight[2]; uniform vec4 skyLamps[2], spots[2];
float chance(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float soft_(vec2 p) { vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(chance(i),chance(i+vec2(1.,0.)),f.x),mix(chance(i+vec2(0.,1.)),chance(i+1.),f.x),f.y); }

// The first light of the star does not go on. It comes, and REACHED says how far, 0 to 1: first from where the star stands, and last to what lies across from it.
float arrived(vec3 way) { return smoothstep(0.,.5,reached*1.45-.45*(1.-dot(way,toStar))); }
vec3 kept(vec3 c) { return -log(1.-min(c*c,vec3(.988))); }
/** The hall as it stands around her, seen this WAY, and how blurred. */
vec3 hallSeen(vec3 way,float blur) {
  vec3 p=stands-takenAt.xyz; p*=min(1.,.37*takenAt.w/max(length(p),.01)); float b=dot(p,way); way=normalize(p+way*(sqrt(b*b+takenAt.w*takenAt.w-dot(p,p))-b));
  vec2 at=vec2(atan(way.z,way.x)*.15915494+.5,asin(clamp(way.y,-1.,1.))*.31830989+.5);
  return kept(textureLod(aroundGold,at,blur).rgb)*gold*arrived(way)+kept(textureLod(aroundNight,at,blur).rgb)*night;
}
/**
 * How such a visor mirrors the hall: there is a breath of gold on it, so what is bright turns golden in it, and what is dark stays deep blue, but only by night. While the star shines there is gold in all of the gas. The brightest does not run away.
 */
vec3 onGold(vec3 c) { float most=max(c.r,max(c.g,c.b)); c*=mix(mix(vec3(.50,.66,1.15),vec3(1.05,.86,.72),gold),vec3(2.7,1.95,1.0),smoothstep(.10,.75,most)); return c/(1.+.38*max(c.r,max(c.g,c.b))); }
/** The lock: stems and boards of bronze, plates on edge between them, and the two spots where the beams of the lamps end, each a place and how brightly it shines. */
vec3 lockSeen(vec3 w) {
  vec3 p=stands+vec3(0.,${real(hangs)},0.); float a=max(dot(w.xz,w.xz),1e-4), b=dot(p.xz,w.xz), c=dot(p.xz,p.xz)-${real(lock.wide**2)}; vec3 h=p+w*(sqrt(max(b*b-a*c,0.))-b)/a;
  if (h.y < 0.) h=p-w*p.y/w.y;
  float falls=0., bright=0.; for (int i=0;i<2;i++) { vec3 d=h-spots[i].xyz; float far2=dot(d,d); bright+=spots[i].w*exp(-far2*13.); falls+=spots[i].w*.36/(far2+.25); }
  if (h.y < .01) return vec3(.42,.36,.28)*bright+vec3(.010,.009,.008)*falls;
  if (h.y > ${real(lock.high)}) return vec3(.0010,.0022,.0060);
  float n=atan(-h.z,h.x)*${real(lock.stems/2/Math.PI)}, up=(h.y-${real(wall.first)})/${real(wall.row)}, light_=falls+.9*bright, stem=smoothstep(.036,.020,abs(fract(n+.5)-.5)), board=smoothstep(.030,.012,abs(fract(up+.5)-.5));
  vec2 cell=vec2(floor(n*7.),floor(up)); float edge=smoothstep(.17,.05,abs(fract(n*7.)-.5))*step(.22,chance(cell+40.))*(.15+chance(cell+70.));
  return light_*(max(stem,board)*vec3(.36,.22,.095)+edge*vec3(.12,.17,.19));
}
/** The night over the crater, and where her lamp lights the clear floor before her. */
vec3 craterSeen(vec3 w) {
  vec3 sky=mix(vec3(.0050,.0110,.0250),vec3(.0010,.0020,.0055),smoothstep(-.25,.45,w.y)); if (w.y > -.02) return sky;
  vec3 h=stands+w*(-stands.y/w.y); float d=distance(h.xz,lampAt[0].xz); return sky+vec3(.55,.66,.76)*.10/(1.+14.*d*d);
}
/**
 * While somebody passes our lens, the brightest thing behind us, which lies on the way toBright, stands in the glass, large, and wanders across: BLINDS says how far across, how strong it is, and whether it is the star itself. Then it is the shelves in
 * the light of the star that go across it. In every case her face can be seen behind the image. N is where the glass faces. The last number is how much it hides.
 */
vec4 blinding(vec3 n) {
  if (blinds.y < .001) return vec4(0.);
  vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vec2 q=vec2(dot(n,right)-blinds.x*.60,dot(n,up)+.04);
  float ragged=.16*soft_(q*5.+3.)+.08*soft_(q*13.), there_=smoothstep(.62+.42*blinds.y*blinds.y,.30+.26*blinds.y*blinds.y,length(q*vec2(1.,.80))+ragged)*blinds.y;
  if (blinds.z > .5) {
    // The burning shelves and the dark cleft wander across it, as clear as they ever get in this glass, and her face stays behind them.
    float veil=min(.62,blinds.y*blinds.y*1.9*exp(-dot(q,q)*mix(5.,.35,blinds.y*blinds.y)));
    return vec4(hallSeen(reflect(normalize(stands-cameraPosition),n),0.)*1.3*veil,veil);
  }
  vec3 image=hallSeen(normalize(toBright+right*q.x*.8+up*q.y*.8),1.5); float most=max(image.r,max(image.g,image.b));
  // It is so bright that our film keeps only a little of what one could see in it.
  return vec4((image*mix(vec3(1.,1.,1.),vec3(1.34,.96,.54),gold)+most*.30+.12*mix(vec3(.30,.55,1.),vec3(1.,.70,.36),gold))*there_*mix(.46,.80,blinds.w),there_*mix(.30,.50,blinds.w));
}
/** What one sees around her, this WAY. */
vec3 around_(vec3 way,float blur) { return place > 1.5 ? onGold(hallSeen(way,blur)) : place > .5 ? lockSeen(way) : craterSeen(way); }
/** The two lamps themselves in the glass: small round fronts, with a little glow. */
vec3 lampsIn(vec3 at,vec3 way) {
  vec3 sum=vec3(0.); for (int i=0;i<2;i++) { vec3 d=lampAt[i]-at; float far_=length(d), wide=.032/far_, off=length(way-d/far_); sum+=lampLight[i]*(9.*smoothstep(1.25*wide,.75*wide,off)+.35*exp(-off*off/(wide*wide*7.))); }
  // In the lock his lamp shines past her, and its front stands in her visor so bright that it burns.
  if (place > .5 && place < 1.5) sum*=9.;
  // Outside there are two more, high over them.
  if (place < .5) for (int i=0;i<2;i++) { float off=length(way-skyLamps[i].xyz); sum+=vec3(.85,.93,1.)*skyLamps[i].w*(30.*smoothstep(.020,.009,off)+1.4*exp(-off*off/.0022)); }
  return sum;
}
/** Their light on something at a place that faces N. */
vec3 fromLamps(vec3 at,vec3 n) { vec3 sum=vec3(0.); for (int i=0;i<2;i++) { vec3 d=lampAt[i]-at; float far2=dot(d,d); sum+=lampLight[i]*max(dot(n,d)*inversesqrt(far2),0.)/(far2+.02); } return sum; }

// Letters of light, see archive-letters.mjs. On the dust of the glass they lie sharp, on her skin behind it they are softer, and both move together.
#ifdef LETTERS
/** How far the skin stands before the card at a place of the portrait, in metres, see tools/crew_relief.py. WHOSE is 0 for her and 1 for him. */
uniform sampler2D relief; uniform float whose;
float reliefAt(vec2 at_) { return (texture2D(relief,vec2((clamp(at_.x,.002,.998)+whose)*.5,at_.y)).r*270.-60.)*${real(.392/724)}; }
// Here comes lettersOver of archive-letters.mjs, which reads the relief.
/*OVER*/
/** The light on her skin at a place AT of the portrait, which lies in the hall where WORLD is: it goes over the true form of the head and not over a flat picture. */
vec3 onSkin(vec3 world,vec2 at_,vec3 across,vec3 up,vec3 toUs) {
  if (place < 1.5) return vec3(1.);
  float foot=length(fwidth(world))+.0008;
#ifdef LETTERS_OVER
  return lettersOver(world,at_,across,up,toUs,foot);
#else
  return lettersNear(world+toUs*reliefAt(at_),foot);
#endif
}
vec3 onGlass(vec3 at,vec3 n,vec3 star) { return star*max(dot(n,toStar),0.)*max(lettersNear(at,length(fwidth(at)))-1.,0.)*.0022; }
#else
vec3 onSkin(vec3 world,vec2 at_,vec3 across,vec3 up,vec3 toUs) { return vec3(1.); }
vec3 onGlass(vec3 at,vec3 n,vec3 star) { return vec3(0.); }
#endif`;
