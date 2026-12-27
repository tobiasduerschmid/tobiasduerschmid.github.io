import { mandibleShader } from '../face-engine/skeleton.mjs';
import { width, height, surfaces } from './receiver-surfaces.mjs';
import { focus, lens } from './receiver-rig.mjs';
import { texelsAround } from '../face-engine/borders.mjs';
import { cornea } from '../face-engine/eyes.mjs';
import { lipShape, mouthShader, speechWeights } from '../face-engine/mouth.mjs';
import { radioSun } from './scene-sun.mjs';
import { alarmLight } from './bay-light.mjs';

// The neutral plate is projected from a telephoto camera onto the rest
// mesh. After skinning, the same lens projects the displaced geometry.
const speechControls = `
uniform float phase;
uniform float speaking;
uniform vec4 lips;
uniform vec3 mandible;
uniform vec4 tissue;
uniform float dental;
${lipShape}
float lipSpan(float u) {
  return lipOpening(u,lips.y,lips.z*mix(.66,1.,phase))*(1.-.24*dental);
}
`;

const projection = `
const vec2 focus = vec2(${focus[0]}.,${focus[1]}.);
const float lens = ${lens}.;
`;

export const receiverVertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 rest;
layout(location=1) in vec4 weights;
layout(location=2) in vec4 lid;
layout(location=3) in vec4 lip;
layout(location=4) in float closing;
${speechControls}
${speechWeights}
out float lipPosition;
centroid out float oralEdge;
centroid out vec3 dentalRay;
uniform vec4 eyes;
uniform float lidTarget;
uniform float lidStroke;
uniform vec4 action;
uniform vec4 emotion;
uniform vec4 shaping;
layout(location=5) in vec4 bindPoint;
${mandibleShader}
${projection}
uniform mat4 skull;
uniform mat4 trailingSkull;
uniform mat4 neckBone;
uniform mat4 chestBone;
uniform mat4 handBone;
uniform mat4 forearm;
uniform mat4 sleeve;
uniform mat4 upperBrace;
uniform mat4 lowerBrace;
uniform vec3 cheek;
centroid out vec2 st;
out vec2 texturePoint;
out vec3 world;
out vec3 neutral;
centroid out vec4 expression;
centroid out vec2 crease;
out vec2 upperLid;
// The height of the edge of the upper lid, as painted and as it stands now.
centroid out vec2 lidEdge;
// Skin that lay behind other skin in the photograph.
out float unseen;
flat out float layer;
flat out float surface;

float bell(float x) { return exp2(-x*x); }
vec3 camera(vec3 p) {
  return vec3(focus+(p.xy-focus)*(1.-p.z/lens),p.z);
}

// Independent index batches share a lens and a depth buffer. Each
// surface has its own depth interval so a passing wrist can occlude
// the harness even when their fitted depths are very close. FRONT moves a
// part of a layer ahead of the rest of it.
void projectPoint(vec3 point, float order, float front) {
  texturePoint=st;
  world=point;
  layer=order;
  float depth=lens-point.z;
  vec2 projected=(point.xy-focus)*lens+(focus+vec2(752.,0.))*depth;
  vec2 clip=projected/vec2(836.,470.5)-depth;
  gl_Position=vec4(clip.x,-clip.y,depth*(1.26-.33*(order+front))-1600.,depth);
}
void projectPoint(vec3 point, float order) { projectPoint(point,order,0.); }

void body(vec4 bind,bool captain) {
  float chest=weights.x;
  float neck=lid.x, collar=lid.y;
  vec3 suit=mix(neutral,(chestBone*bind).xyz,chest);
  suit=mix(suit,(neckBone*bind).xyz,collar);
  suit=mix(suit,(skull*bind).xyz,neck);
  if (!captain) {
    vec3 support=mix((upperBrace*bind).xyz,(lowerBrace*bind).xyz,weights.w);
    suit=mix(suit,support,weights.z);
    // The console supports the palm. Its fingers hang over the rim.
    suit=mix(suit,neutral,smoothstep(592.,625.,rest.y)*smoothstep(628.,684.,rest.x));
  }
  float edge=(1.-smoothstep(captain?590.:615.,677.,rest.y))*smoothstep(-80.,12.,rest.x);
  suit=mix(neutral,suit,edge);
  // The elbow of the raised arm hangs free behind the console.
  if (!captain) suit=mix(suit,(sleeve*bind).xyz,weights.y);
  projectPoint(suit,0.);
}

