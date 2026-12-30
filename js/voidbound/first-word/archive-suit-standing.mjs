// Where every point of the new suit stands, as GLSL: the cloth of the chest, of shoulders, arms and legs, and the hard parts on them. archive-suit-frames.mjs says what the frames are, tools/pack.py and archive-suit-nets.mjs what is in a point.
import { frames, suitNumbers } from './archive-suit-kinds.mjs';
import { real, vector } from './glass-measures.mjs';
import { roundness, sleeveRadii } from './glass-suit-sleeves.mjs';
import { limbLength } from './glass-suit-surface.mjs';

/** The steps in which the cloth of a sleeve gets longer than its way, as tools/sleeves.py has made them, and the loose one in which it rests. */
const steps = [.09, .12, .145, .18, .24, .31], atRest = .150;
/** The same for the thin cloth of a finger, as tools/glove.py has made it. */
const fingerSteps = [-.02, .04, .09, .14, .20, .28], fingerAtRest = .070;
/** Which part of a limb and of a shoulder the pictures of their cloth show: from where to where, in metres. */
export const shown = { arm:[.055, .515], leg:[.070, .790], cap:[0, .120] };
/** How high the brightest point of `folds` lies over the body, for the cloth of the chest and for sleeves. */
/** How far down a limb its bearing begins, and how wide the cloth is there. */
export const jointAt = { arm:[.034, .0655], leg:[.078, .0905] };
const highest = { torso:.012, sleeve:.016, finger:.0062 };

/** The step for so much SPARE length, 0 to 5: between two whole numbers lies a mixture of both. And how long the cloth is where a joint pushes it together by a share PUSHED, or pulls it apart where that is below 0: it gives way less and less. */
const stepsOf = (steps, atRest) => `
float stepFor(float spare) {
  ${steps.slice(1).map((to, i) => `if (spare < ${real(to)}) return ${i}.+clamp((spare-(${real(steps[i])}))/${real(to-steps[i])},0.,1.);`).join('\n  ')}
  return ${steps.length-1}.;
}
float spareFor(float pushed) { return ${real(atRest)}+(pushed > 0. ? .17*(1.-exp(-pushed/.26)) : -.045*(1.-exp(pushed/.30))); }`;

