import { mandibleShader } from '../face-engine/skeleton.mjs';
import { width, height, surfaces } from './receiver-surfaces.mjs';
import { focus, lens } from './receiver-rig.mjs';
import { texelsAround } from '../face-engine/borders.mjs';
import { cornea } from '../face-engine/eyes.mjs';
import { gazeArc, raisedTravel } from '../face-engine/pose-units.mjs';
import { lipShape, mouthShader, speechWeights } from '../face-engine/mouth.mjs';
import { radioSun } from './scene-sun.mjs';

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
uniform vec4 action;
uniform vec4 emotion;
uniform vec4 shaping;
layout(location=5) in vec4 bindPoint;
${mandibleShader}
${projection}
uniform mat4 skull;
uniform mat4 chestBone;
uniform mat4 handBone;
uniform mat4 forearm;
uniform mat4 sleeve;
uniform mat4 upperBrace;
uniform mat4 lowerBrace;
centroid out vec2 st;
out vec2 texturePoint;
out vec3 world;
out vec3 neutral;
centroid out vec4 expression;
centroid out vec2 crease;
out vec2 upperLid;
out float coverage;
flat out float layer;
flat out float surface;

mat2 rotateBone(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
float bell(float x) { return exp2(-x*x); }
vec3 camera(vec3 p) {
  return vec3(focus+(p.xy-focus)*(1.-p.z/lens),p.z);
}

// Independent index batches share a lens and a depth buffer. Each
// surface has its own depth interval so a passing wrist can occlude
// the harness even when their fitted depths are very close.
void projectPoint(vec3 point, float order) {
  texturePoint=st;
  world=point;
  layer=order;
  float depth=lens-point.z;
  vec2 projected=(point.xy-focus)*lens+(focus+vec2(752.,0.))*depth;
  vec2 clip=projected/vec2(836.,470.5)-depth;
  gl_Position=vec4(clip.x,-clip.y,depth*(1.26-.33*order)-1600.,depth);
}

void body(vec4 bind,bool captain) {
  float chest=weights.x;
  float neck=lid.x;
  vec3 suit=mix(neutral,(chestBone*bind).xyz,chest);
  suit=mix(suit,(skull*bind).xyz,neck);
  if (!captain) {
    suit=mix(suit,(sleeve*bind).xyz,weights.y);
    vec3 support=mix((upperBrace*bind).xyz,(lowerBrace*bind).xyz,weights.w);
    suit=mix(suit,support,weights.z);
    // The console supports the palm. Its fingers hang over the rim.
    suit=mix(suit,neutral,smoothstep(592.,625.,rest.y)*smoothstep(628.,684.,rest.x));
  }
  float edge=(1.-smoothstep(captain?590.:615.,677.,rest.y))*smoothstep(-80.,12.,rest.x);
  coverage=edge*smoothstep(0.,.21,max(max(chest,neck),max(weights.y,weights.z)));
  projectPoint(mix(neutral,suit,edge),0.);
}

void main() {
  bool captain=phase<.5;
  float k=captain?1.:.7;
  float band=rest.w;
  vec3 p=camera(rest.xyz);
  neutral=p;
  st=rest.xy;
  surface=band;
  coverage=1.;
  expression=vec4(0.);
  crease=upperLid=vec2(0.);
  lipPosition=oralEdge=0.;
  dentalRay=vec3(0.);
  vec4 bind=vec4(p,1.);
  if (band>=8.) {
    vec3 at=(skull*bind).xyz;
    if (band==8.) {
      vec3 gravity=vec3(0.,1.,0.);
      at+=30.*lid.w*(gravity-mat3(skull)*gravity);
    }
    projectPoint(at,1.);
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
      // Follow the diagonal ribbing. Only cloth takes up the bend.
      float cuff=rest.y-.46*(rest.x-200.);
      grip=mix(grip,(sleeve*bind).xyz,smoothstep(548.,597.,cuff));
      grip=mix(grip,neutral,smoothstep(615.,677.,rest.y));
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
  float blink=clamp(eyes.z+(farEye?-.055:.055)*sin(3.14159*eyes.z),0.,1.);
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
  p.y-=7.5*k*tanh(1.2*brow*browLift+worry);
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
${projection}
${radioSun}
uniform vec2 resolution;
uniform float time;
uniform vec4 eyes;
uniform vec2 headTurn;
uniform vec4 action;
centroid in vec2 st;
in vec2 texturePoint;
in vec3 world;
in vec3 neutral;
centroid in vec4 expression;
centroid in vec2 crease;
in vec2 upperLid;
in float coverage;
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

// Keep the fold wide enough to cover the original lashes at the corners,
// where the two measured lid margins almost coincide.
vec3 upperFold(vec3 image, float closed, float k) {
  bool captain=phase<.5;
  float d=upperLid.x/k;
  float span=(crease.x-crease.y)/k;
  float fold=.42*span+8.;
  if (d>fold+8.) return image;
  float cover=smoothstep(.15,2.35,d)*(1.-smoothstep(fold-1.,fold+8.,d));
  // The captain's own upper fold carries the cyan rim light. Mara's
  // brow sits very low, so sample clean skin below her lower lashes.
  float donor=captain ? upperLid.y-span-4.-.64*d : upperLid.y+k*(24.-.78*d);
  vec3 tone=atlas(vec2(st.x,donor));
  float shade=(captain?.90:.66)-.08*bell((d-fold)/2.4)+.08*bell((d-7.)/4.);
  image=mix(image,tone*shade,closed*cover);
  return image*(1.-closed*(.26*bell(d/1.45)+.16*bell(d/3.)));
}

vec3 lowerLashes(vec3 image, float closed, float k) {
  float d=crease.y/k;
  if (d>7.) return image;
  // The upper lashes shade the reflective lower waterline on contact.
  float contact=smoothstep(.54,.97,closed);
  image=mix(image,atlas(st+vec2(0.,4.*k)),contact*bell(d/2.8));
  // The lashes tip down across the lower margin during contact.
  // Read their density from the same eye's upper lash roots.
  vec2 root=vec2(st.x-.27*expression.x*d,st.y-crease.x);
  vec3 lashes=atlas(root-vec2(0.,k*(.85+.96*d)));
  float density=clamp(1.-lashes.r/max(.09,image.r),0.,1.);
  image*=1.-contact*(.17+.64*density)*(1.-smoothstep(1.1,5.7,d));
  return image*(1.-closed*.39*bell(d/1.95));
}

float lightPool(vec2 q,vec2 radius) {
  q/=radius;
  return exp2(-dot(q,q));
}
${texelsAround}
// The colour that one hidden texel borrows, with alpha 0 if no donor was
// in range. The farther it is carried, the softer it gets.
vec4 borrowedTexel(ivec3 cell) {
  vec2 shift=texelFetch(bindings,cell,0).ba*255.-128.;
  float d=length(shift);
  if (d<.5) return vec4(0.);
  vec2 uv=(vec2(cell.xy)+.5+shift+vec2(752.,0.))/vec2(1672.,941.);
  return vec4(textureLod(plate,vec2(uv.x,1.-uv.y),min(2.2,.14*d)).rgb,1.);
}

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
  if (sum.a<.001) return field.g>.99 ? vec3(.041,.026,.023) : image;
  return mix(image,sum.rgb/sum.a,field.g);
}

void main(){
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
    float alpha=material.b;
    if (alpha<.003) discard;
    vec2 uv=vec2((st.x+752.)/1672.,1.-max(.5,st.y)/941.);
    // Hair has its own donors, so that it continues behind the headset.
    // The cup keeps some light from the hair it covers.
    float donors=float(textureSize(bindings,0).z-2);
    vec4 behind=texture(bindings,vec3(st/vec2(${width}.,${height}.),donors));
    vec3 hair=underlay(texture(plate,uv,-.18).rgb,behind,donors);
    hair*=1.-.3*material.g;
    hair=fibres(hair,st);
    color=vec4(hair*alpha,alpha);
    return;
  }
  // The camera flips Y. A reversed triangle is the underside of
  // the head, which has no independent colour in this camera. Never
  // project the visible chin a second time onto that winding.
  if (layer==1. && surface<7. && (gl_FrontFacing || material.a>.5)) discard;
  if (surface==9. && material.g<.5) discard;
  float weight=field.r*max(coverage,field.g);
  // The foreground desk is fixed to the camera. It occludes the
  // moving cuff and its underlay along the same soft, sloping edge.
  if (phase<.5) {
    vec2 screen=focus+(world.xy-focus)*lens/(lens-world.z);
    float edge=691.+.044*(screen.x-552.);
    weight*=1.-smoothstep(edge-13.,edge+2.,screen.y);
  }
  // Coverage needs an interior sample. Use pixel centres for colour
  // derivatives so multisample coverage cannot switch the mip level.
  vec2 source=texturePoint;
  vec2 uv=(source+vec2(752.,0.))/vec2(1672.,941.);
  uv.y=1.-uv.y;
  vec3 image=texture(plate,clamp(uv,0.,.9994),-.26).rgb;
  vec3 detail=image-textureLod(plate,clamp(uv,0.,.998),1.16).rgb;
  float sharp=smoothstep(1180.,2800.,resolution.x);
  image+=clamp(detail*(.14+.23*sharp),-.049,.049);
  vec3 n=normalize(cross(dFdy(world),dFdx(world))+vec3(0.,0.,.00001));
  vec3 base=normalize(cross(dFdy(neutral),dFdx(neutral))+vec3(0.,0.,.00001));
  // A nearly clear pixel at the rim of the hand still counts as nearest and
  // cuts a jagged step into the hair behind it, which is drawn last.
  float clear=layer>1. ? .08 : .001;
  if (weight<clear && !(layer==0. && st.y<315.)) discard;
  vec3 sun=phase<.5 ? normalize(vec3(windowSun-(focus+vec2(752.,0.)),-lens)) :
                      normalize(vec3(.83,-.5,.32));
  vec3 monitor=normalize(vec3(-.88,.06,.41));
  float cold=dot(n-base,monitor), warm=dot(n-base,sun);
  vec3 delta=vec3(.16,.51,.85)*cold+vec3(.9,.57,.25)*warm;
  float skinLight=smoothstep(95.,196.,st.y);
  image*=1.+clamp(delta,-.14,.14)*mix(.17,1.,skinLight);
  image=underlay(image,field,layer);
  if (layer==1. && surface<7.) {
    // Preserve the helix and the temple. Only areas actually behind
    // the hair or receiver lie in contact shadow. Never borrow screen
    // colour from the window or the pilot light for the hidden scalp.
    vec3 shadow=phase<.5 ? vec3(.106,.068,.053) : vec3(.072,.038,.024);
    image=mix(image,shadow,max(material.r,material.g));
  }
  if (layer==0. && st.y<315.) {
    // Extend the defocused cabin behind the full crown. Feather outside
    // the source silhouette so a nod can't expose a second painted bun.
    bool bridge=phase<.5;
    float left=bridge?113.:147., right=bridge?688.:538.;
    float extent=smoothstep(left-56.,left,st.x)*(1.-smoothstep(right,right+58.,st.x));
    float top=bridge?214.:207.;
    float transition=1.-smoothstep(top,top+66.,st.y);
    float fade=extent*transition;
    vec3 l=textureLod(plate,vec2((left+723.)/1672.,uv.y),5.).rgb;
    vec3 r=textureLod(plate,vec2((right+788.)/1672.,uv.y),5.).rgb;
    vec3 background=mix(l,r,smoothstep(left,right,st.x));
    if (bridge) background=mix(background,vec3(.092,.088,.082),.48);
    // The former outline is a hole in the torso. Blend continuously
    // across it, even where the previous head was fully opaque.
    float backdrop=phase<.5 ? 1.-smoothstep(220.,265.,st.x) : 0.;
    float feather=max(fade,backdrop*extent*(1.-smoothstep(254.,312.,st.y)));
    image=mix(image,background,feather);
    weight=mix(weight,extent,feather);
  }
  if (layer==1. && surface<7. && surface!=1. && surface!=3.) {
    float scale=phase<.5 ? 1. : .69;
    vec2 at=(st-(phase<.5 ? vec2(377.,249.) : vec2(403.,238.)))/scale;
    vec2 region=at/vec2(146.,185.);
    float face=1.-smoothstep(.8,1.13,length(region));
    image=complexion(image,at,vec2(lipPosition,oralEdge/scale),face,n);
    image=fibres(image,source);
  }
  if(surface==1.) {
    bool captain=phase<.5;
    bool left=st.x<(captain?334.:403.);
    vec4 iris=captain ? (left?vec4(274.,240.,10.6,11.4):vec4(386.,212.,11.8,12.))
                      : (left?vec4(364.,229.,7.1,7.7):vec4(442.,214.,7.1,7.7));
    vec2 lamp=captain ? (left?vec2(272.,238.):vec2(383.,210.))
                      : (left?vec2(367.,227.):vec2(444.,212.));
    // In engineering the plate looks up past the camera. The two
    // instruments sit below her hands, well below that starting ray.
    float pitch=eyes.y*(${gazeArc.receiverY.toFixed(4)}+.16*max(0.,eyes.y));
    if (!captain) pitch=.04+${raisedTravel.toFixed(4)}*pitch+.16*smoothstep(.38,.94,eyes.y);
    vec2 travel=iris.zw*vec2(${gazeArc.receiverX.toFixed(4)}*eyes.x,pitch);
    image=eyeSurface(image,iris,lamp,travel,headTurn,expression.y,expression.z,expression.w);
    image*=1.-.55*smoothstep(.55,1.,expression.w);
  }
  float closed=expression.w*smoothstep(-.33,.36,expression.z);
  if (closed>0.) {
    float k=phase<.5?1.:.7;
    if (surface==0.) image=upperFold(image,closed,k);
    if (surface==2.) image=lowerLashes(image,closed,k);
  }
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
    float red=.5+.5*sin(time*2.7);
    emission=vec3(1.,.071,.035)*smoothstep(.24,.76,image.r-image.g)*red*.39;
    emission+=vec3(.04,.66,.91)*lightPool(st-vec2(292.,269.),vec2(11.,21.))*(.35+.29*red);
  }
  color=vec4((1.-(1.-image)*exp2(-emission*1.34))*weight,weight);
}`;