void main() {
  bool captain=phase<.5;
  float k=captain?1.:.7;
  float band=rest.w;
  vec3 p=camera(rest.xyz);
  neutral=p;
  st=rest.xy;
  surface=band;
  unseen=band<5. ? weights.z : 0.;
  expression=vec4(0.);
  crease=upperLid=lidEdge=vec2(0.);
  lipPosition=oralEdge=0.;
  dentalRay=vec3(0.);
  vec4 bind=vec4(p,1.);
  if (band>=8.) {
    vec3 at=(skull*bind).xyz;
    if (band==8.) {
      vec3 gravity=vec3(0.,1.,0.);
      at+=30.*lid.w*(gravity-mat3(skull)*gravity);
      // Loose curls arrive a little after the head that carries them.
      at+=lid.w*(trailingSkull*bind-skull*bind).xyz;
    }
    // Hair covers the skin it grows from and a cup the ear it sits on, although
    // all of them lie equally deep. So do the edge of the far cheek and the hair
    // beside it: a last lock falls over the cheek, and what hangs below that lock
    // is behind it.
    float hair=rest.x<cheek.x-32. ? .02 : mix(.1,-.3,smoothstep(cheek.y-6.,cheek.y+4.,rest.y));
    projectPoint(at,1.,band==9. ? .25 : hair);
    return;
  }
  if (band==5.) {
    body(bind,captain);
    return;
  }
  if (band==6.) {
    // Keep the fingers rigid. The wrist blends into the forearm, then
    // the rolled cuff meets the very same sleeve as the upper arm.
    vec3 grip=mix((handBone*bind).xyz,(forearm*bind).xyz,weights.x);
    if (!captain) {
      // The knitted band holds on to the forearm. The cloth behind it, along
      // the diagonal of the cuff, takes up the bend.
      float cuff=rest.y-.46*(rest.x-200.);
      grip=mix(grip,(sleeve*bind).xyz,smoothstep(585.,630.,cuff));
    }
    projectPoint(grip,2.);
    return;
  }
  if (band==7.) {
    expression.xy=weights.xy;
    // The root is tucked behind the grip. Only the outer part of
    // the boom comes forward far enough to pass in front of it.
    float order=mix(1.5,3.,smoothstep(322.,339.,rest.x));
    projectPoint((skull*bind).xyz,order);
    return;
  }
  // Lids approach a common arc on the cornea. Only the eye between the
  // two wet margins turns in its socket, never the surrounding skin.
  // The far lid trails slightly. Downward gaze lowers the upper lid,
  // while a surprised upward glance briefly exposes the top of the iris.
  bool farEye=captain ? rest.x<334. : rest.x>403.;
  // Offset the timing of the stroke alone. Both lids should track the
  // same panel while she is reading it, even during a long fixation.
  float blink=clamp(eyes.z+(farEye?-.055:.055)*sin(3.14159*lidStroke),0.,1.);
  float x=lid.z;
  float lidArc=1.-x*x;
  float orbit=max(0.,lidArc);
  float span=lid.y;
  float v=lid.w;
  float upper=lid.x;
  float lower=upper-span;
  float tension=max(0.,emotion.z)+.46*min(0.,emotion.z);
  float lidFollow=(1.-blink)*clamp(.26*lidTarget-.07*eyes.w+.19*tension,-.043,.34);
  float drop=closing*blink+span*lidFollow;
  float lift=(closing-span)*blink-span*(1.-blink)*clamp(.21*tension-.08*lidTarget,-.07,.13);
  lidEdge=rest.y-upper+vec2(0.,drop);
  float scale=1.-p.z/lens;
  // Mara's brow almost meets her lashes. Keep those hairs outside
  // the moving lid even when the full cornea is covered.
  float above=1.-smoothstep(0.,captain?24.:11.,-upper);
  float below=1.-smoothstep(0.,19.*k,lower);
  if (band==0.) {
    p.y+=drop*above*scale;
    p.z+=orbit*above*(1.9*blink+4.*(1.-above)*sin(3.14159*blink));
  } else if (band==1.) {
    float slide=mix(drop,lift,v);
    p.y+=slide*scale;
    st.y+=slide;
    p.z+=orbit*(1.9*blink+7.8*k*v*(1.-v)*(1.-blink));
  } else if (band==2.) {
    p.y+=lift*below*scale;
    p.z+=1.9*blink*orbit*below;
  }
  // Rotate the eye about its own centre. The cheek must not shear the
  // lash line when the brow lifts or the lids meet.
  p.xy-=(st-focus)*((p.z-neutral.z)/lens);
  // Unroll the crease behind the eyelash without stretching the lash.
  upperLid=vec2(-upper+drop*(1.-above),rest.y-lower);
  if (band==0.) {
    float fixedBrow=smoothstep(.05,.73,blink)*smoothstep(11.,23.,upperLid.x/k);
    st.y+=drop*above*fixedBrow;
  }
  // The brow continues past the outer canthus. Both sides of the
  // bridge share the frown, without pulling the lash corners up with it.
  float bridge=(rest.x-(captain?334.:403.))/k;
  float sideSign=2.*smoothstep(-18.,18.,bridge)-1.;
  float along=abs(bridge)-58.;
  float ridgeY=(rest.y-(captain?183.:199.))/k+.24*bridge;
  float ridge=bell(ridgeY/28.)*smoothstep(1.,15.,-upper/k);
  float brow=ridge*bell(along/54.);
  float browLift=eyes.w+.44*emotion.y*sideSign-.52*emotion.w*tanh(along/39.);
  float worry=emotion.x*ridge*bell(bridge/44.);
  // Farther than this the skin between brow and lashes would fold over.
  p.y-=11.*k*tanh(1.2*brow*browLift+worry);
  p.x-=3.6*k*abs(worry)*sideSign;
  p.z+=2.5*k*abs(worry);
  float speech=speechWeight(rest.xy);
  float cheekLift=bell((lower-19.*k)/(15.*k))*orbit*smoothstep(0.,11.*k,lower)*speech;
  p.y-=4.1*k*cheekLift*emotion.z;
  p.z+=3.2*k*cheekLift*emotion.z;
  p.x+=brow*min(0.,eyes.w)*k*2.6*sideSign;
  p.z+=brow*eyes.w*3.7;
  // Preserve the signed arc through the corners for a feathered edge.
  // Evaluating it after interpolation would also paint over the nose.
  expression=vec4(x,v,lidArc,blink);
  crease=vec2(upper,lower);

  // The jaw rotates around the condyle. The upper row remains attached
  // to the skull and the corners part less than the center of the mouth.
  vec3 upperFace=p;
  lipPosition=lip.y;
  float aperture=max(0.,1.-lip.y*lip.y);
  float opening=band==3.?v:band>3.?1.:0.;
  oralEdge=lip.x-opening*lip.z;
  float margin=oralEdge/k;
  float corner=bell((abs(lip.y)-.91)*2.7)*bell(margin/33.);

  // Both shots use the same anatomical axes. The lower arch and the
  // chin rotate together. The apparent depth of a receding beard is
  // not the length of the mandible.
  // Each head is tilted. Resolve the hinge travel and the cheek pulls
  // in the skull's frame, including the lateral part of a jaw drop.
  float cant=captain ? -.18 : -.206;
  vec2 lateral=normalize(vec2(1.,cant));
  vec3 down=vec3(-lateral.y,lateral.x,0.);
  float yaw=captain ? -.36 : .38;
  vec3 front=vec3(yaw*lateral,sqrt(1.-yaw*yaw));
  float hinge=smoothstep(0.,36.,margin);
  float seal=clamp(-action.y,0.,1.)*(1.-speaking);
  float breath=max(0.,action.y)*(1.-speaking);
  // Calibrate the hinge against the recorded rest opening. In the
  // engineering plate the mouth is already open. A seal must lift
  // the chin into place instead of inflating the two lip surfaces.
  float bindGape=captain ? .012 : .051;
  float angle=(captain?.145:.16)*mandible.x+.045*breath-bindGape*(seal+speaking);
  vec3 bone=hingeTravel(bindPoint.xyz,angle,
    2.45*mandible.z+2.*mandible.x*mandible.x,2.7*mandible.y);
  p+=bone*(opening*hinge*bindPoint.w);
  // Close the measured interval between the two wet edges first.
  // Lip rounding and the seal act independently of the hinge so an M
  // can close on a moving jaw without moving the moustache or nose.
  float wet=bell(margin/(captain?17.:26.));
  float open=lipSpan(lip.y);
  float offset=breath*aperture*(7.8*opening-.8)*wet;
  float spread=mix(open,aperture,.66*lips.z*smoothstep(0.,16.,margin));
  float peak=bell((abs(lip.y)-.29)/.23);
  float upperTravel=3.6*lips.x+(4.8+2.1*peak)*tissue.x-1.7*tissue.y+1.5*shaping.z;
  float clearance=23.5*lips.x*(1.-.058*bell(lip.y/.2)+.035*lip.y);
  float lipLift=upperExcursion(clearance,upperTravel,mandible.x,tissue.xy);
  offset+=k*(opening*spread*clearance-open*lipLift)*(1.-hinge);
  float squeeze=captain ? seal : action.w;
  // The margins already meet at zero aperture. Let the vermilion
  // compress gradually, without tugging the skin into the seam.
  float release=captain ? .14 : .23;
  float press=clamp(squeeze+.4*shaping.z,0.,1.)*(1.-smoothstep(.003,release,lips.x))*aperture;
  offset-=(captain?.26:.13)*oralEdge*press*bell(margin/15.);
  // The measured bind opening is vertical in image coordinates. First
  // seal it in that frame, then articulate along the tilted mandible.
  float sealShift=((captain?.45:.33)-opening)*lip.z*(seal+speaking)*wet;
  p.y+=scale*sealShift;
  p+=down*scale*offset*(margin<0.?wet:1.);
  p.z-=2.25*k*press*bell(margin/10.);
  float purse=wet*bell(lip.y*.81);
  float rounding=.31*lips.z+.69*shaping.x;
  // The closer view already gets lateral travel from the forward roll
  // of the lips. Don't apply the full displacement again in-plane.
  float roundVowel=(captain?.48:1.)*smoothstep(.26,.8,lips.z)*smoothstep(.02,.21,lips.x);
  p+=front*k*purse*(6.1*shaping.y+4.1*rounding-2.2*shaping.z+3.2*roundVowel);
  float stretch=7.1*lips.y-8.4*rounding+2.7*shaping.w-4.1*roundVowel;
  p.xy+=lateral*k*purse*lip.y*stretch*(captain?1.:.66);
  p.z-=3.1*k*opening*dental*wet*open*smoothstep(.07,.24,lips.x);
  // Keep the corners supported by the cheeks as the centre drops.
  // A rounded vowel releases the corner pull even in a tense smile.
  float draw=lips.w+.45*lip.y*tissue.z;
  float dropCorner=3.4*mandible.x*(1.-lips.y)*(1.-rounding);
  float mobile=corner*smoothstep(-16.,0.,margin);
  p-=down*k*9.3*draw*(corner-.73*mobile*rounding);
  p+=down*mobile*k*(dropCorner-2.6*tissue.w);
  p.xy+=lateral*mobile*k*lip.y*(1.8*tissue.w-1.6*rounding);
  float cheek=bell((abs(lip.y)-1.21)/.74)*bell((margin+29.)/32.);
  float pad=smoothstep(1.,1.47,abs(lip.y));
  float liftCheek=lips.w+mix(.19*lips.y,.31*tissue.w,pad)+action.z;
  p-=mix(vec3(0.,1.,0.),down,pad)*5.2*k*liftCheek*cheek;
  p.z+=3.9*k*liftCheek*cheek;
  p.y-=corner*action.z*6.;
  p.z+=corner*action.z*2.9;
  p=mix(upperFace,p,speech*weights.y);
  if (band==3.) {
    // Invert projection before applying the skull pose. The upper teeth
    // now stay fixed even when the corners stretch or the lips purse.
    vec2 center=captain ? vec2(373.5,369.) : vec2(423.5,308.8);
    vec2 local=focus+(p.xy-focus)/(1.-p.z/lens)-center;
    dentalRay=vec3(dot(local,lateral)*(captain?1.09:1.71),dot(local,down.xy)/k,clearance*open);
  }

  projectPoint(mix((chestBone*bind).xyz,(skull*vec4(p,1.)).xyz,weights.x),1.);
}`;

export const receiverFragment = `#version 300 es
precision highp float;
uniform sampler2D plate;
// The same picture without the person.
uniform sampler2D room;
${projection}
${radioSun}
${alarmLight}
// How bright the torn cable in the bay burns.
uniform float arc;
// Both photographs were taken with a frown: two painted folds between the
// brows. Their middle line runs from FROWN.xy to FROWN.zw, FROWNREACH is half
// the width of the pair.
uniform vec4 frown;
uniform float frownReach;
uniform vec3 cheek;
uniform vec2 resolution;
uniform float time;
uniform vec4 eyes;
uniform vec2 headTurn;
uniform vec4 action;
uniform vec4 emotion;
centroid in vec2 st;
in vec2 texturePoint;
in vec3 world;
in vec3 neutral;
centroid in vec4 expression;
centroid in vec2 crease;
in vec2 upperLid;
centroid in vec2 lidEdge;
in float unseen;
flat in float layer;
uniform highp sampler2DArray bindings;
flat in float surface;
out vec4 color;