/** Wants the attributes of glass-suit-shaders.mjs, `boneAt(i)`, and the uniforms of its `standing`. A point is `surface`, its kind, what carries it, how loosely it hangs and how open it lies, and `moved`, its place in the pictures of the cloth and how much it sticks out. */
export const dressed = `
uniform mat4 frames[${frames}];
uniform vec3 shifts[2], fronts[4];
uniform float twists[2]; // how far each hand is turned against its elbow
uniform vec4 worked, loose; // the dust of the moon in the weave, and what lies on it: on the left and the right leg, on the boots, and on the right hand and sleeve
uniform vec3 bent[4];     // how each limb was bent a moment before: the cloth follows late, see foldsOf
uniform float breath;     // 0 empty, 1 full
uniform vec3 swings[4];   // how far the middles of the left and the right hose, the frame on the back and the tip of the rod on the pack are from their places, in the axes of the chest
uniform float opened, unfastened;
#ifdef CLOTH
uniform highp sampler2DArray folds; // how the cloth of this part has fallen, step by step
#endif
${suitNumbers}
struct Dressed { vec3 at, facing, along, around, local; vec2 sheet; float steps, open; };
#ifdef FINGER
${stepsOf(fingerSteps, fingerAtRest)}
#else
${stepsOf(steps, atRest)}
#endif
// V turned as it takes to bring one way to another one on the shortest way.
vec3 swung(vec3 v,vec3 from,vec3 to) { vec3 w=cross(from,to); return v+cross(w,v)+cross(w,cross(w,v))/max(1.+dot(from,to),.02); }
#ifdef SLEEVE
float highAt(vec2 sheet,float steps) { float low=floor(min(steps,4.)); return ${real(highest.sleeve)}*mix(textureLod(folds,vec3(sheet,low),0.).b,textureLod(folds,vec3(sheet,low+1.),0.).b,steps-low); }
#endif
// The ring at the neck tips, and whatever lies under it gives way.
void underTheRing(inout vec3 at) {
  vec3 up=frames[0][1].xyz; float size=length(up); up/=size; vec3 d=at-frames[0][3].xyz; float high=dot(d,up)/size, wide=length(d-up*dot(d,up))/size;
  at-=up*size*max(0.,high+.0195)*(1.-smoothstep(.120,.142,wide));
}
Dressed onTheChest(vec3 p,vec3 n,float follows) {
  mat4x3 chest=boneAt(1); int side=p.x < 0. ? 0 : 1; vec3 from=vec3(side == 0 ? -.174 : .174,.420,-.006);
  // They breathe: the front of the chest comes forward by a few millimetres, and the straps with it.
  p.z+=.0055*breath*smoothstep(.02,.11,p.z)*smoothstep(.20,.33,p.y)*(1.-smoothstep(.42,.50,p.y)); p.y+=.0020*breath*smoothstep(.30,.44,p.y)*smoothstep(-.12,.02,p.z);
  vec3 at=chest*vec4(p,1.);
  // A shoulder takes the cloth around it along.
  at+=shifts[side]*.62*(1.-smoothstep(.055,.150,length((p-from)*vec3(.6,1.,1.))))*smoothstep(.02,.09,abs(p.x));
  // The collar goes with the ring, the more the higher up. A strap goes as far as the cloth under it, or it would sink into the cloth where the ring dips.
  vec3 above=(frames[0]*vec4(p-vec3(0.,.505,0.),1.)).xyz; float level=p.y-(surface.x == ofWebbing ? .0050*max(n.y,0.) : 0.), rides=follows*smoothstep(.4655,.4860,level); at=mix(at,above,rides);
  underTheRing(at);
  vec3 facing=normalize(mat3(chest)*n), up=normalize(chest[1]-facing*dot(chest[1],facing)+1e-5);
  return Dressed(at,facing,up,cross(up,facing),p,vec2(0.),0.,surface.w);
}
// The hips and the chest are two bones with the same axes. Between them the cloth goes with both.
Dressed onTheHips(vec3 p,vec3 n) {
  mat4x3 low=boneAt(0), high=boneAt(1); float follows=smoothstep(.05,.17,p.y); vec3 at=mix(low*vec4(p,1.),high*vec4(p,1.),follows); mat3 both=mat3(mix(low[0],high[0],follows),mix(low[1],high[1],follows),mix(low[2],high[2],follows)); vec3 facing=normalize(both*n), up=normalize(both[1]); up=normalize(up-facing*dot(up,facing)+1e-5);
  return Dressed(at,facing,up,cross(up,facing),p,vec2(0.),0.,surface.w);
}
#ifdef SLEEVE
Dressed roundTheWaist() {
  Dressed one=onTheHips(position,normal); vec3 leans=normalize(boneAt(1)[1])-normalize(boneAt(0)[1]);
  // Where somebody bows to, the cloth between belt and chest is pushed together.
  float steps=stepFor(spareFor(dot(leans,one.facing)*.125/.085*smoothstep(.075,.10,position.y)*(1.-smoothstep(.17,.20,position.y))*1.3)); one.at+=one.facing*(highAt(moved.xy,steps)-.0025)*build.x; one.sheet=moved.xy; one.steps=steps;
  // The net was made from above to below.
  one.along=-one.along; return one;
}
Dressed fromAHole(int joint) {
  // From the seam at the armhole, or at the hips, to the bearing the cloth goes the way of a bent rod.
  bool leg=joint > 1; int side=joint-(leg ? 2 : 0); float share=moved.x, angle=6.2831853*moved.y; mat4x3 chest=boneAt(leg ? 0 : 1); mat4 arm=frames[1+joint]; Dressed seam_; if (leg) seam_=onTheHips(position,normal); else seam_=onTheChest(position,normal,0.); vec2 ends_=leg ? vec2(${jointAt.leg.map(real)}) : vec2(${jointAt.arm.map(real)}); vec3 leaves=normalize(mat3(chest)*normal), down=normalize(arm[1].xyz), over=normalize(arm[0].xyz)*(side == 0 ? 1. : -1.), front=normalize(arm[2].xyz), out_=cos(angle)*over+sin(angle)*front; float size=build.x;
  vec3 to=arm[3].xyz+(down*ends_.x+out_*ends_.y)*size, way=to-seam_.at; float far=length(way); vec3 begins=leaves*far*1.15, ends=down*far*1.05; float t=share, t2=t*t, t3=t2*t;
  vec3 at=seam_.at*(2.*t3-3.*t2+1.)+begins*(t3-2.*t2+t)+to*(3.*t2-2.*t3)+ends*(t3-t2), along=normalize(seam_.at*(6.*t2-6.*t)+begins*(3.*t2-4.*t+1.)+to*(6.*t-6.*t2)+ends*(3.*t2-2.*t));
  vec3 inside=mix((chest*vec4(leg ? vec3(side == 0 ? -.09 : .09,.02,0.) : vec3(side == 0 ? -.120 : .120,.396,-.006),1.)).xyz,arm[3].xyz+down*.030*size,t), facing=at-inside; facing=normalize(facing-along*dot(facing,along));
  // How long this way is beside the one for which the cloth was cut.
  float long_=far*(1.+.20*(1.-dot(leaves,down))), reaches=long_/(moved.z*size), steps=min(stepFor(spareFor(1.-reaches)),4.2); vec2 sheet=vec2(moved.y,share);
  // Where there is hardly any way left, there is no room for high folds either.
  at+=facing*(highAt(sheet,steps)*clamp(1.7*reaches,.2,1.)-.003)*size;
  return Dressed(at,facing,along,cross(facing,along)*(side == 0 ? -1. : 1.),vec3(share,angle,0.),sheet,steps,1.);
}
#endif
Dressed onALimb(int limb,bool leg) {
  vec3 a=limbs[4*limb], b=limbs[4*limb+1], c=limbs[4*limb+2], wide=leg ? ${vector(sleeveRadii.leg)} : ${vector(sleeveRadii.arm)};
  float upper=length(b-a), lower=length(c-b), share=position.x/(leg ? ${real(limbLength.leg)} : ${real(limbLength.arm)}), at=share*(upper+lower), k=(leg ? ${real(roundness.leg)} : ${real(roundness.arm)})*build.x, t=clamp((at-upper+k)/(2.*k),0.,1.), radius=mix(mix(wide.x,wide.y,smoothstep(0.,.5,share)),wide.z,smoothstep(.5,1.,share));
  vec3 first=(b-a)/upper, second=(c-b)/lower, middle=at < upper-k ? a+first*at : at > upper+k ? b+second*(at-upper) : mix(mix(b-k*first,b,t),mix(b,b+k*second,t),t), along=normalize(mix(first,second,t));
  // The forearm turns between the elbow and the hand.
  float angle=position.y+(leg ? 0. : twists[limb]*clamp((at-upper-.04)/(lower-.08),0.,1.));
  vec3 front=swung(fronts[limb],first,along), side=cross(along,front), facing=cos(angle)*front+sin(angle)*side, around=cos(angle)*side-sin(angle)*front;
  #ifdef SLEEVE
    // Inside of a joint the cloth is pushed together, outside it is pulled apart. A straight limb has no inside, and there both are nothing.
    vec3 inner=bent[limb]; float bends=length(inner), towards=bends > 1e-4 ? dot(swung(inner/bends,first,along)-along*dot(inner/bends,along),facing) : 0.; float near_=(at-upper)/(.080*build.x), steps;
    // Between the joints the cloth lies long and calm, and it is gathered at knee and elbow, and where it ends.
    vec3 gathers=leg ? vec3(position.x-.110,position.x-.418,position.x-.745)/vec3(.045,.095,.055) : vec3(position.x-.075,position.x-.284,position.x-.500)/vec3(.040,.085,.040); float calm=1.-min(1.,dot(exp(-gathers*gathers),vec3(1.)));
    steps=stepFor(spareFor(2.*asin(min(1.,.5*bends))*radius*towards*exp(-near_*near_)/.142)-calm*(leg ? .042 : .014));
    // The pad before the knee and the one behind the elbow hold it down.
    vec2 off=vec2(position.x-(leg ? .418 : .284),(abs(abs(position.y-3.14159265)-(leg ? 3.14159265 : 0.)))*(leg ? .080 : .060))/(leg ? vec2(.084,.075) : vec2(.056,.052)); float under=(1.-smoothstep(.80,1.05,max(abs(off.x),abs(off.y)))); steps*=1.-.85*under;
    // Rings, pads and the lock at its end press it in, so that no fold comes through them.
    float pressed=max(.006*under,leg ? .005*max((1.-smoothstep(.104,.112,position.x)),smoothstep(.680,.700,position.x)) : .0045*max((1.-smoothstep(.060,.068,position.x)),smoothstep(.470,.484,position.x)));
    vec2 sheet=vec2(position.y/6.2831853,(position.x-(leg ? ${real(shown.leg[0])} : ${real(shown.arm[0])}))/(leg ? ${real(shown.leg[1]-shown.leg[0])} : ${real(shown.arm[1]-shown.arm[0])}));
    return Dressed(middle+facing*(radius*build.y+highAt(sheet,steps)-.0035-pressed)*build.x,facing,along,around,vec3(position.x,position.y*radius,radius),sheet,steps,1.);
  #else
    return Dressed(middle+facing*(radius*build.y+position.z)*build.x,normalize(along*normal.x+facing*normal.y+around*normal.z),along,around,vec3(position.x,position.y*radius,position.z),moved.xy,0.,surface.w);
  #endif
}
// A wrist or an ankle bends between two locks: of a part on the hand or the foot of LIMB so much SHARE goes with the forearm or the shin, and the rest with the bone itself. Both have the same origin.
mat4x3 bentWith(int limb,float share) {
  bool leg=limb > 1; mat4x3 own=boneAt(3+limb); vec3 along=normalize(limbs[4*limb+2]-limbs[4*limb+1]), was=normalize(leg ? own[1] : own[2]), is_=leg ? -along : along;
  for (int i=0;i<3;i++) own[i]=mix(own[i],swung(own[i],was,is_),share);
  return own;
}
#ifdef GLOVE
// What a hand does with a place of its glove and a way there, both as they were made. NUMBER is a fingerNumber.
void held(int hand,inout vec3 at,inout vec3 way,float number,float along) { if (number < 0.) bendFinger(at,way,hand,number,along); }
Dressed onAHand(int hand) {
  float side=hand == 0 ? 1. : -1., number=surface.z; mat4x3 bone=bentWith(hand,(1.-smoothstep(-.034,.012,position.z))); vec3 at=position, facing=normal, along=vec3(0.,0.,1.), spare_=position; vec2 sheet=moved.xy; float steps=0.;
  #ifdef FINGER
    int finger=int(floor(-number))-1; float far=3.*moved.z; vec4 bends=fingers[5*hand+finger]; int first=3*finger+(far < 1. ? 0 : 1);
    along=normalize(joints[first+1]-joints[first]); along.x*=side;
    // Every joint pushes the cloth on its inside together and pulls it over its back.
    vec3 off=vec3(far*.043,(far-1.)*(far < 1. ? .043 : .027),(far-2.)*.027)/.0095; steps=stepFor(spareFor(-cos(6.2831853*moved.x)*dot(bends.xyz,exp(-off*off))*.0135/.0168));
    float low=floor(min(steps,4.)), layer=float(6*finger); at+=normal*(${real(highest.finger)}*mix(textureLod(folds,vec3(sheet,layer+low),0.).b,textureLod(folds,vec3(sheet,layer+low+1.),0.).b,steps-low)-.0006); spare_=at;
  #endif
  held(hand,at,facing,number,moved.z); held(hand,spare_,along,number,moved.z);
  facing=normalize(mat3(bone)*facing); along=mat3(bone)*along; along=normalize(along-facing*dot(along,facing)+1e-5*bone[1]);
  #ifdef FINGER
    vec3 around=cross(along,facing)*side; float kept=float(finger);
  #else
    vec3 around=normalize(bone[0]*side-facing*dot(normalize(bone[0]),facing)*side+1e-5*bone[1]); float kept=0.;
  #endif
  return Dressed(bone*vec4(at,1.),facing,along,around,vec3(position.x*side,position.y,kept),sheet,steps,surface.w);
}
#endif
// How much dust sticks to a place of the suit, 0 to 1: most on knees and shins in front, on boots from below, on the right glove and what follows it.
float soiled(Dressed one) {
  int place=int(surface.y); vec4 all=max(.38*worked,loose); vec3 p=position;
  if (place == 10 || place == 11) { float front=.5+.5*cos(p.y); return (place == 10 ? all.x : all.y)*smoothstep(.20,.40,p.x)*mix(.35,1.,front*front)*(1.-.35*smoothstep(.50,.75,p.x)); }
  if (place == 5 || place == 6) return all.z*mix(1.,.45,smoothstep(-.06,.09,p.y));
  if (place == 4) return all.w*mix(1.,.62,smoothstep(-.004,.012,p.y));
  if (place == 9) return all.w*.55*smoothstep(.30,.50,p.x);
  return 0.;
}
Dressed dressed() {
  int place=int(surface.y);
  #ifdef GLOVE
  return onAHand(place-3);
  #endif
  if (place >= 8 && place < 12) return onALimb(place-8,place >= 10);
  #ifdef WAIST
  return roundTheWaist();
  #elif defined(SLEEVE)
  return fromAHole(place < 14 ? place-12 : place-17);
  #endif
  // Of the frame for the plates one sees only one of the two forms.
  if (place == 21 && opened > .5 || place == 22 && opened < .5) return Dressed(boneAt(1)[3],vec3(0.,0.,1.),vec3(0.,1.,0.),vec3(1.,0.,0.),vec3(0.),vec2(0.),0.,1.);
  if (place == 0) { Dressed one=onTheHips(position,normal); one.sheet=moved.xy; return one; }
  if (place < 8 && place > 1) {
    mat4x3 bone=place < 5 ? bentWith(place-3,(1.-smoothstep(-.034,.012,position.z))) : place < 7 ? bentWith(place-3,smoothstep(.015,.085,position.y)) : boneAt(place); vec3 facing=normalize(mat3(bone)*normal), up=normalize(bone[1]); up=normalize(up-facing*dot(up,facing)+1e-5);
    return Dressed(bone*vec4(position,1.),facing,up,cross(up,facing),position,moved.xy,0.,surface.w);
  }
  if (place >= 14 && place < 19) {
    mat4 frame=frames[place-14]; vec3 facing=normalize(mat3(frame)*normal), up=normalize(frame[1].xyz); up=normalize(up-facing*dot(up,facing)+1e-5);
    return Dressed((frame*vec4(position,1.)).xyz,facing,up,cross(up,facing),position,moved.xy,0.,surface.w);
  }
  // The straps lie on the collar and go where it goes, and a little higher, so that no cloth comes through them.
  vec3 p=position; float collar=surface.x == ofWebbing && position.z > -.12 ? 1. : 0.; p+=normal*.0016*collar*smoothstep(.44,.47,position.y);
  if (place == 22) {
    // A single size of guide fits both suits. Only its mounting follows the pack.
    if (surface.x == ofWebbing || surface.x == ofBuckle) {
      // The retaining straps reel down the back of the carrier. Retract
      // the top loop behind the last slot before lowering it. A strap
      // pulled out to the side would cut through the loading wrist.
      if (p.y > .31) {
        // The inner end lies below the lip when buckled. Lift it over
        // the glass before the loop crosses the six top edges.
        float raised=smoothstep(0.,.14,unfastened)*(1.-smoothstep(.60,.79,unfastened));
        p.y+=.025*raised;
        p.z=mix(p.z,-.465+.027*(p.z+.465),smoothstep(.14,.60,unfastened));
      }
      p.y-=.114*smoothstep(.60,1.,unfastened)*smoothstep(.048,.183,p.y);
    }
    // Each rubber seat yields under the glass. Leave the upright
    // dividers alone. The bottom edge sits 35 mm above the origin.
    if (surface.x == ofElastic && p.y < .05) p.y=.0307+.49*(p.y-.0307);
    mat4x3 chest_=boneAt(1);
    vec3 mount=vec3(0.,.185,-.295);
    p=mount+(p-mount)/vec3(length(chest_[0]),length(chest_[1]),length(chest_[2]));
  }
  #ifdef TORSO
    collar=1.; p+=normal*${real(highest.torso)}*textureLod(folds,vec3(moved.xy,0.),0.).b;
  #endif
  Dressed one=onTheChest(p,normal,collar); 
  // What hangs loosely lags behind and swings.
  if (surface.x == ofHose) one.at+=late*surface.z+mat3(boneAt(1))*(position.x < 0. ? swings[0] : swings[1])*surface.z;
  if (place == 21) one.at+=mat3(boneAt(1))*swings[2]*clamp((-.29-position.z)/.16,0.,1.);
  if (surface.x == ofRubber && position.y > .497 && position.x < -.10) { float up_=(position.y-.497)/.058; one.at+=mat3(boneAt(1))*swings[3]*up_*up_; }
  one.sheet=moved.xy; return one;
}`;
