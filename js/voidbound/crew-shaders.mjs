import { cornea } from './crew-eyes.mjs';
import { jawMotion, lipShape, mouthShader, speechWeights } from './crew-mouth.mjs';

export const crewRevision = '4.0';

// Vertex groups follow the mandible and neck, with independent eyelid,
// cheek, mouth-corner and brow controls. Coordinates are camera-calibrated
// in the neutral pose. Positive Z is towards the interview camera.
export const actorVertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 rest;
layout(location=1) in vec3 mouth;
layout(location=2) in vec4 lid;
layout(location=3) in float skull;
layout(location=4) in float skin;
layout(location=5) in float jawSkin;
uniform vec4 lips;
uniform vec4 shaping;
uniform float dental;
uniform vec3 mandible;
uniform vec3 tissue;
uniform vec4 look;
uniform vec3 posture;
uniform float lean;
uniform vec2 pivot;
uniform vec2 mouthFrame;
${lipShape}
${speechWeights}
out vec3 oral;
uniform vec4 orbit;
uniform vec3 mood;
uniform float phase;
out vec2 st;
out float muscle;
out vec4 relief;
out vec3 position;
out vec3 neutral;
out vec4 expression;
flat out float surface;
mat2 turn(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
float bell(float a) { return exp2(-a*a); }
${jawMotion}

// Back-project onto the fitted head so the rest pose lines up exactly
// with the portrait and parallax is proportional to camera-space depth.
vec3 projected(vec3 p) {
  return vec3(362.+(p.xy-362.)*(1.-p.z/1440.),p.z);
}

void main() {
  float jaw = lips.x, wide = lips.y, roundness = lips.z, smile = lips.w;
  // The two lids share the same closure, with a slight offset on the way.
  float lag = (rest.x > 442. ? -.045 : .045)*sin(3.14159265*look.z);
  float blink = clamp(look.z+lag,0.,1.), brow = look.w;
  float nod = posture.x, yaw = posture.y, breath = posture.z-.5;
  float u = mouth.y, height = mouth.z;
  float band = rest.w;
  float v = mouth.x;
  float span = lid.y;
  float eye = max(0.,1.-lid.z*lid.z);
  float acrossEye = clamp(lid.z,-1.,1.);
  float lash = lid.x;
  smile += .5*tissue.z*clamp(u*1.6,-1.,1.);
  float lower = band >= 4. ? 1. : band == 3. ? v : 0.;
  float throat = max(0.,1.-u*u);
  // Rounding gathers the corners first. A wide vowel opens over more
  // of the lip line. Both margins meet even on a lowered jaw.
  float pucker = clamp(.37*shaping.x+.67*roundness,0.,.91);
  float funnel = shaping.y;
  // During a seal contact spreads inwards from the corners. Carry
  // the pressure into the release, without opening a slit at rest.
  float closing = shaping.w*(1.-smoothstep(.04,.34,jaw));
  float aperture = lipOpening(u,wide,pucker)*(1.-closing*smoothstep(.07,.83,abs(u)));
  float bite = dental*smoothstep(.01,.11,jaw)*aperture;
  // The captain's upper lip sits in deep shadow under the moustache.
  // Carry quiet vowels on the lower lip, without changing a seal.
  float separation = phase==1. ? jaw*(1.+.38*(1.-jaw)) : jaw;
  // The lip tubercle overlaps the two lateral peaks. The lower lip
  // yields a little more on the near side in a three-quarter view.
  float parted = smoothstep(.05,.38,jaw)*(1.-pucker);
  float contour = 1.+parted*(.053*u-.067*bell((u-.04)/.18));
  float gap = (phase==3. ? 21. : 22.)*separation*aperture*contour;
  // The depressor everts the bottom margin. The central wet edge dips
  // farther than the corners, except during a press against the teeth.
  float evert = tissue.y*(1.-dental)*smoothstep(.02,.33,jaw);
  gap += evert*2.8*aperture*(.82+.45*u);
  // Round vowels narrow first at the corners, then release the centre
  // of the lower lip. Keep the seam closed for a rounded consonant.
  float purse = roundness*smoothstep(.01,.39,jaw);
  gap += (4.9*purse+2.3*funnel*jaw)*aperture;
  gap *= 1.-.26*dental;
  gap *= 1.-.09*pucker;
  float cheek = bell(u*.72)*bell(height/(height<0. ? 17. : 30.))*
                smoothstep(-39.,-9.,height)*(1.-smoothstep(385.,428.,rest.y));
  neutral = projected(rest.xyz);
  vec3 point = neutral;
  st = rest.xy;
  muscle = skin;
  surface = band;
  expression = vec4(u,v,acrossEye,eye);

  // Carry the chin and jawline on the bone. Lip muscles can still
  // close over a dropped jaw. The seam descends a little as they meet.
  float scale = 1.-rest.z/1440.;
  vec3 bone = jawTravel(neutral,u,height);
  float hinge = smoothstep(7.,48.,height);
  // A spread vowel clears more of the fixed front teeth. Keep the
  // upper lip in contact during closed consonants, even in a smile.
  float reveal = 1.42*wide+1.1*max(0.,smile);
  // The two sides lift beside the philtrum. Asymmetry follows the
  // speaker's smile. The middle of the upper lip stays slightly lower.
  float peaks = bell((u-.27)/.21)+bell((u+.27)/.21);
  float liftSide = peaks*(1.+1.6*tissue.z*u);
  float lipLift = (1.82*jaw+6.4*tissue.x-.75*tissue.y+reveal)*aperture;
  lipLift += liftSide*(.79*wide+3.6*tissue.x+.97*purse)*aperture;
  float rise = (min(.4*gap,lipLift)+1.33*bite)*bell(height/20.);
  float contact = mandible.x*shaping.w*bell(height/19.)*throat;
  // Only the wet edge traces the aperture. The fleshy part of the
  // lower lip follows a broader curve, especially on a tight O.
  float support = smoothstep(0.,14.,height)*(.17+.63*pucker);
  float drop = mix(gap,18.*mandible.x*throat,support);
  point.y += scale*((lower*drop-rise)*(1.-hinge)+2.1*contact);
  point.z -= (1.7*tissue.x+1.35*tissue.y)*aperture*bell(height/13.);
  // A released lower lip follows the teeth back, while a rounded
  // vowel projects both lips along this speaker's forward axis.
  float released = aperture*smoothstep(0.,.29,jaw)*lower*(1.-hinge);
  point.xz += bone.xz*released*.57;
  float protrude = cheek*(9.6*roundness+5.8*funnel-2.*wide);
  point.x += cheek*(wide*3.-roundness*5.5)*u + protrude*jawJoint.w;
  point.z += protrude;
  point.z -= 5.4*bite*lower*bell(height/12.);
  point.x -= 1.8*pucker*cheek*u;
  float corner = bell((abs(u)-.9)/.54)*bell(height/35.);
  // The muscles pulling the lip corners also move the surrounding
  // cheek. Slide the corners down and in for a rounded vowel, out and
  // up for a spread vowel. Both lips share this anchor even in a seal.
  float spread = wide*(1.-roundness);
  point.x += corner*(3.6*spread-4.4*roundness)*u;
  point.y += corner*(1.6*roundness-1.3*spread);
  point.z -= 4.5*shaping.z*corner;
  point.x += 1.84*shaping.z*corner*u;
  // Both corners ride the jaw a short way, even during a lip seal.
  // A smile raises and stretches the corners against that movement.
  float draw = smile*(1.-.94*roundness);
  // A spread vowel and a smile share the same corner muscles.
  // Keep the curved lip between each raised corner and the centre.
  float grin = max(0.,draw)*spread;
  point.x += (4.8*draw-6.2*grin)*corner*u;
  point.y += 6.2*grin*bell((abs(u)-.62)/.29)*bell(height/23.);
  // The lip corners stay supported as the jaw falls. Opening an A
  // carries them down more than a spread E, even at the same gape.
  float relax = mandible.x*(1.-spread)*(1.-pucker);
  point.y += (4.6*mandible.x+3.8*relax-draw*11.-1.2*wide)*corner;
  point.x -= 2.4*relax*corner*u;
  // The resting mouth line curves down at either end. Project it onto
  // a flatter arc as the lips purse, preserving the tilt of this face.
  float slope = phase==3. ? -1. : phase==1. ? 2.5 : 1.;
  float arc = mouthFrame.y+slope*u+(phase==3. ? .4 : 1.9+1.5*u*u);
  float flatten = (1.-smoothstep(.76,1.36,abs(u)))*bell(height/28.);
  float tension = min(.96,.94*roundness+.58*jaw+.15*wide);
  point.y += (arc-(rest.y-height))*tension*flatten;
  // A small roll exposes the wet margin. Only the soft part of the lip
  // leads the chin. The jaw joint is independent of the lip seal.
  float roll = aperture*bell(height/10.)*(.48*jaw+.77*roundness);
  point.z += 4.*evert*throat*bell((height-8.)/7.);
  point.y += 1.6*evert*throat*bell((height-10.)/9.);
  point.z += (3.6-1.9*lower*dental)*roll;
  point.y += (lower-.5)*1.62*roll*smoothstep(.01,.12,jaw);
  if (band==3.) {
    // The lip edges turn away into the mouth. This surface recedes
    // behind both margins and disappears entirely at a closure.
    float inner = smoothstep(0.,.19,min(v,1.-v))*smoothstep(.3,6.,gap);
    point.z -= 5.6*inner;
    point.x -= 1.6*inner*jawJoint.w;
  }
  // The cheeks rise beside the nose. Pulling the skin directly
  // beneath it up with them folds the mesh across the philtrum.
  float lateral = mix(.18,1.,smoothstep(.62,1.62,abs(u)));
  float lift = lateral*(smile+.17*wide)*bell((abs(u)-1.23)/.86)*bell((height+54.)/52.);
  point.y -= 9.*lift;
  point.x += u*2.8*lift;
  point.z += lift*6.4-2.8*mandible.x*bell((abs(u)-1.08)/.52)*bell(height/50.);
  float fold = bell((abs(u)-1.13)/.49)*bell((height+19.)/33.);
  point.y += 2.8*mandible.x*fold;
  point.z -= (4.7*roundness-2.2*smile)*fold;
  // Smile tension wraps the cheek from the wing of the nose around
  // the mouth. Draw the crease inwards and raise the pad outside it.
  float path = abs(u)-1.16-.008*height;
  float pull = (.63*smile+.28*tissue.x+.23*wide-.19*roundness)
    *bell((height+17.)/33.)*smoothstep(-51.,-26.,height);
  float groove = bell(path/.15)*pull;
  float pad = bell((path-.32)/.39)*pull;
  point.z += 5.7*pad-2.9*groove;
  point.y -= 6.1*pad;
  point.x += 3.3*u*pad;
  // Roll the lip margins inward during a silent press. Share the seam,
  // and let it go before the lips part to avoid fighting articulation.
  float press = min(.96,mood.y+.51*shaping.w)*(1.-smoothstep(.0,.29,jaw))*throat*bell(height/17.);
  point.y -= .26*height*press;
  point.z -= 3.1*press;
  // The microphone crosses the jaw in front of Mara's cheek. Keep the
  // boom on the skull even while the chin drops behind it.
  float boom = phase==0. ? smoothstep(365.,391.,rest.y)*(1.-smoothstep(412.,443.,rest.x)) : 0.;
  // Apply the same falloff to displacement and wrinkle lighting. Apply
  // the rigid skull transform afterwards, including the whole nose.
  float speech = speechWeight(rest.xy);
  float lowerFace = smoothstep(4.,48.,lash-span)*(1.-boom)*speech;
  // Leave room for the cheek pad to rise inside the silhouette.
  point.x = mix(point.x,neutral.x,.54*smoothstep(.9,1.5,abs(u)));
  point = mix(neutral,point,skin*lowerFace);
  // At the neck the skin takes up vertical compression, but the
  // throat must not retreat sideways with the point of the chin.
  bone.xz *= 1.-smoothstep(mouthFrame.y+65.,mouthFrame.y+109.,rest.y);
  float jawline = jawSkin*lowerFace*(1.-smoothstep(470.,499.,rest.y));
  point += bone*jawline*hinge;
  // Pass the actual aperture to the ray caster in skull coordinates.
  // Unproject before nod and yaw so the teeth stay fixed behind the lips.
  vec2 local = (point.xy-362.)/(1.-point.z/1440.)+362.;
  float centerX = rest.x-u*mouthFrame.x;
  oral = vec3((local.x-centerX)*55./mouthFrame.x,local.y-mouthFrame.y,gap);

  // The eye is an independent joint. Its margins must meet even on the
  // far temple where a stray strand of hair reduces the cheek weight.
  // Sophia's portrait looks up. The correction for that camera is
  // part of her neutral sightline, not a look down at the instruments.
  float down = clamp(orbit.w-(phase==3. ? .42 : .07),-.3,.81);
  float bridge = phase==1. ? 430. : phase==2. ? 475. : phase==3. ? 452. : 444.;
  float sideSign = smoothstep(-17.,17.,rest.x-bridge)*2.-1.;
  float outer = sideSign*acrossEye;
  float browWeight = phase==3. ? .85 : 1.;
  float liftBrow = (brow+.5*sideSign*orbit.z)*browWeight;
  brow = liftBrow-.5*orbit.y*outer*browWeight;
  // An audio solve often holds the eyes wide for an entire sentence.
  // Let the lower lid relax rather than pulling it down with the upper.
  float tensionLid = max(0.,orbit.x);
  float widening = min(0.,orbit.x);
  // Concern raises the inner margin while the outer lid stays heavy.
  // The lower lid rises on the smiling side with the cheek pad below.
  float worry = max(0.,mood.x);
  float follow = clamp(.037+.28*down+.22*tensionLid+.21*widening-.103*brow
    +worry*(.113*outer-.044),-.074,.38);
  float cheerful = max(0.,lips.w+.45*tissue.z*sideSign);
  float lowerLid = clamp(.19*tensionLid+.055*widening-.104*down
    +.215*cheerful*(.79+.51*outer)+.038*worry,-.093,.245);
  // The lash line rolls over the bulge of the globe. The middle
  // descends farther than either canthus before the margins meet.
  float top = mix(follow*span,lid.w,blink);
  float bottom = mix((1.-lowerLid)*span,lid.w,blink);
  relief = vec4((pad*.067-groove*.16)*lowerFace,roll*lowerFace,0.,0.);
  float slide = 0., depthChange = 0.;
  if (band==0.) {
    float unroll = 1.-smoothstep(0.,26.,-lash);
    slide = top*unroll;
    // Let the moving fold ride the curvature of the cornea. Its
    // displacement vanishes at the lash seam and the fixed brow.
    float foldTravel = unroll*(1.-unroll)*sin(3.14159265*blink);
    depthChange = eye*(1.7*blink*unroll+3.8*foldTravel);
    // Preserve the lash roots at the moving edge. Reconstruct the
    // newly exposed lid from skin, without elongating the lashes.
    relief.z = top-lash-slide;
    // The brow stays over the socket. Restore its resting coordinates
    // behind the exposed lid, keeping the lash roots on the moving edge.
    float fixedBrow = phase==3. ? smoothstep(.05,.73,blink)*smoothstep(15.,30.,relief.z) : 0.;
    st.y += slide*mix(-.31*smoothstep(0.,7.,-lash),1.,fixedBrow);
    relief.w = blink*(1.-smoothstep(.78,1.28,abs(lid.z)));
    relief.y = rest.y-lash+span;
    expression.x = rest.y-lash;
  } else if (band==1.) {
    slide = mix(top,bottom,v)-lash;
    st.y += slide;
    relief.y = rest.y-lash;
    relief.z = v*(bottom-top);
    depthChange = eye*(1.7*blink+2.7*(1.-blink)*sin(3.14159265*v));
  } else if (band==2.) {
    float liftLid = 1.-smoothstep(0.,18.,lash-span);
    slide = (bottom-span)*liftLid;
    depthChange = 1.7*blink*eye*liftLid;
    // Distance below the moving edge and the original roots of
    // the upper lashes, for the last part of the blink.
    relief.z = lash+slide-bottom;
    relief.y = rest.y-lash;
    relief.w = bottom-top;
  } else if (band==4.) {
    // Distance along the lower lip and the shadow just under its roll.
    relief.z = height;
    relief.w = throat*lowerFace;
  }
  // Reproject around the eye itself, so corneal relief does not pull
  // the wet margin outward on either side of a blink.
  point.y += slide*(1.-rest.z/1440.);
  point.xy -= (rest.xy+vec2(0.,slide)-362.)*(depthChange/1440.);
  point.z += depthChange;

  // Brow and lid controls live above the cheek. Keep their weights
  // independent of jaw skinning, and zero at the moving lash line.
  float orbitMask = skin;
  float cheekbone = bell((lash-span-24.)/19.)*eye*smoothstep(0.,16.,lash-span)
                   *(1.-smoothstep(39.,66.,lash-span));
  float squint = (max(0.,orbit.x)+.5*max(smile,0.)+.08*blink)*cheekbone*orbitMask*speech;
  point.y -= 4.6*squint;
  point.z += 3.2*squint;
  // The eyebrow extends past both ends of the lash line. Its motion
  // follows the entire ridge, not the much smaller eye opening.
  float ridge = orbitMask*smoothstep(1.,16.,-lash)*(1.-smoothstep(53.,79.,-lash));
  // Arch around the brow bone, independently of the steeper curve at
  // the two lash corners. The inner and outer lifts share one range of
  // motion, even when concern and surprise occur on the same syllable.
  float along = abs(rest.x-bridge)-(phase==3. ? 51. : 65.);
  float browSlope = smoothstep(-48.,48.,along)*2.-1.;
  float frontalis = (liftBrow-.43*orbit.y*browSlope*browWeight)*bell(along/53.);
  float gather = mood.x*browWeight*bell((rest.x-bridge)/57.);
  float heightBrow = phase==3. ? rest.y-208. : lash+31.;
  float range = phase==3. ? 4.6 : 7.8;
  float elevation = (10.4-.8*sideSign)*frontalis+8.1*gather;
  float travel = ridge*bell(heightBrow/29.);
  point.y -= range*tanh(elevation/range)*travel;
  point.x -= sideSign*(3.6*abs(gather)-3.*min(frontalis,0.))*travel;
  point.z += (2.*abs(gather)-2.1*frontalis)*travel;
  // The outer canthus rides on a raised cheek. A soft compression
  // below the orbital bone keeps a squint from reading as a blink.
  float bag = orbitMask*eye*bell((lash-span-14.)/11.)*smoothstep(0.,9.,lash-span);
  float pinch = bag*(tensionLid+.62*cheerful)*speech;
  point.y -= 2.65*pinch;
  point.z += 3.1*pinch;

  // The shoulders breathe independently of the skull. Soft skin weights
  // keep the collar attached as the listener nods or turns their head.
  // Neck rotation blends to zero *above* the pressure suit. Weight
  // the fitted cranium separately from the fixed cabin and the harness.
  float neck = 1.-smoothstep(443.,509.,rest.y);
  // The mesh continues above the crop so the crown moves with the head.
  float edge = min(rest.x,724.-rest.x);
  float frame = smoothstep(0.,74.,edge);
  float center = pivot.x+(phase==2. ? 8. : 17.);
  float side = abs(rest.x-center);
  float head = neck*frame*skull;
  vec3 base = projected(vec3(pivot.x,pivot.y+96.,44.));
  point -= base;
  point.xz = turn(-yaw*.279*head)*point.xz;
  point.yz = turn(-nod*.228*head)*point.yz;
  point.xy = turn((.037*yaw+.019*nod+.027*mood.z)*head)*point.xy;
  point += base;
  // A breath lifts the clavicles a fraction. The breastplate, its
  // fasteners and the shot's borders are fixed in the camera frame.
  float shoulder = smoothstep(151.,241.,side)*smoothstep(481.,545.,rest.y);
  float clavicle = frame*shoulder*(1.-smoothstep(554.,646.,rest.y));
  point.x += (yaw*7.4+1.8*mood.z)*head;
  point.y -= breath*(1.8*clavicle+1.25*head);
  point.z += breath*(2.1*clavicle+1.52*head)+nod*7.1*head;
  // Weight transfer through the neck and shoulder girdle. Keep the
  // harness planted and move the cranium as a unit, including the ears.
  float upperBody = max(head,.58*clavicle);
  point.z += 24.*lean*upperBody;
  point.y += 5.8*lean*upperBody;
  position = point;
  float depth = 1440.-point.z;
  vec2 lens = (point.xy-362.)*1440./362.;
  gl_Position = vec4(lens.x,-lens.y,depth-1210.,depth);
}`;

export const actorFragment = `#version 300 es
precision highp float;
uniform sampler2D plate;
uniform float dental;
in vec3 oral;
uniform vec4 lips;
uniform vec3 mandible;
uniform vec4 look;
uniform vec3 posture;
uniform float phase;
in vec2 st;
in float muscle;
in vec4 relief;
in vec3 position;
in vec3 neutral;
in vec4 expression;
flat in float surface;
uniform bool isolate;
uniform float radioFeed;
uniform vec2 sourceDirection;
uniform vec3 sourceColor;
uniform vec3 cabinFill;
uniform sampler2D silhouette;
out vec4 color;

float bell(float a) { return exp2(-a*a); }

${mouthShader}

// Remove the saturated studio rim before adding the local backlight.
// Retain individual glints in the hair and the internal light of headsets.
vec3 cabinLight(vec3 skin, vec3 normal, vec2 uv) {
  float cyan = max(0.,min(skin.g,skin.b)-skin.r);
  float diode = smoothstep(.68,.95,skin.b)*smoothstep(.53,.77,skin.g)
    *smoothstep(200.,265.,st.y)*(1.-smoothstep(345.,402.,st.y));
  float blueRim = smoothstep(0.,.19,cyan)*(1.-diode);
  vec3 steel = vec3(.36,.48,.6)*skin.b;
  skin = mix(skin,steel,.86*blueRim);

  vec2 offset = (st-vec2(366.,261.))/vec2(211.,242.);
  float facing = dot(offset,sourceDirection);
  // A soft, inward-only penumbra follows the actual outline, including
  // wisps and the shoulders. Keep skin and shadow alpha independent.
  float edge = max(0.,1.-textureLod(silhouette,uv,5.).r);
  float grazing = smoothstep(.42,.94,facing);
  float shoulder = smoothstep(465.,540.,st.y)*smoothstep(-.32,.35,offset.x*sourceDirection.x);
  grazing = max(grazing,shoulder*min(1.,2.5*edge));
  float strands = smoothstep(.04,.38,max(skin.r,skin.b));
  float rim = grazing*(.12+.88*strands)*(.36+edge);
  float diffuse = smoothstep(-.7,1.,dot(normal.xy,sourceDirection));
  vec3 lit = skin*cabinFill;
  lit += sourceColor*(skin*(.08*diffuse+.12*grazing)+rim*.62);
  return lit;
}

vec3 atlas(vec2 point) {
  vec2 uv = point/724.;
  if (phase!=3.) uv.x = (uv.x+phase)/3.;
  return textureLod(plate,uv,0.).rgb;
}

${cornea}

// Plate measurements differ even between the two sides of one face.
// The sightline to the player is just below the original camera.
vec3 gaze(vec3 original) {
  bool right = st.x>442.;
  vec4 iris;
  vec2 highlight, bias;
  if (phase==0.) {
    iris = right ? vec4(501.,215.5,11.,11.8) : vec4(373.5,218.,12.5,12.9);
    highlight = right ? vec2(503.6,213.9) : vec2(379.1,217.3);
    bias = right ? vec2(-4.65,2.72) : vec2(-5.4,3.26);
  } else if (phase==1.) {
    iris = right ? vec4(494.,210.,11.1,12.) : vec4(364.,197.,12.3,12.8);
    highlight = right ? vec2(499.4,209.4) : vec2(369.7,194.7);
    bias = right ? vec2(-5.95,3.74) : vec2(-6.,3.32);
  } else if (phase==2.) {
    iris = right ? vec4(527.,207.,11.,11.7) : vec4(391.5,203.,12.,12.5);
    highlight = right ? vec2(531.7,205.6) : vec2(396.8,201.5);
    bias = right ? vec2(-3.9,2.36) : vec2(-4.85,2.44);
  } else {
    iris = right ? vec4(503.,242.,9.45,10.35) : vec4(399.,245.,11.7,11.35);
    highlight = right ? vec2(503.7,240.3) : vec2(397.2,242.9);
    // The far eye is foreshortened and the near eye is seen almost
    // head-on. Fit their centres independently to the same camera ray.
    bias = right ? vec2(.31,.83) : vec2(-4.36,1.01);
  }
  // Limit the downward arc in the low-angle close-ups so the eyelid
  // follows a glance without swallowing the entire lower iris.
  float gazeDrop = .46-.11*smoothstep(.27,.77,look.y);
  vec2 arc = vec2(.77,phase==3. ? .51 : gazeDrop);
  vec2 shift = bias*vec2(1.,phase==3. ? 1. : .74)+look.xy*iris.zw*arc;
  shift.x += (right ? -1. : 1.)*.87*max(0.,look.y);
  return eyeSurface(original,iris,highlight,shift,expression.y,expression.w,look.z);
}

void main() {
  vec2 uv = clamp(vec2(st.x,abs(st.y)),vec2(.5),vec2(723.5))/724.;
  if (phase!=3.) uv.x = (uv.x+phase)/3.;
  vec3 skin = texture(plate,uv).rgb;
  vec3 detail = skin-textureLod(plate,uv,1.23).rgb;
  skin += clamp(.20*detail,-.034,.034);
  if (surface==3.) skin = cavity(expression.x,expression.y,oral);
  if (surface==1.) skin = gaze(skin);
  if (surface==0. && relief.w>.001 && relief.z<32.) {
    // Lashes rotate out of view over the globe. A band of skin
    // unrolls behind their roots. Its fine texture comes from just
    // below this eye, away from the brows and painted highlights.
    float d = relief.z;
    float arc = d+6.*(1.-expression.w);
    float roll = smoothstep(.08,.81,relief.w);
    // Keep the exposed tissue inside the socket. The moving lid
    // narrows to a point where the inner lashes meet the tear duct.
    float reach = phase==3. ? sqrt(max(0.,expression.w)) : 0.;
    float cover = smoothstep(.55,2.45,d)*(1.-smoothstep(14.+11.*reach,30.+1.9*reach,arc))
      *smoothstep(-.08,.36,expression.w);
    vec3 cheek = atlas(vec2(st.x,relief.y+12.+d*.63));
    vec3 orbit = atlas(vec2(st.x,expression.x-7.-.55*d));
    // Keep the socket's colouring at the corners. The fold moves
    // with the upper lid and shallows as the skin unfolds over it.
    vec3 tone = mix(cheek,clamp(orbit,cheek*.58,cheek*1.16),.37);
    float crown = bell((arc-7.)/6.)*expression.w;
    float crease = bell((arc-6.-10.*relief.w)/1.9);
    vec3 lid = tone*vec3(.96,.88,.84)*(.88+.18*crown-(.18-.12*roll+.055*reach*roll)*crease);
    skin = mix(skin,lid,cover*roll);
    skin *= 1.-.33*relief.w*bell((d-.63)/1.15);
  }
  if ((surface==1. || surface==2.) && relief.z<11. && look.z>.18) {
    // Upper lashes sweep across the cornea before reaching the lower
    // lid. Continue their shadow across both surfaces without a pop.
    float roll = smoothstep(.18,.82,look.z)*smoothstep(.005,.42,expression.w);
    float d = relief.z+(surface==2. ? relief.w : 0.);
    float fan = expression.z*(st.x>442. ? 1. : -1.);
    vec2 root = vec2(st.x-.34*expression.z*d,relief.y);
    vec3 lash = atlas(root-vec2(0.,.62+1.12*d));
    vec3 tissue = atlas(root-vec2(0.,12.));
    float density = clamp(1.-lash.r/max(.09,tissue.r),0.,1.);
    float tips = 1.-smoothstep(1.25,7.9+2.2*fan,d);
    skin *= 1.-roll*tips*(.12+.76*density);
  }
  if (surface==0. || surface==2.) {
    float margin = surface==0. ? 1.-expression.y : expression.y;
    float lash = exp2(-margin*margin*(surface==0. ? 38000. : 8300.));
    skin *= 1.-.49*look.z*expression.w*lash;
  }
  vec3 n = normalize(cross(dFdy(position),dFdx(position))+vec3(0.,0.,.00001));
  vec3 original = normalize(cross(dFdy(neutral),dFdx(neutral))+vec3(0.,0.,.00001));
  vec3 key = normalize(vec3(.86,-.59,.4));
  vec3 bounce = normalize(vec3(-.86,.26,.39));
  vec3 halfVector = normalize(key+vec3(0.,0.,1.));
  // At the fixed corners a steep change of slope on the moving lid
  // would throw a false vertical band of light onto the nose.
  if (phase==3. && surface==0.) {
    float corner = (1.-smoothstep(.14,.78,expression.w))*(1.-smoothstep(16.,36.,relief.z));
    n = normalize(mix(n,original,corner*smoothstep(.02,.77,look.z)));
  }
  float light = dot(n-original,key);
  float spec = pow(max(dot(n,halfVector),0.),19.)-pow(max(dot(original,halfVector),0.),19.);
  if (surface!=3. && surface!=1.) {
    // The fold under the brow deepens with a frown. With a lifted brow,
    // the smaller creases in the forehead catch the grazing light.
    float crease = bell((st.y-155.)/32.)*bell((st.x-431.)/87.);
    float frown = bell((st.x-437.)/24.)*bell((st.y-182.)/29.);
    skin += detail*muscle*(max(look.w,0.)*crease-min(look.w,0.)*frown)*.62;
    // Offset only the change from the photographed light. Keep the
    // colour and grain of the original face on every unposed surface.
    float fill = dot(n-original,bounce);
    vec3 diffuse = vec3(.37,.31,.28)*light+vec3(.038,.13,.183)*fill;
    skin *= 1.+muscle*(clamp(diffuse,vec3(-.16),vec3(.16))+relief.x);
    vec3 sheen = vec3(.084,.065,.048)*spec;
    sheen += vec3(.014,.038,.055)*fill*(1.-smoothstep(.09,.59,skin.r));
    if (surface==4. && relief.w>0.) {
      // The damp lip rolls under a fixed light. Suppress the baked-in
      // pinpoints as it turns, then resolve the moving reflection on
      // the ridge, broken by the fine vertical creases of the skin.
      float edge = relief.z-7.6+4.1*relief.y-2.7*lips.x;
      float angle = expression.x-.14+.55*posture.y+.23*lips.z;
      float film = relief.w*bell(edge/6.7);
      float gloss = bell(edge/2.1)*bell(angle/.42);
      float grain = clamp(.7+7.*detail.r,.12,1.36);
      sheen += film*(vec3(.095,.064,.053)*gloss*grain
        -max(0.,detail.g-.018)*smoothstep(.03,.34,lips.x+lips.z));
      skin *= 1.-.14*relief.w*(lips.z+.43*lips.x)*bell((relief.z-21.)/5.);
    }
    skin += muscle*sheen*smoothstep(.066,.39,skin.r);
  }
  // Blue instrument bounce and warm key roll across the glass and metal.
  float rim = max(0.,skin.b-skin.r*.85);
  skin += vec3(.01,.09,.115)*rim*(.5+.24*posture.z+.18*posture.y)*(1.-smoothstep(400.,476.,st.y));
  if (phase==0.) {
    vec2 diode = (st-vec2(226.,301.))/vec2(22.,30.);
    skin += vec3(.11,.46,.59)*exp2(-dot(diode,diode))*(.22+.27*posture.z);
  }
  if (isolate) {
    // The matte and the portrait use identical UVs through every turn.
    // Let the lit strands cross the outline and part the dark gaps
    // between them. At phone size prefer the prefiltered coverage.
    vec2 mask = texture(silhouette,uv).rg;
    vec3 local = textureLod(plate,uv,1.8).rgb;
    vec3 fiber = mix(local,skin,.56);
    float strand = smoothstep(.08,.54,max(fiber.r,fiber.b));
    float distance = (mask.r*2.-1.)*(1.-mask.g);
    float locks = smoothstep(-.173,.173,distance+mix(-.09,.19,strand));
    float strength = smoothstep(.05,.52,mask.g)*(1.-smoothstep(1.7,4.2,fwidth(st.y)));
    float opacity = mix(mask.r,locks,strength)*step(0.,st.y);
    skin = cabinLight(skin,n,uv);
    float value = dot(skin,vec3(.213,.715,.072));
    skin = mix(skin,.95*mix(skin,vec3(value),.22),radioFeed);
    float side = abs(st.x-362.)/362.;
    float taper = st.y+108.*side*side;
    opacity *= (1.-smoothstep(604.,716.,taper))*(1.-smoothstep(.79,1.,side));
    // Keep the collar opaque. A soft shadow behind the shoulders
    // attenuates bright scenery as the clothing falls out of frame.
    vec3 shade = vec3(.012,.023,.045);
    skin = mix(skin,shade,.74*smoothstep(phase==3. ? 605. : 531.,689.,taper));
    float shadow = .48*bell(side*1.27)*bell((st.y-592.)/104.)*smoothstep(504.,594.,st.y)
      *(1.-smoothstep(.70,1.,side))*(1.-smoothstep(594.,717.,st.y));
    color = vec4(skin,1.)*opacity + vec4(shade,1.)*(shadow*(1.-opacity));
    return;
  }
  color = vec4(skin,1.);
}`;