in float lipPosition;
centroid in float oralEdge;
centroid in vec3 dentalRay;
float bell(float x) { return exp2(-x*x); }
uniform vec3 posture;
${speechControls}
#define RECEIVER
${mouthShader}

vec3 atlas(vec2 pixel) {
  vec2 uv=(pixel+vec2(752.,0.))/vec2(1672.,941.);
  return textureLod(plate,vec2(uv.x,1.-uv.y),0.).rgb;
}
${cornea}

// The skin at a point, averaged along the lid. What stands upright dissolves,
// the shade from row to row stays.
vec3 alongTheLid(vec2 point,float spacing) {
  vec3 sum=vec3(0.);
  float weight=0.;
  for (int i=-3;i<=3;i++) {
    float share=bell(float(i)/2.6);
    vec2 uv=(point+vec2(spacing*float(i)+752.,0.))/vec2(1672.,941.);
    sum+=share*textureLod(plate,vec2(uv.x,1.-uv.y),1.2).rgb;
    weight+=share;
  }
  return sum/weight;
}

// How far both lids have closed at this point. Beside the corners of the eye
// they end. Mara's lashes reach farther at the outer one.
float closedHere(float toTemple) {
  float reach=phase>.5 && toTemple>0. ? .45 : 0.;
  return expression.w*smoothstep(-.33-reach,.36-reach,expression.z);
}

