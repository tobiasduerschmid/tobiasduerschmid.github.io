import { width, height } from './receiver-surfaces.mjs';
import { focus, lens } from './receiver-rig.mjs';
import { cornea } from './crew-eyes.mjs';
import { lipShape, mouthShader, speechWeights } from './crew-mouth.mjs';
import { radioSun } from './scene-sun.mjs';

// The neutral plate is projected from a telephoto camera onto the rest
// mesh. After skinning, the same lens projects the displaced geometry.
const speechControls = `
uniform float phase;
uniform float speaking;
uniform vec4 lips;
uniform vec3 mandible;
uniform vec3 tissue;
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
out float oralEdge;
uniform vec4 eyes;
uniform float lidTarget;
uniform vec4 action;
uniform vec4 emotion;
uniform vec4 shaping;
uniform vec3 joint;
${projection}
uniform mat4 skull;
uniform mat4 chestBone;
uniform mat4 handBone;
uniform mat4 forearm;
uniform mat4 sleeve;
uniform mat4 upperBrace;
uniform mat4 lowerBrace;
out vec2 st;
out vec3 world;
out vec3 neutral;
out vec4 expression;
out vec2 crease;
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
  world=point;
  layer=order;
  float depth=lens-point.z;
  vec2 projected=(point.xy-focus)*lens+(focus+vec2(752.,0.))*depth;
  vec2 clip=projected/vec2(836.,470.5)-depth;
  gl_Position=vec4(clip.x,-clip.y,depth*(1.26-.33*order)-1600.,depth);
}

void body(vec4 bind,bool captain) {
  float chest=weights.x;
  vec3 suit=mix(neutral,(chestBone*bind).xyz,chest);
  if (!captain) {
    suit=mix(suit,(sleeve*bind).xyz,weights.y);
    vec3 support=mix((upperBrace*bind).xyz,(lowerBrace*bind).xyz,weights.w);
    suit=mix(suit,support,weights.z);
    // The console supports the palm. Its fingers hang over the rim.
    suit=mix(suit,neutral,smoothstep(592.,625.,rest.y)*smoothstep(628.,684.,rest.x));
  }
  float edge=(1.-smoothstep(captain?590.:615.,677.,rest.y))*smoothstep(-80.,12.,rest.x);
  coverage=edge*smoothstep(0.,.21,max(chest,max(weights.y,weights.z)));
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
  vec4 bind=vec4(p,1.);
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
    projectPoint((skull*bind).xyz,3.);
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
  float lidFollow=(1.-blink)*clamp(.32*lidTarget-.07*eyes.w+.22*tension,-.043,.39);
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
    st.y+=drop*above*mix(-.23*smoothstep(0.,6.*k,-upper),1.,fixedBrow);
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
  vec3 front=captain ? vec3(-.36,0.,.933) : vec3(.38,0.,.925);
  vec3 across=vec3(front.z,0.,-front.x);
  vec3 arm=p-camera(joint);
  float jawArea=1.-smoothstep(.92,2.36,abs(lip.y));
  float hinge=smoothstep(1.,39.,margin);
  vec2 lever=vec2(arm.y,dot(arm,front));
  float seal=clamp(-action.y,0.,1.)*(1.-speaking);
  float breath=max(0.,action.y)*(1.-speaking);
  // Calibrate the hinge against the recorded rest opening. In the
  // engineering plate the mouth is already open. A seal must lift
  // the chin into place instead of inflating the two lip surfaces.
  float bindGape=captain ? .012 : .051;
  float angle=.145*mandible.x+.045*breath-bindGape*(seal+speaking);
  vec2 travel=rotateBone(-angle)*lever-lever;
  vec3 bone=front*(travel.y+k*(4.9*mandible.z+4.*mandible.x*mandible.x))
            +vec3(0.,travel.x,0.)+across*(5.4*k*mandible.y);
  p+=bone*(opening*hinge*jawArea);

  // Close the measured interval between the two wet edges first.
  // Lip rounding and the seal act independently of the hinge so an M
  // can close on a moving jaw without moving the moustache or nose.
  float wet=bell(margin/(captain?17.:26.));
  float open=lipSpan(lip.y);
  float offset=((captain?.45:.33)-opening)*lip.z*(seal+speaking)*wet;
  offset+=breath*aperture*(7.8*opening-.8)*wet;
  float spread=mix(open,aperture,.66*lips.z*smoothstep(0.,16.,margin));
  float upperTravel=3.6*lips.x+5.*tissue.x-1.7*tissue.y+1.5*shaping.z;
  offset+=k*(22.*opening*spread*lips.x-open*upperTravel)*(1.-hinge);
  float squeeze=captain ? seal : action.w;
  float press=clamp(squeeze+.4*shaping.z,0.,1.)*(1.-smoothstep(.003,.14,lips.x))*aperture;
  offset-=.26*oralEdge*press*bell(margin/15.);
  p.y+=scale*offset*(margin<0.?wet:1.);
  p.z-=2.25*k*press*bell(margin/10.);
  float purse=wet*bell(lip.y*.81);
  float rounding=.31*lips.z+.69*shaping.x;
  // In the bay the opening is foreshortened. Gather the modiolus on
  // either side of the lip ring as the centre rolls forward on O and W.
  float roundVowel=captain ? 0. : smoothstep(.26,.8,lips.z)*smoothstep(.02,.21,lips.x);
  p+=front*k*purse*(6.1*shaping.y+4.1*rounding-2.2*shaping.z+3.2*roundVowel);
  p.x+=k*purse*lip.y*(8.1*lips.y-9.5*rounding+2.7*shaping.w-6.8*roundVowel);
  p.z-=3.1*k*opening*dental*wet*open*smoothstep(.07,.24,lips.x);
  p.y-=corner*k*9.3*(lips.w+.45*lip.y*tissue.z);
  float cheek=bell((abs(lip.y)-1.21)/.74)*bell((margin+29.)/32.);
  float liftCheek=lips.w+.19*lips.y+action.z;
  p.y-=5.2*k*liftCheek*cheek;
  p.z+=3.9*k*liftCheek*cheek;
  p.y-=corner*action.z*6.;
  p.z+=corner*action.z*2.9;
  p=mix(upperFace,p,speech);

  projectPoint((skull*vec4(p,1.)).xyz,1.);
}`;