// Keep the fold wide enough to cover the original lashes at the corners,
// where the two measured lid margins almost coincide. TOTEMPLE runs from -1 at
// the inner corner of the eye to 1 at the outer one.
vec3 upperFold(vec3 image, float toTemple, float k) {
  bool captain=phase<.5;
  float closed=closedHere(toTemple);
  float d=upperLid.x/k;
  float span=(crease.x-crease.y)/k;
  float fold=.42*span+8.;
  if (d>fold+12.) return image;
  float cover=smoothstep(.15,2.35,d)*(1.-smoothstep(fold-1.,fold+8.,d));
  // The captain's own upper fold carries the cyan rim light. Mara's
  // brow sits very low, so sample clean skin below her lower lashes.
  float donor=captain ? upperLid.y-span-4.-.64*d : upperLid.y+k*(24.-.78*d);
  vec3 tone=atlas(vec2(st.x,donor));
  float shown=closed;
  if (!captain) {
    // Mara's painted lashes reach up to her brow. They point down as soon as
    // the lid does, so the skin behind them shows early. Above the fold their
    // tips would stretch into upright lines.
    shown=smoothstep(.04,.39,closed);
    float tips=shown*smoothstep(.55*fold,.85*fold,d)*(1.-smoothstep(fold+5.,fold+12.,d));
    image=mix(image,alongTheLid(st,2.6*k),tips);
    // Beside the nose her lid lies in the shadow that the picture has there.
    cover*=smoothstep(-1.,-.2,toTemple);
  }
  float shade=(captain?.90:.66)-.08*bell((d-fold)/2.4)+.08*bell((d-7.)/4.);
  if (!captain) {
    // The last millimetre of lid turns towards the light in the bay.
    // Keep a soft shadow between the roots as the margins touch.
    float contact=smoothstep(.52,.94,closed);
    image=mix(image,tone*.37,contact*.68*bell(d/1.6));
  }
  image=mix(image,tone*shade,shown*cover);
  return image*(1.-closed*(captain?1.:.61)*(.26*bell(d/1.45)+.16*bell(d/3.)));
}

// When Mara looks down, her lashes hang over the eye. Read them from the
// painted ones, which stand up from the same edge, and foreshorten them.
vec3 hangingLashes(vec3 image, float closed) {
  float below=st.y-lidEdge.y;
  vec3 painted=atlas(vec2(st.x-.5*below*expression.x,lidEdge.x-1.-2.4*below));
  float density=clamp(1.-dot(painted,vec3(.3,.6,.1))/.2,0.,1.);
  return image*(1.-smoothstep(.02,.42,closed)*.72*density*(1.-smoothstep(1.4,4.2,below)));
}

vec3 lowerLashes(vec3 image, float closed, float k) {
  float d=crease.y/k;
  if (d>7.) return image;
  // The upper lashes shade the reflective lower waterline on contact.
  float contact=smoothstep(.54,.97,closed);
  float shade=1.-closed*(phase>.5?.16:.39)*bell(d/1.95);
  if (contact<=0.) return image*shade;
  image=mix(image,atlas(st+vec2(0.,4.*k)),contact*bell(d/2.8));
  // The lashes tip down across the lower margin during contact.
  // Read their density from the same eye's upper lash roots.
  vec2 root=vec2(st.x-.27*expression.x*d,st.y-crease.x);
  vec3 lashes=atlas(root-vec2(0.,k*(.85+.96*d)));
  float density=clamp(1.-lashes.r/max(.09,image.r),0.,1.);
  if (phase>.5) {
    // Fan the tips towards the temple. Carry the spacing of the actual
    // lash clusters around the rim instead of darkening the whole arc.
    vec3 tips=atlas(root-vec2(.34*expression.x*d,k*(2.2+1.18*d)));
    float hairs=1.-smoothstep(.035,.18,tips.r);
    float lashLength=mix(3.6,6.9,hairs)*smoothstep(.01,.43,expression.z);
    float falloff=1.-smoothstep(.5,max(.6,lashLength),d);
    return image*shade*(1.-contact*(.12+.32*density+.34*hairs)*falloff);
  }
  image*=1.-contact*(.17+.64*density)*(1.-smoothstep(1.1,5.7,d));
  return image*shade;
}

float most(vec3 v) { return max(v.r,max(v.g,v.b)); }
bool besideCheek(vec2 p, float top) { return p.x<cheek.x && p.x>cheek.x-32. && p.y>top && p.y<cheek.z; }
float lightPool(vec2 q,vec2 radius) {
  q/=radius;
  return exp2(-dot(q,q));
}
${texelsAround}
// The colour that one hidden texel borrows, with alpha 0 if no donor was
// in range. The farther it is carried, the softer it gets. Cloth that hides
// under a hand or a jaw also lies in their shadow.
vec4 borrowedTexel(ivec3 cell) {
  vec2 shift=texelFetch(bindings,cell,0).ba*255.-128.;
  float d=length(shift);
  if (d<.5) return vec4(0.);
  vec2 uv=(vec2(cell.xy)+.5+shift+vec2(752.,0.))/vec2(1672.,941.);
  float shade=layer==0. ? 1.-.62*smoothstep(0.,15.,d) : 1.;
  return vec4(shade*textureLod(plate,vec2(uv.x,1.-uv.y),min(2.2,.14*d)).rgb,1.);
}

const vec3 deepShade=vec3(.041,.026,.023);

// Restore material revealed by movement in a closer depth interval.
// field is the sample of the bindings layer donors.
vec3 underlay(vec3 image,vec4 field,float donors) {
  if (field.g<=0.) return image;
  // Continue Mara's cheek behind the pickup in rest coordinates. Nearest
  // visible pixels below the boom belong to the neck or the black collar.
  // Sample skin along the cheek tangent so its grain moves with the jaw.
  if (phase>.5 && layer==1. && st.x>348. && st.x<405. && st.y>328. && st.y<359.) {
    float line=343.+.13*(st.x-370.);
    float edge=st.y-line;
    // Behind the rounded tip the nearest skin lies *beside* the grille.
    // Keep the highlight and shadow continuous into the visible chin.
    vec3 cheek=atlas(vec2(st.x+4.,line-11.-.46*(edge+9.)));
    vec3 chin=atlas(vec2(402.+.6*(400.-st.x),st.y));
    float falloff=smoothstep(-10.,11.,edge);
    vec3 skin=mix(cheek*(.98-.26*falloff),chin,smoothstep(385.,399.,st.x));
    return mix(image,skin,field.g*(1.-smoothstep(399.,403.,st.x)));
  }
  ivec2 size=textureSize(bindings,0).xy;
  vec2 offset=texelFetch(bindings,ivec3(clamp(ivec2(st),ivec2(0),size-1),donors),0).ba*255.-128.;
  // The throat is extended vertically. Filter along the rim and into
  // clean skin below it, so that neither pores nor the shadow at the
  // edge of the chin stretch into vertical streaks as the head lifts.
  vec2 throat=phase<.5 ? vec2(${surfaces('signal').throat}) : vec2(${surfaces('blackout').throat});
  if (layer==0. && st.x>=throat.x && st.x<throat.y && abs(offset.x)<.5 && offset.y>0.) {
    float d=length(offset), spread=smoothstep(0.,11.,d);
    vec2 sampleAt=st+offset+vec2(0.,2.*spread);
    vec2 uv=vec2((sampleAt.x+752.)/1672.,1.-sampleAt.y/941.);
    vec2 radius=vec2(3.5*spread/1672.,0.);
    vec3 centre=textureLod(plate,uv,.55+1.45*spread).rgb;
    vec3 sides=textureLod(plate,uv+radius,2.).rgb+textureLod(plate,uv-radius,2.).rgb;
    vec3 shadow=mix(centre,.5*sides,.6*spread)*(1.-.32*smoothstep(0.,21.,d));
    return mix(image,shadow,field.g);
  }
  TexelsAround near=texelsAround(st,size);
  vec4 sum=vec4(0.);
  for (int k=0;k<4;k++) sum+=near.share[k]*borrowedTexel(ivec3(near.cell[k],donors));
  // Without any donor in a fully covered area, do not fall through to
  // the original photograph of the head.
  if (sum.a<.001) return field.g>.99 ? deepShade : image;
  return mix(image,sum.rgb/sum.a,field.g);
}