export const receiverFragment = `#version 300 es
precision highp float;
uniform sampler2D plate;
${projection}
${radioSun}
uniform vec2 resolution;
uniform float time;
uniform vec4 eyes;
uniform vec4 action;
in vec2 st;
in vec3 world;
in vec3 neutral;
in vec4 expression;
in vec2 crease;
in vec2 upperLid;
in float coverage;
flat in float layer;
uniform highp sampler2DArray bindings;
flat in float surface;
out vec4 color;

in float lipPosition;
in float oralEdge;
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
// Restore material revealed by movement in a closer depth interval.
vec3 underlay(vec3 image,vec4 field) {
  if (field.g<=0.) return image;
  vec2 offset=field.ba*255.-128.;
  float d=length(offset);
  vec2 sampleAt=st+offset*(1.+1.45/max(d,1.));
  vec2 uv=(sampleAt+vec2(752.,0.))/vec2(1672.,941.);
  vec3 fabric=textureLod(plate,vec2(uv.x,1.-uv.y),min(1.3,d*.105)).rgb;
  return mix(image,fabric,field.g);
}

void main(){
  vec4 field=texture(bindings,vec3(st/vec2(${width}.,${height}.),layer));
  float weight=field.r*max(coverage,field.g);
  // The foreground desk is fixed to the camera. It occludes the
  // moving cuff and its underlay along the same soft, sloping edge.
  if (phase<.5) {
    vec2 screen=focus+(world.xy-focus)*lens/(lens-world.z);
    float edge=691.+.044*(screen.x-552.);
    weight*=1.-smoothstep(edge-13.,edge+2.,screen.y);
  }
  // Reserve a strip of the hair texture beyond the top of the frame.
  // The mapping is fixed in the bind pose, even on a deep nod.
  vec2 source=st;
  if (phase<.5 && layer==1.) source.y+=14.*(1.-smoothstep(-14.,93.,st.y));
  vec2 uv=(source+vec2(752.,0.))/vec2(1672.,941.);
  uv.y=1.-uv.y;
  vec3 image=texture(plate,clamp(uv,0.,.9994),-.26).rgb;
  vec3 detail=image-textureLod(plate,clamp(uv,0.,.998),1.16).rgb;
  float sharp=smoothstep(1180.,2800.,resolution.x);
  image+=clamp(detail*(.14+.23*sharp),-.049,.049);
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  vec3 base=normalize(cross(dFdx(neutral),dFdy(neutral)));
  if (weight<.001) discard;
  vec3 sun=phase<.5 ? normalize(vec3(windowSun-(focus+vec2(752.,0.)),-lens)) :
                      normalize(vec3(.83,-.5,.32));
  vec3 monitor=normalize(vec3(-.88,.06,.41));
  float cold=dot(n-base,monitor), warm=dot(n-base,sun);
  vec3 delta=vec3(.16,.51,.85)*cold+vec3(.9,.57,.25)*warm;
  float skinLight=smoothstep(95.,196.,st.y);
  image*=1.+clamp(delta,-.18,.18)*mix(.17,1.,skinLight);
  image=underlay(image,field);
  if(surface==1.) {
    bool captain=phase<.5;
    bool left=st.x<(captain?334.:403.);
    vec4 iris=captain ? (left?vec4(274.,240.,10.6,11.4):vec4(386.,212.,11.8,12.))
                      : (left?vec4(364.,229.,7.1,7.7):vec4(442.,214.,7.1,7.7));
    vec2 lamp=captain ? (left?vec2(272.,238.):vec2(383.,210.))
                      : (left?vec2(367.,227.):vec2(444.,212.));
    // In engineering the plate looks up past the camera. The two
    // instruments sit below her hands, well below that starting ray.
    float pitch=eyes.y*(.56+.16*max(0.,eyes.y));
    if (!captain) pitch+=.07+.08*max(0.,eyes.y);
    vec2 travel=iris.zw*vec2(.63*eyes.x,pitch);
    image=eyeSurface(image,iris,lamp,travel,expression.y,expression.z,expression.w);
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
      float open = lipSpan(u);
      float span = lips.x*open*23.;
      float x = u*(55.+7.1*lips.y-11.5*lips.z);
      float y = span*v-(3.8*lips.x+5.1*tissue.x-1.8*tissue.y)*open;
      vec3 light=phase<.5 ? vec3(.65,.63,.61) : vec3(.87,.80,.77);
      image=mix(image,cavity(u,v,vec3(x,y,span))*light,speaking);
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