// The folds smooth out as the brows lift and deepen as they knit.
vec3 frowning(vec3 image,vec2 uv) {
  vec2 line=frown.zw-frown.xy, along=normalize(line);
  float run=dot(st-frown.xy,along)/length(line);
  float aside=abs(dot(st-frown.xy,vec2(-along.y,along.x)))/frownReach;
  float zone=(1.-smoothstep(.72,1.35,aside))*smoothstep(-.28,.06,run)*(1.-smoothstep(.92,1.22,run));
  // Brows that lift at their inner ends alone smooth them half as much.
  float lift=eyes.w+.5*max(0.,emotion.x);
  vec3 smoothed=textureLod(plate,uv,3.6).rgb, pores=image-textureLod(plate,uv,1.1).rgb;
  vec3 relaxed=mix(image,smoothed+.8*pores,.85*zone*smoothstep(0.,.55,lift));
  return relaxed+.75*zone*smoothstep(0.,.6,-lift)*(relaxed-smoothed);
}

// Light on Mara that moves. The lamps are on her right, the screens below her,
// the torn cable burns above and behind her other shoulder.
vec3 bayLit(vec3 image,vec3 n,float face) {
  float level=bayAlarm(time,.3);
  vec3 cloth=image/(max(image.r,max(image.g,image.b))+.16);
  // The suit and hair carry a baked red rim. Inside the face the same
  // red belongs to the lips and nostrils. Light those by orientation.
  float redness=max(0.,image.r-2.3*image.g-.4*image.b)*smoothstep(330.,470.,st.x);
  image+=lampRed*redness*mix(1.15*level-.4,-.17,face);
  image+=cloth*lampRed*pow(max(0.,dot(n,normalize(vec3(.94,-.3,.12)))),2.)*mix(.13,.07,face)*level;
  float screens=.75+.25*sin(time*.9)+.12*sin(time*3.1+1.);
  float below=smoothstep(250.,420.,st.y)*(1.-smoothstep(330.,560.,st.x));
  image+=cloth*vec3(.95,.22,.13)*max(0.,dot(n,normalize(vec3(-.5,.72,.48)))-.15)*.1*screens*below;
  float behind=pow(max(0.,dot(n,normalize(vec3(-.86,-.44,-.08)))+.18),1.5);
  return image+cloth*vec3(1.,.52,.2)*behind*.34*arc*(1.-smoothstep(240.,470.,st.x));
}

void main(){
  // No surface has a higher number than the cup. This way out at the very top
  // stays, because without it the compiler for Apple's graphics cards runs all
  // branches below for every pixel, and a frame takes more than twice as long.
  if (surface>9.) return;
  if (surface==7.) {
    // The pickup is opaque, with its own volume and a metal ferrule.
    // Its specular highlights are in the room, independent of the skin.
    vec3 normal=normalize(cross(dFdy(world),dFdx(world)));
    if (normal.z<0.) normal=-normal;
    vec3 key=normalize(vec3(.72,-.73,.38));
    vec3 halfWay=normalize(key+vec3(0.,0.,1.));
    float spec=pow(max(0.,dot(normal,halfWay)),32.);
    float rim=pow(max(0.,dot(normal,normalize(vec3(-.47,-.82,.33)))),5.);
    float metal=bell((expression.x-1.)*2.);
    float grille=smoothstep(2.05,3.,expression.x)*(.55+.45*sin(12.*expression.y));
    vec3 rubber=vec3(.035,.044,.047)*(.71+.53*normal.z+.78*metal);
    color=vec4((rubber+vec3(.055,.098,.12)*rim+vec3(.55,.42,.31)*spec)*(1.-.43*grille),1.);
    return;
  }
  vec4 field=texture(bindings,vec3(st/vec2(${width}.,${height}.),layer));
  vec4 material=texture(bindings,vec3(st/vec2(${width}.,${height}.),
    float(textureSize(bindings,0).z-1)));
  if (surface==8.) {
    if (material.b<.003 || st.y<-6.) discard;
    // Behind the cheek hair goes on as the mirror image of what hangs beside it.
    vec2 at=st;
    if (besideCheek(st,cheek.y)) {
      at.x=2.*cheek.x-st.x;
      material.a=textureLod(bindings,vec3(at/vec2(${width}.,${height}.),float(textureSize(bindings,0).z-1)),0.).a;
    }
    float solid=smoothstep(.1,.9,material.a);
    // Hair has its own donors, so that it continues behind the headset.
    // The cup keeps some light from the hair it covers.
    float donors=float(textureSize(bindings,0).z-2);
    vec4 behind=texture(bindings,vec3(st/vec2(${width}.,${height}.),donors));
    const vec2 size=vec2(1672.,-941.);
    vec2 uv=vec2(0.,1.)+vec2(at.x+752.,max(.5,at.y))/size;
    vec3 strand=textureGrad(plate,uv,.88*dFdx(st)/size,.88*dFdy(st)/size).rgb;
    if (solid>.5) strand=underlay(strand,behind,donors);
    // Outside the solid hair a strand is what differs from the empty room. The
    // photograph is COVER parts hair and the rest wall, so take that wall away
    // and let the wall of the film show through instead. Look for dark hair in a
    // softer picture, because sharpening left a fine dark fringe around every lit
    // strand.
    vec3 wall=textureLod(room,uv,.6).rgb, off=strand-wall;
    float lit=most(off), curl=max(solid,smoothstep(.03,.2,lit));
    float dim=smoothstep(.25,.55,most(1.-textureLod(plate,uv,1.5).rgb/max(wall,.004)));
    off=max(off,0.)*max(solid,smoothstep(.008,.026,lit))+min(off,0.)*max(curl,dim);
    float cover=max(curl,dim*most(-off/max(wall,.004)));
    vec3 hair=off+cover*wall;
    if (phase>.5) {
      float gloss=dot(hair,vec3(.4,.4,.3))+.02*cover;
      float redHair=max(0.,hair.r-1.5*max(hair.g,hair.b));
      hair+=lampRed*redHair*(.85*bayAlarm(time,.3)-.3);
      hair+=vec3(1.,.5,.18)*gloss*1.5*arc*(1.-smoothstep(215.,400.,st.x+.35*st.y));
    }
    hair*=1.-.3*material.g;
    vec3 tone=hair/max(cover,.05);
    hair+=cover*(fibres(tone,st)-tone);
    color=material.b*vec4(hair,cover);
    return;
  }
  // The camera flips Y. A reversed triangle is the underside of
  // the head, which has no independent colour in this camera. Never
  // project the visible chin a second time onto that winding. Solid hair hides
  // the skin under it, except near its edge, where hair and brow move apart.
  if (layer==1. && surface<7. && (gl_FrontFacing || unseen>.5 || min(material.a,material.r)>.99)) discard;
  // The back of the cup carries the same picture as its front. Never show it
  // beside the front in a turn.
  if (surface==9. && (material.g<.5 || gl_FrontFacing)) discard;
  float weight=field.r;
  // What stands before a figure is fixed to the camera. Minho's desk occludes
  // the moving cuff and its underlay along one soft, sloping edge. Mara's sleeve
  // reaches over the rim of the screen, where the room mixes it with the air
  // behind it.
  vec2 screen=focus+(world.xy-focus)*lens/(lens-world.z);
  if (phase<.5) {
    float edge=691.+.044*(screen.x-552.);
    weight*=1.-smoothstep(edge-13.,edge+2.,screen.y);
  } else if (layer!=1.) {
    float before=texture(bindings,vec3(screen/vec2(${width}.,${height}.),float(textureSize(bindings,0).z-3))).g;
    weight*=1.-smoothstep(.6,1.,before);
  }
  // Coverage needs an interior sample. Use pixel centres for colour
  // derivatives so multisample coverage cannot switch the mip level.
  vec2 source=texturePoint;
  vec2 uv=(source+vec2(752.,0.))/vec2(1672.,941.);
  uv.y=1.-uv.y;
  vec3 image=texture(plate,clamp(uv,0.,.9994),-.26).rgb;
  vec3 detail=image-textureLod(plate,clamp(uv,0.,.998),1.16).rgb;
  float sharp=smoothstep(1180.,2800.,resolution.x);
  // The bay's hard sidelight already resolves pores and the lip edge.
  // Keep the stronger local contrast for her hair, hardware and suit.
  float gain=.14+.23*sharp;
  float bayFace=0.;
  if (phase>.5 && layer==1.) {
    bayFace=1.-smoothstep(.8,1.12,length((st-vec2(403.,243.))/vec2(107.,146.)));
    gain=mix(gain,.055,bayFace);
    // Roll off the brightest baked highlights on the nose and lips.
    float sheen=smoothstep(.51,.91,image.r)*smoothstep(.23,.56,image.g);
    float center=lightPool(st-vec2(427.,284.),vec2(41.,48.));
    image-=max(detail,vec3(0.))*sheen*center*.49;
    // The small lamp reflected off the far nostril is already in
    // the plate. Keep it below the moving highlight on the tip.
    float wing=lightPool(st-vec2(433.,263.),vec2(6.8,9.));
    image*=1.-.23*wing*smoothstep(.63,.98,image.r);
  }
  image+=clamp(detail*gain,-.049,.049);
  if (layer==1. && surface<7. && surface!=1. && surface!=3.) image=frowning(image,clamp(uv,0.,.998));
  vec3 n=normalize(cross(dFdy(world),dFdx(world))+vec3(0.,0.,.00001));
  vec3 base=normalize(cross(dFdy(neutral),dFdx(neutral))+vec3(0.,0.,.00001));
  // A nearly clear pixel at a rim still counts as nearest and cuts a slit into
  // the hair behind it, which is drawn last.
  if (weight<(layer>1. ? .08 : .001)) discard;
  // The far cheek ends in one sharp, smooth line, because the hair right behind
  // it begins at the same depth: already a little above the end of the last lock.
  float cheekEdge=1.;
  if (layer==1. && besideCheek(st,cheek.y-5.)) {
    float fine=max(.02,.7*fwidth(weight));
    cheekEdge=smoothstep(.5-fine,.5+fine,weight);
    if (cheekEdge<.01) discard;
    weight=1.;
  }
  vec3 sun=phase<.5 ? normalize(vec3(windowSun-(focus+vec2(752.,0.)),-lens)) :
                      normalize(vec3(.83,-.5,.32));
  vec3 monitor=normalize(vec3(-.88,.06,.41));
  float cold=dot(n-base,monitor), warm=dot(n-base,sun);
  vec3 delta=vec3(.16,.51,.85)*cold+vec3(.9,.57,.25)*warm;
  float skinLight=smoothstep(95.,196.,st.y);
  image*=1.+clamp(delta,-.14,.14)*mix(.17,1.,skinLight);
  image=underlay(image,field,layer);
  if (layer==0.) {
    float depth=texture(bindings,vec3(st/vec2(${width}.,${height}.),float(textureSize(bindings,0).z-2))).r;
    image=mix(image,deepShade,depth);
  }
  if (layer==1. && surface<7.) {
    // Preserve the helix and the temple. Only areas actually behind
    // the hair or receiver lie in contact shadow. Never borrow screen
    // colour from the window or the pilot light for the hidden scalp.
    vec3 shadow=phase<.5 ? vec3(.106,.068,.053) : vec3(.072,.038,.024);
    image=mix(image,shadow,max(material.r,material.g));
  }
  bool leftEye=st.x<(phase<.5 ? 334. : 403.);
  float toTemple=leftEye ? -expression.x : expression.x, k=phase<.5 ? 1. : .7;
  if (layer==1. && surface<7. && surface!=1. && surface!=3.) {
    float scale=phase<.5 ? 1. : .69;
    vec2 at=(st-(phase<.5 ? vec2(377.,249.) : vec2(403.,238.)))/scale;
    vec2 region=at/vec2(146.,185.);
    float face=1.-smoothstep(.8,1.13,length(region));
    image=fibres(image,source);
    if (surface==0. && expression.w>0.) image=upperFold(image,toTemple,k);
    image=complexion(image,at,vec2(lipPosition,oralEdge/scale),face,n);
  }
  if(surface==1.) {
    bool captain=phase<.5;
    vec4 iris=captain ? (leftEye?vec4(274.,240.,10.6,11.4):vec4(386.,212.,11.8,12.))
                      : (leftEye?vec4(364.,229.,7.1,7.7):vec4(442.,214.,7.1,7.7));
    vec2 lamp=captain ? (leftEye?vec2(272.,238.):vec2(383.,210.))
                      : (leftEye?vec2(367.,227.):vec2(444.,212.));
    image=eyeSurface(image,iris,lamp,iris.zw*eyes.xy,headTurn,expression.y,expression.z,expression.w);
    if (!captain) image=hangingLashes(image,expression.w);
    image*=1.-.55*smoothstep(.55,1.,expression.w);
  }
  if (surface==2. && expression.w>0.) image=lowerLashes(image,closedHere(0.),k);
  if (speaking>0. && (surface==2. || surface==4.)) {
    // The lip margins cast a contact shadow over the last bit of
    // painted enamel as the lips press together.
    float margin=abs(oralEdge);
    float wet=(1.-smoothstep(.55,1.,abs(lipPosition)));
    float shadow=.32+.25*(1.-smoothstep(.01,.16,lips.x));
    image*=1.-speaking*wet*shadow*bell(margin/1.65);
  }
  if (surface==3.) {
    if (phase<.5) image*=1.-.56*max(0.,action.y)*sin(3.14159*expression.y);
    if (speaking>0.) {
      // The same aperture in the common dental frame for both views.
      float u = lipPosition, v = expression.y;
      vec3 light=phase<.5 ? vec3(.75,.71,.66) : vec3(.91,.85,.80);
      image=mix(image,cavity(u,v,dentalRay)*light,speaking);
    }
  }
  vec3 emission=vec3(0.);
  if(phase<.5){
    vec2 bud=st-vec2(565.,225.);
    bud.x+=bud.y*.28;
    float pulse=.43+.41*pow(.5+.5*cos(time*2.327),2.);
    float rim=smoothstep(.068,.31,image.b-image.r);
    emission=vec3(.085,.68,1.)*(pulse*(.63*lightPool(bud,vec2(6.,21.))+.25*lightPool(bud,vec2(27.,29.)))
      +rim*(.41+.29*cos(2.32*time))*lightPool(st-vec2(259.,254.),vec2(115.,244.)));
    emission+=vec3(1.,.54,.19)*smoothstep(.46,.94,image.r)*.76*
      lightPool(st-vec2(153.+113.*sin(.67*time),491.),vec2(35.,61.));
    float cheek=lightPool(st-vec2(388.,226.),vec2(106.,77.));
    emission+=vec3(.029,.084,.11)*cheek*action.w;
  } else {
    image=bayLit(image,n,bayFace);
    emission=vec3(.04,.66,.91)*lightPool(st-vec2(292.,269.),vec2(11.,21.))*.5;
  }
  // Along the far cheek blend with the hair that hangs right behind it.
  if (cheekEdge<1.) {
    float next=st.y>cheek.y ? 2.*cheek.x-st.x : st.x;
    image=mix(atlas(vec2(next+1.,st.y)),image,cheekEdge);
  }
  // WEIGHT never exceeds 1, so min() changes no value. Without it Apple's OpenGL compiler, which Firefox uses on a Mac,
  // reads WEIGHT as 0 here: it does not survive that the same variable is compared before the discard, is the alpha,
  // and has the early way out above. All skin and cloth would be invisible.
  color=vec4((1.-(1.-image)*exp2(-emission*1.34))*weight,min(weight,1.));
}`;
