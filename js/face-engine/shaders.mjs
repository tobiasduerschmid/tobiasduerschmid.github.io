import { cornea } from './eyes.mjs';
import { coupledRoll, gazeArc, headCarry, headRadians, neckShare } from './pose-units.mjs';
import { mandibleShader } from './skeleton.mjs';
import { lipShape, mouthShader, speechWeights } from './mouth.mjs';
import { texelsAround } from './borders.mjs';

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
layout(location=6) in vec3 localPoint;
uniform vec2 inspection;
uniform float headroom;
uniform bool isolate;
uniform vec4 lips;
uniform vec4 shaping;
uniform float dental;
uniform vec3 mandible;
uniform vec4 tissue;
uniform vec4 look;
uniform vec3 posture;
uniform float lean;
uniform vec2 pivot;
uniform vec2 mouthFrame;
${lipShape}
${speechWeights}
centroid out vec3 oral;
out vec2 lipCoord;
uniform vec4 orbit;
uniform vec3 mood;
uniform vec4 jawFit;
uniform vec2 throat;
// Rise of the chest from its resting height, and the lean.
uniform vec2 chest;
// The middle of the lower neck and the joint under the skull.
uniform vec3 neckBase, neckTop;
uniform vec3 lipArc;
uniform vec4 ridge;
uniform vec4 browFit;
uniform float lowerLidRest;
uniform vec4 portrait;
// UV derivatives must be measured at the same point in every pixel.
// Centroid interpolation moves that point when MSAA coverage changes.
out vec2 st;
// Where a point of the lid lies on the face now, in portrait units.
out vec2 place;
centroid out vec3 maskPoint;
centroid out float socket;
out float muscle;
centroid out vec4 relief;
out vec3 position;
out vec3 neutral;
centroid out vec4 expression;
flat out float surface;
mat2 turn(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
float bell(float a) { return exp2(-a*a); }
${mandibleShader}
uniform vec4 jawJoint;

// Back-project onto the fitted head so the rest pose lines up exactly
// with the portrait and parallax is proportional to camera-space depth.
vec3 projected(vec3 p) {
  return vec3(362.+(p.xy-362.)*(1.-p.z/1440.),p.z);
}

// Reframe about the base of the face. Keep room for the crown
// while holding the jaw, microphone and collar at their usual height.
const float anchor=420.;
float portraitScale() { return isolate ? 1. : 1.-headroom/anchor; }

// Radians the head has turned about its three axes.
vec3 headAngles() {
  float nod=posture.x, yaw=posture.y;
  return vec3(nod*${headRadians.nod.toFixed(4)},yaw*${headRadians.turn.toFixed(4)},
    ${coupledRoll.turn.toFixed(4)}*yaw+${coupledRoll.nod.toFixed(4)}*nod+${headRadians.incline.toFixed(4)}*mood.z);
}

// Rotate a point about a joint.
vec3 about(vec3 point,vec3 joint,vec3 angles) {
  point-=joint;
  point.xz=turn(-angles.y)*point.xz;
  point.yz=turn(-angles.x)*point.yz;
  point.xy=turn(angles.z)*point.xy;
  return point+joint;
}

// How far the throat follows the lower neck: fully at the jaw, not at all
// at the collar or on the shoulders. The torso is flat, so give the skin
// the depth of a round neck. A flat one would barely move in a turn.
vec2 throatTravel(vec2 p) {
  float collar=portrait.z, across=p.x-neckBase.x;
  float follow=(1.-smoothstep(throat.y-55.,collar,p.y))*(1.-smoothstep(118.,205.,abs(across)));
  float side=across/124.;
  float depth=neckBase.z+62.+124.*sqrt(max(0.,1.-side*side));
  vec3 moved=about(projected(vec3(p,depth)),projected(neckBase),${neckShare.toFixed(4)}*headAngles());
  return follow*(362.+(moved.xy-362.)/(1.-moved.z/1440.)-p);
}

// How far a point of the portrait travels with the chest. The shoulders
// rise as a whole and the belly less. Leaning in enlarges the body about
// the centre of the lens. The throat also follows the neck. Nothing
// moves at the edge of the portrait.
vec2 torsoTravel(vec2 p) {
  float edge=smoothstep(0.,70.,min(min(p.x,724.-p.x),724.-p.y));
  float body=1.-smoothstep(throat.y+60.,724.,p.y);
  float grow=chest.y*24./1440.;
  return edge*vec2((p.x-362.)*grow, body*(-chest.x+5.8*chest.y)+(p.y-362.)*grow)
    +throatTravel(p);
}

// Every surface lies between two places: where the chest carries it and
// where the skull carries it. Skin, roots and rigid fixtures follow the
// skull, the torso follows the chest, and the nape blends the two. Hair
// and hardware bypass all facial muscle work, including the jaw.
void projectPose(vec3 point) {
  // Boundary tests, unlike texture derivatives, need a covered sample.
  // A pixel centre can extrapolate past a narrow silhouette triangle.
  maskPoint=vec3(st,neutral.z);
  float nod = posture.x, yaw = posture.y, breath = posture.z-.5;
  // Settle the nape into the collar at the base of the exposed neck.
  // The front of the mandible retains its full hinge rotation.
  float anchorWeight=rest.w>=7. ? 0. : smoothstep(throat.y-55.,throat.y+18.,rest.y)
    *(1.-smoothstep(16.,47.,localPoint.z));
  float followHead=skull*(1.-anchorWeight);
  // Scale the travel by depth, so that points which cover each other
  // on the plate move together on screen. The cabin stays where it is.
  float shrink=1.-point.z/1440.;
  vec3 onChest=point;
  if (rest.w!=11.) onChest.xy+=torsoTravel(362.+(point.xy-362.)/shrink)*shrink;
  // The lower neck carries the whole head, which then turns under the skull.
  vec3 base=projected(neckBase), top=projected(neckTop);
  vec3 lower=${neckShare.toFixed(4)}*headAngles(), upper=${(1-neckShare).toFixed(4)}*headAngles();
  vec3 onSkull=about(about(point,base,lower),about(top,base,lower),upper)
    +vec3(0.,-${headCarry.toFixed(4)}*chest.x+5.8*lean,1.52*breath+24.*lean);
  point=mix(onChest,onSkull,followHead);
  // Gravity deflects only free lengths relative to their tilted roots.
  // Equilibrium is deterministic after a seek, even at a low frame rate.
  if (rest.w==8.) point.xz+=mouth.x*vec2(5.*nod+8.*mood.z,13.*nod-3.*yaw);
  if (inspection.x>0.) {
    point-=vec3(pivot,0.);
    point.xz=turn(inspection.y)*point.xz;
    point=point*.90+vec3(362.,295.,0.);
  }
  position = point;
  float depth = 1440.-point.z;
  vec2 lens = (point.xy-362.)*1440./362.;
  gl_Position = vec4(lens.x,-lens.y,depth-1210.,depth);
  if (inspection.x==0.) {
    if (isolate) gl_Position.y-=depth*headroom/362.;
    else {
      gl_Position.xy*=portraitScale();
      gl_Position.xy+=vec2(1.,-1.)*depth*(anchor-362.)*(1.-portraitScale())/362.;
    }
  }
}

void main() {
  // The cheek and upper lip share the lower lid's material. Its local
  // coordinate starts at zero again on the lip roll, so it cannot
  // identify a lash root without a distance to the eye opening.
  socket=1.-smoothstep(12.,28.,max(-lid.x,lid.x-lid.y));
  if (rest.w>=7.) {
    surface=rest.w;
    st=place=rest.xy;
    neutral=projected(rest.xyz);
    if (surface>=10. && !isolate) {
      // Spread the plate over the whole frame of the interview. The film
      // portrait keeps it in place, so that its lower edge, where the
      // cloth is still, lies below the frame.
      vec2 centre=vec2(anchor);
      st=centre+(st-centre)/portraitScale();
      neutral=projected(vec3(st,rest.z));
    }
    muscle=0.;
    expression=relief=vec4(0.);
    oral=vec3(0.);
    lipCoord=vec2(0.);
    projectPose(neutral);
    return;
  }
  float jaw = lips.x, wide = lips.y, roundness = lips.z, smile = lips.w;
  // The two lids share the same closure, with a slight offset on the way.
  float lag = (rest.x > ridge.x ? -.045 : .045)*sin(3.14159265*look.z);
  float blink = clamp(look.z+lag,0.,1.), brow = look.w;
  float u = mouth.y, height = mouth.z;
  lipCoord=vec2(u,height);
  float band = rest.w;
  float v = mouth.x;
  float span = lid.y;
  float eye = max(0.,1.-lid.z*lid.z);
  float acrossEye = clamp(lid.z,-1.,1.);
  float lash = lid.x;
  smile += .5*tissue.z*clamp(u*1.6,-1.,1.);
  float lower = band >= 4. ? 1. : band == 3. ? v : 0.;
  float midLip = max(0.,1.-u*u);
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
  float separation = jaw*(1.+jawFit.w*(1.-jaw)*(1.-closing));
  // The lip tubercle overlaps the two lateral peaks. The lower lip
  // yields a little more on the near side in a three-quarter view.
  float parted = smoothstep(.05,.38,jaw)*(1.-pucker);
  float contour = 1.+parted*(.053*u-.067*bell((u-.04)/.18));
  float gap = jawFit.z*separation*aperture*contour;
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
  vec3 bone = hingeTravel(localPoint,mandible.x*jawFit.y,
      2.4*mandible.z+2.5*mandible.x*mandible.x,3.4*mandible.y);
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
  float upperShift = upperExcursion(gap,lipLift,mandible.x,tissue.xy);
  float rise = (upperShift+1.33*bite)*bell(height/20.);
  float contact = mandible.x*shaping.w*bell(height/19.)*midLip;
  // Only the wet edge traces the aperture. The fleshy part of the
  // lower lip follows a broader curve, especially on a tight O.
  float support = smoothstep(0.,18.,height)*(.39+.38*pucker);
  float drop = mix(gap,18.*mandible.x*midLip,support);
  point.y += scale*((lower*drop-rise)*(1.-hinge)+2.1*contact);
  point.z -= (1.7*tissue.x+1.35*tissue.y)*aperture*bell(height/13.);
  // A released lower lip follows the teeth back, while a rounded
  // vowel projects both lips along this speaker's forward axis.
  // At a narrow opening the wet margins are still touching near the
  // corners. Limit slip by the local separation, even during a big
  // movement of the mandible behind a nearly closed pair of lips.
  float released = gap*inversesqrt(gap*gap+64.);
  point.xz += bone.xz*(.57*released*lower*(1.-hinge));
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
  // Spread is fastest at the wet edge. At the corners the cheek
  // takes up part of the pull, keeping the lips anchored on release.
  float supportPull = tissue.w;
  float oralCorner = corner*smoothstep(-12.,0.,height);
  point.x += corner*(3.6*spread-4.4*roundness)*u;
  point.y += corner*(1.6*roundness-1.3*spread);
  point.x += oralCorner*(1.5*(supportPull-spread)+.8*roundness)*u;
  point.y += oralCorner*(.7*spread-.5*roundness-1.35*supportPull);
  point.z -= 4.5*shaping.z*corner;
  point.x += 1.84*shaping.z*corner*u;
  // Both corners ride the jaw a short way, even during a lip seal.
  // A smile raises and stretches the corners against that movement.
  float draw = smile*(1.-.76*roundness);
  // A spread vowel and a smile share the same corner muscles.
  // Keep the curved lip between each raised corner and the centre.
  float grin = max(0.,draw)*spread;
  point.x += (4.8*draw-3.9*grin)*corner*u;
  point.y += 3.3*grin*bell((abs(u)-.68)/.41)*bell(height/25.);
  // The lip corners stay supported as the jaw falls. Opening an A
  // carries them down more than a spread E, even at the same gape.
  float relax = mandible.x*(1.-spread)*(1.-pucker);
  // The corner is a shared anchor. Its vertical travel is only a
  // fraction of the chin's excursion and a smile braces it further.
  float carry = (3.8*mandible.x+2.45*relax)*(1.-.46*max(0.,draw));
  point.y += (carry-9.4*draw-.85*wide)*corner;
  point.x -= 2.4*relax*corner*u;
  // The resting mouth line curves down at either end. Project it onto
  // a flatter arc as the lips purse, preserving the tilt of this face.
  float slope = lipArc.x;
  float arc = mouthFrame.y+slope*u+(lipArc.y+lipArc.z*u*u);
  float flatten = (1.-smoothstep(.76,1.36,abs(u)))*bell(height/28.);
  float tension = min(.96,.94*roundness+.58*jaw+.15*wide);
  point.y += (arc-(rest.y-height))*tension*flatten;
  // A small roll exposes the wet margin. Only the soft part of the lip
  // leads the chin. The jaw joint is independent of the lip seal.
  float roll = aperture*bell(height/10.)*(.48*jaw+.77*roundness);
  point.z += 4.*evert*midLip*bell((height-8.)/7.);
  point.y += 1.6*evert*midLip*bell((height-10.)/9.);
  point.z += (3.6-1.9*lower*dental*smoothstep(.01,.12,jaw))*roll;
  point.y += (lower-.5)*1.62*roll*smoothstep(.01,.12,jaw);
  if (band==3.) {
    // The lip edges turn away into the mouth. This surface recedes
    // behind both margins and disappears entirely at a closure.
    // A deep recess in a tiny opening crosses the opposite lip when
    // projected from the side. Bound its slope as the lips meet.
    float inner = smoothstep(0.,.28,min(v,1.-v))*min(1.,gap/19.);
    point.z -= 5.6*inner;
    point.x -= 1.6*inner*jawJoint.w;
  }
  // The cheeks rise beside the nose. Pulling the skin directly
  // beneath it up with them folds the mesh across the philtrum.
  float lateral = mix(.18,1.,smoothstep(.62,1.62,abs(u)));
  // Leave the pad at the nasal wing on the upper lip's clock.
  // Only the outer cheek trails the spread of the mouth.
  float padPull = mix(wide,supportPull,smoothstep(.85,1.48,abs(u)));
  float lift = lateral*(smile+.17*padPull)*bell((abs(u)-1.23)/.86)*bell((height+54.)/52.);
  point.y -= 9.*lift;
  point.x += u*2.8*lift;
  point.z += lift*6.4-2.8*mandible.x*bell((abs(u)-1.08)/.52)*bell(height/50.);
  float fold = bell((abs(u)-1.13)/.49)*bell((height+19.)/33.);
  point.y += 2.8*mandible.x*fold;
  point.z -= (4.7*roundness-2.2*smile)*fold;
  // Smile tension wraps the cheek from the wing of the nose around
  // the mouth. Draw the crease inwards and raise the pad outside it.
  // The nasal attachment already fades with speechWeight. A second
  // cutoff here would pile up the tissue under the far nostril.
  float path = abs(u)-1.21-.009*height;
  float pull = (.57*smile+.19*tissue.x+.14*padPull-.19*roundness)
    *bell((height+21.)/41.);
  float groove = bell(path/.25)*pull*(1.-.36*portrait.y);
  float pad = bell((path-.4)/.52)*pull;
  point.z += 4.4*pad-1.9*groove;
  point.y -= 4.6*pad;
  point.x += 2.4*u*pad;
  // Roll the lip margins inward during a silent press. Share the seam,
  // and let it go before the lips part to avoid fighting articulation.
  float press = min(.96,mood.y+.51*shaping.w)*(1.-smoothstep(.0,.29,jaw))*midLip*bell(height/17.);
  point.y -= .26*height*press;
  point.z -= 3.1*press;
  // Apply the same falloff to displacement and wrinkle lighting. Apply
  // the rigid skull transform afterwards, including the whole nose.
  float speech = speechWeight(rest.xy);
  float lowerFace = smoothstep(4.,48.,lash-span)*speech;
  // Leave room for the cheek pad to rise inside the silhouette.
  point.x = mix(point.x,neutral.x,.54*smoothstep(.9,1.5,abs(u)));
  float mobile = 1.-smoothstep(85.,106.,localPoint.y);
  point = mix(neutral,point,skin*lowerFace*mobile);
  float jawline = jawSkin*lowerFace;
  point += bone*jawline*hinge;
  // Pass the actual aperture to the ray caster in skull coordinates.
  // Unproject before nod and yaw so the teeth stay fixed behind the lips.
  vec2 local = (point.xy-362.)/(1.-point.z/1440.)+362.;
  float centerX = rest.x-u*mouthFrame.x;
  oral = vec3((local.x-centerX)*55./mouthFrame.x,local.y-mouthFrame.y,gap);

  // The eye is an independent joint. Its margins must meet even on the
  // far temple where a stray strand of hair reduces the cheek weight.
  // An upward-facing portrait needs a neutral offset. The correction for that camera is
  // part of her neutral sightline, not a look down at the instruments.
  float down = clamp(orbit.w-browFit.w,-.3,.81);
  float bridge = ridge.x;
  float sideSign = smoothstep(-17.,17.,rest.x-bridge)*2.-1.;
  float outer = sideSign*acrossEye;
  float browWeight = browFit.z;
  float liftBrow = (brow+.5*sideSign*orbit.z)*browWeight;
  brow = liftBrow-.5*orbit.y*outer*browWeight;
  // An audio solve often holds the eyes wide for an entire sentence.
  // Let the lower lid relax rather than pulling it down with the upper.
  float tensionLid = max(0.,orbit.x);
  float widening = min(0.,orbit.x);
  // Concern raises the inner margin while the outer lid stays heavy.
  // The lower lid rises on the smiling side with the cheek pad below.
  float worry = max(0.,mood.x);
  float follow = clamp(.034+.31*down+.22*tensionLid+.14*widening-.094*brow
    +worry*(.113*outer-.044),-.074,.38);
  float cheerful = max(0.,lips.w+.45*tissue.z*sideSign);
  float lowerLid = clamp(.19*tensionLid+.055*widening-.104*down
    +.215*cheerful*(.79+.51*outer)+.038*worry,-.093,.245);
  // Close over the posed globe. A fixed contact curve would push a
  // smiling lower lid back down and relax the cheek during every blink.
  // Keep the canthi pinned and share the same seam on all three meshes.
  float clearance = min(.20*span,lowerLidRest*eye);
  float waterline = (1.-lowerLid)*span+clearance;
  float contactLine = min(lid.w,waterline-.08*(waterline-follow*span));
  float top = mix(follow*span,contactLine,blink);
  float bottom = mix(waterline,contactLine,blink);
  relief = vec4((pad*.067-groove*.16)*lowerFace,roll*lowerFace,0.,0.);
  float slide = 0., depthChange = 0.;
  // The corners have skin inside the opening. Shut lids leave no room
  // for it, so it folds onto the line where they meet.
  float folding = step(.001,span)*smoothstep(.4,.95,blink);
  if (band==0.) {
    float unroll = 1.-smoothstep(0.,26.,-lash);
    slide = top*unroll-max(0.,lash)*folding;
    // Let the moving fold ride the curvature of the cornea. Its
    // displacement vanishes at the lash seam and the fixed brow.
    float foldTravel = unroll*(1.-unroll)*sin(3.14159265*blink);
    depthChange = eye*(1.7*blink*unroll+3.8*foldTravel);
    // Preserve the lash roots at the moving edge. Reconstruct the
    // newly exposed lid from skin, without elongating the lashes.
    relief.z = top-lash-slide;
    // The brow stays over the socket. Restore its resting coordinates
    // behind the exposed lid, keeping the lash roots on the moving edge.
    float fixedBrow = smoothstep(.05,.73,blink)*smoothstep(15.,30.,relief.z);
    st.y += slide*fixedBrow;
    relief.w = blink*(1.-smoothstep(.78,1.28,abs(lid.z)));
    relief.y = rest.y-lash+span;
    expression.x = rest.y-lash;
  } else if (band==1.) {
    // Evaluate the shared edges exactly as the adjoining eyelids do.
    slide = v==0. ? top : v==1. ? bottom-span : mix(top,bottom,v)-lash;
    st.y += slide;
    relief.y = rest.y-lash;
    relief.z = v*(bottom-top);
    depthChange = 1.7*blink*eye;
    if (v>0. && v<1.) depthChange += eye*2.7*(1.-blink)*sin(3.14159265*v);
  } else if (band==2.) {
    float liftLid = 1.-smoothstep(0.,18.,lash-span);
    slide = (bottom-span)*liftLid+max(0.,span-lash)*folding;
    depthChange = 1.7*blink*eye*liftLid;
    // Distance below the moving edge and the original roots of
    // the upper lashes, for the last part of the blink.
    relief.z = lash+slide-bottom;
    relief.y = rest.y-lash;
    relief.w = bottom-top;
  }
  // Reproject around the eye itself, so corneal relief does not pull
  // the wet margin outward on either side of a blink.
  place = rest.xy+vec2(0.,slide);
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
  float ridgeMask = orbitMask*smoothstep(1.,16.,-lash)*(1.-smoothstep(53.,79.,-lash));
  // Arch around the brow bone, independently of the steeper curve at
  // the two lash corners. The inner and outer lifts share one range of
  // motion, even when concern and surprise occur on the same syllable.
  float along = abs(rest.x-bridge)-browFit.x;
  float browSlope = smoothstep(-48.,48.,along)*2.-1.;
  float frontalis = (liftBrow-.43*orbit.y*browSlope*browWeight)*bell(along/53.);
  float gather = mood.x*browWeight*bell((rest.x-bridge)/57.);
  // A stable brow arch follows the supraorbital ridge, independent of
  // small peaks in the photographed lashes underneath it.
  float browY = ridge.y+ridge.w*(rest.x-ridge.z);
  float heightBrow = rest.y-browY-.0035*along*along;
  float range = browFit.y;
  float elevation = (10.4-.8*sideSign)*frontalis+8.1*gather;
  float travel = ridgeMask*bell(heightBrow/29.);
  point.y -= range*tanh(elevation/range)*travel;
  // Relax a resting frown, retaining the inner brow raise and
  // cheek response of the performance under the fringe.
  if (portrait.y>0.) {
    point.y -= portrait.y*1.3*travel*bell((along-9.)/30.);
    point.y -= portrait.y*2.32*corner*lowerFace*skin*(1.-pucker)*(1.-smoothstep(.06,.35,-smile));
  }
  point.x -= sideSign*(3.6*abs(gather)-3.*min(frontalis,0.))*travel;
  point.z += (2.*abs(gather)-2.1*frontalis)*travel;
  // The outer canthus rides on a raised cheek. A soft compression
  // below the orbital bone keeps a squint from reading as a blink.
  float bag = orbitMask*eye*bell((lash-span-14.)/11.)*smoothstep(0.,9.,lash-span);
  float pinch = bag*(tensionLid+.62*cheerful)*speech;
  point.y -= 2.65*pinch;
  point.z += 3.1*pinch;

  projectPose(point);
}`;

export const actorFragment = `#version 300 es
precision highp float;
uniform sampler2D plate;
uniform float dental;
centroid in vec3 oral;
in vec2 lipCoord;
uniform vec4 lips;
uniform vec3 mandible;
uniform vec4 look;
uniform vec2 headTurn;
uniform vec3 posture;
uniform vec2 region;
uniform vec4 portrait;
uniform vec4 optics;
uniform float softness;
uniform vec4 irises[2];
uniform vec4 catchlights[2];
uniform vec2 diode;
uniform vec4 teeth;
uniform vec4 ridge;
in vec2 st;
in vec2 place;
centroid in vec3 maskPoint;
centroid in float socket;
in float muscle;
centroid in vec4 relief;
in vec3 position;
in vec3 neutral;
centroid in vec4 expression;
flat in float surface;
uniform vec2 pivot;
uniform bool isolate;
uniform vec2 inspection;
uniform float radioFeed;
uniform vec2 sourceDirection;
uniform vec3 sourceColor;
uniform vec3 cabinFill;
uniform sampler2D silhouette;
uniform float silhouetteLod;
uniform vec3 skullOrigin;
uniform highp sampler2DArray fields;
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
  uv.x = (uv.x+region.x)/region.y;
  return textureLod(plate,uv,0.).rgb;
}

// The light on the skin around a point, without its creases and pores.
// It averages seven samples along the row, \`spread\` apart.
vec3 lightOnSkin(vec2 point, float spread) {
  vec3 sum = vec3(0.);
  float weight = 0.;
  // The first level whose texels are six portrait units wide.
  float lod = log2(float(textureSize(plate,0).y)*6./724.);
  for (int i=-3; i<=3; i++) {
    vec2 uv = (point+vec2(spread*float(i),0.))/724.;
    uv.x = (uv.x+region.x)/region.y;
    float share = bell(float(i)/2.4);
    sum += share*textureLod(plate,uv,lod).rgb;
    weight += share;
  }
  return sum/weight;
}

float softMin(float a, float b, float width) {
  float h = max(0.,width-abs(a-b))/width;
  return min(a,b)-h*h*width*.25;
}

// The skin of the upper lid at a place that the open eye does not show.
// Its light belongs to the place: a smooth passage from the skin above
// the open lashes to the skin of the lower lid. Only the pores ride on
// the lid. \`sill\` is the lower lid, \`rise\` the distance to the edge.
vec3 closedLid(float lashes, float sill, float rise, float roundness) {
  // These arches are flatter than the lashes themselves, so that the
  // light does not step at the corners of the eye.
  float opening = sill-lashes;
  float tips = sill-28.-.55*opening, roots = sill-20.-.34*opening, lower = sill+13.;
  float spread = 2.+5.*smoothstep(tips,roots+12.,place.y);
  vec3 above = lightOnSkin(vec2(st.x,softMin(place.y,roots,7.)),spread);
  // Long lashes darken the skin they cross. Take the light above them.
  vec3 higher = lightOnSkin(vec2(st.x,tips),spread);
  above = mix(above,higher,smoothstep(tips,tips+4.,place.y)*smoothstep(-.015,.03,higher.g-above.g));
  vec3 below = lightOnSkin(vec2(st.x,lower),spread);
  vec3 light = mix(above,below,smoothstep(roots,lower,place.y));
  // The lid bulges over the globe. Flat again at both of its edges.
  float t = clamp((place.y-tips)/max(1.,place.y+rise-tips),0.,1.);
  light *= 1.+.085*roundness*16.*t*t*(1.-t)*(1.-t);
  // The cheek under the near eye has pores and no crease or lash.
  float across = st.x-(st.x<ridge.x ? irises[0].x : irises[1].x);
  vec2 cheek = (irises[0].xy+vec2(.7*across-8.,54.+rise))/724.;
  cheek.x = (cheek.x+region.x)/region.y;
  vec3 pores = textureLod(plate,cheek,0.).rgb/max(vec3(.02),textureLod(plate,cheek,1.2).rgb);
  vec3 lid = light*clamp(pores,.95,1.05);
  // Further up the portrait already shows this skin.
  return mix(atlas(place),lid,smoothstep(tips-6.,tips+2.,place.y));
}

${cornea}

// Plate measurements differ even between the two sides of one face.
// The sightline to the player is just below the original camera.
vec3 gaze(vec3 original) {
  bool right = st.x>ridge.x;
  vec4 iris = right ? irises[1] : irises[0];
  vec4 reflection = right ? catchlights[1] : catchlights[0];
  vec2 highlight = reflection.xy, bias = reflection.zw;
  // Limit the downward arc in the low-angle close-ups so the eyelid
  // follows a glance without swallowing the entire lower iris.
  float gazeDrop = ${gazeArc.portraitLow.toFixed(4)}-.11*smoothstep(.27,.77,look.y);
  vec2 arc = vec2(${gazeArc.portraitX.toFixed(4)},optics.y>0. ? ${gazeArc.portraitSideLit.toFixed(4)} : gazeDrop);
  vec2 shift = bias*vec2(1.,optics.y>0. ? 1. : .74)+look.xy*iris.zw*arc;
  shift.x += (right ? -1. : 1.)*.87*max(0.,look.y);
  return eyeSurface(original,iris,highlight,shift,headTurn,expression.y,expression.w,look.z);
}

bool isWire(vec4 field) { return field.b<.36 && field.a<.36; }
vec3 behindWire(vec2 uv,vec4 field,vec2 scale) {
  vec2 banks=field.ba*255.;
  vec3 top=textureLod(plate,uv-vec2(0.,banks.x/scale.y),1.15).rgb;
  vec3 bottom=textureLod(plate,uv+vec2(0.,banks.y/scale.y),1.15).rgb;
  return mix(top,bottom,banks.x/(banks.x+banks.y));
}

// The visible neck ends under the jaw. As it turns away from the light,
// lose high frequencies in the shadow instead of extruding individual
// pores and strands along the throat. buried is in portrait units.
vec3 throatColour(vec2 uv,float buried) {
  float shade=smoothstep(0.,32.,buried);
  float spread=smoothstep(1.,20.,buried);
  vec2 offset=vec2(8.*spread/(724.*region.y),0.);
  vec3 centre=textureLod(plate,uv,1.25+spread).rgb;
  vec3 sides=textureLod(plate,uv-offset,2.7).rgb+textureLod(plate,uv+offset,2.7).rgb;
  return mix(centre,.5*sides,.52*spread)*(1.-.48*shade);
}

${texelsAround}
// The colour of one texel of the torso, with alpha 0 if it has none.
// footprint holds the plate derivatives across one pixel.
vec4 torsoTexel(ivec3 cell,mat2 footprint) {
  vec4 field=texelFetch(fields,cell,0);
  vec2 cells=vec2(textureSize(fields,0).xy);
  vec2 shift=field.ba*255.-128.;
  bool exposed=field.g<.002, donor=length(shift)>.1;
  if (!exposed && !donor) return isolate ? vec4(0.) : vec4(.033,.047,.052,1.);
  vec2 uv=(vec2(cell.xy)+.5+(exposed ? vec2(0.) : shift))/cells;
  uv.x=(uv.x+region.x)/region.y;
  if (exposed) return vec4(textureGrad(plate,uv,footprint[0],footprint[1]).rgb,1.);
  return vec4(throatColour(uv,max(0.,shift.y*724./cells.y)),1.);
}

// What the torso shows where the head hides it in the photograph. The
// colour is premultiplied by alpha, the share of the four nearest texels
// that have a colour.
vec4 behindHead(vec3 layer,mat2 footprint) {
  ivec2 size=textureSize(fields,0).xy;
  TexelsAround near=texelsAround(layer.xy*vec2(size),size);
  vec4 sum=vec4(0.);
  for (int k=0;k<4;k++) sum+=near.share[k]*torsoTexel(ivec3(near.cell[k],layer.z),footprint);
  return sum;
}

void main() {
  vec2 uv = clamp(vec2(st.x,abs(st.y)),vec2(.5),vec2(723.5))/724.;
  uv.x = (uv.x+region.x)/region.y;
  if (inspection.x>0.) {
    if (surface>=10. || (surface==8. && texture(silhouette,uv).g<.5)) discard;
    vec3 normal=normalize(cross(dFdy(position),dFdx(position)));
    float key=max(0.,dot(normal,normalize(vec3(-.5,-.8,.52))));
    color=vec4(vec3(.85,.81,.72)*(.23+.77*key),1.);
    return;
  }
  if (surface==8.) {
    vec3 matte=texture(silhouette,uv).rgb;
    float opacity=matte.g;
    if (opacity<.002) discard;
    vec3 hair=fibres(texture(plate,uv,-.18).rgb,st);
    vec4 owner=textureLod(fields,vec3(st/724.,region.x*2.),0.);
    // A recessed lining behind the radio keeps the cup opaque at
    // grazing angles. Neither its LEDs nor the wire belong to the hair.
    if (isWire(owner) || owner.g>.49) hair=vec3(.035,.032,.031);
    if (isolate) {
      vec3 radial=vec3((st-vec2(364.,224.))/210.,.44);
      hair=cabinLight(hair,normalize(radial),uv);
      float value=dot(hair,vec3(.213,.715,.072));
      hair=mix(hair,.95*mix(hair,vec3(value),.22),radioFeed);
    }
    color=vec4(hair*opacity,opacity);
    return;
  }
  // The capture lens registers the outside of the native skin only.
  // The far cheek and underside can project onto the same texel as the
  // visible jaw. Never show their reversed copy through a cut margin.
  // The far ear can face the lens too, but has no texture of its own
  // in a three-quarter portrait. Exclude the rear quadrant in the
  // bind camera so it never emerges painted with a second cheek.
  // Test ownership at a covered sample. On a thin lip triangle the
  // pixel centre can extrapolate behind the skull and discard a valid
  // sample. Keep centre interpolation for texture and normal derivatives.
  bool farRear=(maskPoint.x-skullOrigin.x)*(ridge.x-skullOrigin.x)>0. && maskPoint.z<skullOrigin.z;
  if (surface<7. && (gl_FrontFacing || farRear)) discard;
  if (surface>=10. && !isolate) {
    // The portrait lens can see beyond the original plate. Reflect the
    // cabin strips at the frame edges without rescaling the costume.
    vec2 border=clamp(362.-abs(st-362.),vec2(-90.),vec2(0.));
    uv+=sign(st-362.)*border/vec2(724.*region.y,724.);
  }
  // Derivatives are undefined inside a branch that depends on the pixel.
  mat2 footprint=mat2(dFdx(uv),dFdy(uv));
  // Under the far jaw the mesh curls away. In a turn it shows the
  // photograph there a second time, mirrored, beside the first. Never draw
  // that copy. Skin that muscles move is exempt: it folds at the lips, and
  // the head behind the fold is hollow. Without that the tip of Minho's
  // beard frays at turn -.41, nod -.25. The near side is exempt too, or the
  // rim of Malik's ear frays at turn .3. Measure the side at a covered
  // sample, or a speck stays outside Minho's jaw at turn -.45.
  bool mirrored=determinant(footprint)>0.;
  bool farJawRim=surface==4. && maskPoint.x>ridge.x && muscle<.01;
  if (mirrored && farJawRim) discard;
  // The cutout is in capture space. A tangent triangle must not
  // average the whole cheek into a pixel outside its silhouette.
  // The torso has triangle edges inside the cloth. There the centroid hops
  // from one triangle to the next, so it reads its maps at the plain point.
  bool body=surface==10.;
  vec2 mapPoint=body ? st : maskPoint.xy;
  vec2 covered=clamp(vec2(mapPoint.x,abs(mapPoint.y)),vec2(.5),vec2(723.5))/724.;
  covered.x=(covered.x+region.x)/region.y;
  vec3 maskData=textureLod(silhouette,covered,silhouetteLod).rgb;
  vec3 layer=vec3(mapPoint/724.,region.x*2.+float(body));
  ivec3 cells=textureSize(fields,0);
  ivec3 address=clamp(ivec3(layer*vec3(vec2(cells.xy),1.)),ivec3(0),cells-1);
  // Bilinear interpolation between opposite donors on a medial axis
  // points back inside the occluder. Select one donor, then filter colour.
  vec4 field=texelFetch(fields,address,0);
  vec2 scale=vec2(cells.xy)*vec2(region.y,1.);
  // Allow a narrow underlap where hair and skin have different
  // parallax. Cull only the interior of the covered scalp. The skin
  // there carries no image of the locks, including during a brow lift.
  if (surface<7. && field.r>.98 && maskData.g>.98) discard;
  float coverage=surface<7. ? maskData.b : 1.;
  if (surface!=7. && surface<10. && (coverage<.002 || maskPoint.y<0.)) discard;

  if (surface==11.) {
    if (isolate) discard;
    // Sample only unobstructed cabin strips on either side of the set.
    // The original hair remains absent even after the skull turns away.
    float v=.45+.58*(uv.y-.45)+.045*sin(uv.x*24.);
    vec3 left=textureLod(plate,vec2((.055+region.x)/region.y,v),6.).rgb;
    vec3 right=textureLod(plate,vec2((.945+region.x)/region.y,v),6.).rgb;
    float clean=smoothstep(0.,.14,min(st.x,724.-st.x)/724.);
    vec3 backdrop=.43*mix(left,right,smoothstep(110.,620.,st.x));
    color=vec4(mix(textureLod(plate,uv,3.).rgb,backdrop,clean),1.);
    return;
  }
  vec4 borrowed=vec4(0.);
  float hidden=0.;
  if (body) {
    // The torso owns its outline. Read it where a texel covers about one
    // pixel, so that a slowly rising shoulder glides instead of stepping.
    float bodyLod=max(0.,silhouetteLod-log2(float(textureSize(silhouette,0).y)/float(cells.y)));
    coverage=textureLod(fields,layer,bodyLod).r;
    hidden=textureLod(fields,layer,0.).g;
    if (hidden>0.) {
      borrowed=behindHead(layer,footprint);
      coverage*=borrowed.a;
    }
    if (coverage<.002) discard;
  }
  if (surface==9. && field.g<.48) discard;
  bool underWire=surface<7. && isWire(field);
  vec2 shift=field.ba*255.-128.;
  bool extend=length(shift)>.1 && surface<7. && !underWire;
  if (surface==7.) {
    vec3 normal=normalize(cross(dFdy(position),dFdx(position)));
    if (normal.z<0.) normal=-normal;
    float shine=pow(max(0.,dot(normal,normalize(vec3(.16,-.69,.65)))),14.);
    float bounce=pow(max(0.,dot(normal,normalize(vec3(-.32,-.93,.18)))),5.);
    vec3 rubber=vec3(.049,.06,.063)*(.45+.66*normal.z);
    color=vec4(rubber+vec3(.105,.13,.136)*shine+vec3(.05,.11,.14)*bounce,1.);
    return;
  }
  vec3 skin = texture(plate,uv).rgb;
  vec3 detail = skin-textureLod(plate,uv,1.23).rgb;
  // Suppress only high-frequency variation on exposed skin. Keep
  // pores at close range and retain catchlights, nostrils and lip relief.
  if (softness>0. && surface<7. && surface!=1. && surface!=3.) {
    vec2 cheek=vec2((abs(st.x-ridge.x)-67.)/42.,(st.y-307.)/40.);
    float flush=exp2(-dot(cheek,cheek));
    float mouth=(1.-smoothstep(.88,1.22,abs(lipCoord.x)))*(1.-smoothstep(18.,34.,abs(lipCoord.y)));
    float exposed=smoothstep(.24,.57,skin.r)*(1.-mouth)*smoothstep(264.,290.,st.y);
    exposed*=1.-.75*bell(lipCoord.x/.92)*bell((lipCoord.y+43.)/36.);
    float weight=softness*exposed;
    vec3 scatter=textureLod(plate,uv,2.24).rgb;
    skin+=weight*(.44*clamp(scatter-skin,-.07,.07)+vec3(.044,.04,.044)+flush*vec3(.045,.006,.016));
    detail*=1.-weight;
  }
  skin += clamp(.20*detail,-.034,.034);
  if (hidden>0.) {
    skin=mix(skin,borrowed.rgb/borrowed.a,hidden);
  } else if (underWire) {
    skin=behindWire(uv,field,scale);
    detail=vec3(0.);
  } else if (surface<7. && (extend || max(field.r,field.g)>.5)) {
    // The scalp is in shadow beneath the groom. Only the independent
    // hair geometry owns fibre colour, and only the cup owns its LEDs.
    float distance=length(shift)*724./scale.y;
    vec3 shade=vec3(.046,.03,.026);
    skin=extend ? mix(textureLod(plate,uv+shift/scale,1.45).rgb,shade,smoothstep(2.,16.,distance)) : shade;
    detail=vec3(0.);
  } else if (surface!=3. && surface!=1. && surface!=10.) {
    skin=fibres(skin,st);
    if (optics.y>0. && surface==0.) {
      // Clean the source fringe from the forehead under the loose
      // groom. Continue clean forehead skin up behind the bangs.
      float bridge=1.-smoothstep(3.,15.,abs(st.x-ridge.x));
      float edge=ridge.y-13.+15.*bridge;
      float forehead=(1.-smoothstep(edge-6.,edge+6.,st.y))*smoothstep(335.,400.,st.x)
          *(1.-smoothstep(492.,531.,st.x));
      vec2 donor=vec2(423.,171.)+.085*(st-vec2(443.,172.));
      vec3 tint=textureLod(plate,vec2((region.x+donor.x/724.)/region.y,donor.y/724.),1.55).rgb;
      float light=.68+.32*smoothstep(115.,196.,st.y);
      skin=mix(skin,tint*light,forehead);
    }
  }
  if (surface==3.) {
    // At contact the opening has the same colour as the adjoining
    // rolls. Reveal the cavity continuously as the margins separate.
    float part=smoothstep(.12,2.6,oral.z);
    skin=mix(textureLod(plate,uv,0.).rgb,cavity(expression.x,expression.y,oral),part);
  }
  if (surface==1.) skin = gaze(skin);
  // How much of this point is lid that the portrait does not show.
  float unrolled = 0.;
  // From half shut to shut the gap between the lids closes to a line.
  float shut = smoothstep(.55,1.,look.z);
  if (surface==0. && relief.w>.001 && relief.z<42.) {
    // Lashes rotate out of view over the globe. A band of skin
    // unrolls behind their roots. It ends above the lash tips, where
    // the skin no longer moves and both pictures are the same.
    float d = relief.z;
    float root = mix(smoothstep(.55,2.45,d),smoothstep(-.1,.7,d),shut*smoothstep(0.,.3,expression.w));
    unrolled = root*(1.-smoothstep(26.,34.,expression.x-place.y))*smoothstep(.08,.81,relief.w);
    skin = mix(skin,closedLid(expression.x,relief.y,d,expression.w),unrolled);
    detail *= 1.-unrolled;
    skin *= 1.-.22*relief.w*(1.-shut)*bell((d-.63)/1.15);
  }
  if (socket>0. && (surface==1. || surface==2.) && relief.z<11. && look.z>.18) {
    // Upper lashes sweep across the cornea before reaching the lower
    // lid. Continue their shadow across both surfaces without a pop.
    float roll = smoothstep(.18,.82,look.z)*smoothstep(.005,.42,expression.w);
    float d = relief.z+(surface==2. ? relief.w : 0.);
    float fan = expression.z*(st.x>ridge.x ? 1. : -1.);
    vec2 root = vec2(st.x-.34*expression.z*d,relief.y);
    vec3 lash = atlas(root-vec2(0.,.62+1.12*d));
    vec3 tissue = atlas(root-vec2(0.,12.));
    float density = clamp(1.-lash.r/max(.09,tissue.r),0.,1.);
    float tips = 1.-smoothstep(1.65,8.1+2.2*fan,d);
    // The painted roots are one dark band, which would hold a shut eye
    // open. Keep a soft shade under the line and the single lashes. On
    // dark skin the gaps between them are glints, not lashes.
    vec2 strand = root-vec2(0.,3.+1.12*d);
    vec3 beside = lightOnSkin(strand,2.);
    float single = smoothstep(.12,.5,1.-atlas(strand).r/max(.05,beside.r))*smoothstep(.15,.4,beside.r);
    skin *= 1.-socket*roll*tips*mix(.23+.73*density,.2*exp2(-d*d/5.)+.4*single,shut);
  }
  if (surface==0. || surface==2.) {
    float margin = surface==0. ? 1.-expression.y : expression.y;
    float lash = exp2(-margin*margin*(surface==0. ? 38000. : 8300.));
    float contact = exp2(-relief.z*relief.z/.45)*smoothstep(0.,.2,expression.w);
    skin *= 1.-socket*mix(.54*look.z*expression.w*lash,.66*contact,shut);
  }
  vec3 n = normalize(cross(dFdy(position),dFdx(position))+vec3(0.,0.,.00001));
  vec3 original = normalize(cross(dFdy(neutral),dFdx(neutral))+vec3(0.,0.,.00001));
  vec3 key = normalize(vec3(.86,-.59,.4));
  vec3 bounce = normalize(vec3(-.86,.26,.39));
  vec3 halfVector = normalize(key+vec3(0.,0.,1.));
  // At the fixed corners a steep change of slope on the moving lid
  // would throw a false vertical band of light onto the nose.
  if (optics.y>0. && surface==0.) {
    float corner = (1.-smoothstep(.14,.78,expression.w))*(1.-smoothstep(16.,36.,relief.z));
    n = normalize(mix(n,original,corner*smoothstep(.02,.77,look.z)));
  }
  // The lid already has the light of its place. The few triangles
  // that fold beneath it would only add their facets.
  n = normalize(mix(n,original,unrolled));
  // At the wet edge a triangle can turn edge-on within one sample.
  // The photographed lighting is the limit at grazing incidence.
  float facing=smoothstep(.025,.26,min(abs(n.z),abs(original.z)));
  float light = facing*dot(n-original,key)*(1.-.63*softness);
  float spec = (pow(max(dot(n,halfVector),0.),19.)-pow(max(dot(original,halfVector),0.),19.))*(1.-.64*softness);
  if (surface!=3. && surface!=1.) {
    vec2 at=st-vec2(423.,263.);
    skin=complexion(skin,at,lipCoord,muscle*(1.-softness*.65),n);
    // The fold under the brow deepens with a frown. With a lifted brow,
    // the smaller creases in the forehead catch the grazing light.
    float crease = bell((st.y-155.)/32.)*bell((st.x-431.)/87.);
    float frown = bell((st.x-437.)/24.)*bell((st.y-182.)/29.);
    skin += detail*muscle*(max(look.w,0.)*crease-min(look.w,0.)*frown)*.62;
    // Offset only the change from the photographed light. Keep the
    // colour and grain of the original face on every unposed surface.
    float fill = facing*dot(n-original,bounce);
    vec3 diffuse = vec3(.37,.31,.28)*light+vec3(.038,.13,.183)*fill;
    skin *= 1.+muscle*(clamp(diffuse*.55,vec3(-.115),vec3(.115))+relief.x);
    vec3 sheen = vec3(.084,.065,.048)*spec*facing;
    sheen += vec3(.014,.038,.055)*fill*(1.-smoothstep(.09,.59,skin.r));
    if ((surface==2. || surface==4.) && abs(lipCoord.x)<1.) {
      // The photographed seam includes reflected light from both rolls.
      // As they separate that reflection would split into two sharp
      // highlights. Turn the wet edges into the same shadow as the cavity.
      float inside = 1.-smoothstep(.74,1.,abs(lipCoord.x));
      float shadow = inside*bell(lipCoord.y/1.42);
      float parted = smoothstep(.01,.19,lips.x);
      skin -= shadow*max(detail,vec3(0.));
      skin = mix(skin,min(skin,vec3(.18,.054,.058)),shadow*(.32+.45*parted));
    }
    if (surface==4. && abs(lipCoord.x)<1.) {
      // The damp lip rolls under a fixed light. Suppress the baked-in
      // pinpoints as it turns, then resolve the moving reflection on
      // the ridge, broken by the fine vertical creases of the skin.
      // A cheek triangle can straddle the band boundary. Its other
      // vertices carry eyelid data in relief.zw, never lip moisture.
      float moisture=max(0.,1.-lipCoord.x*lipCoord.x)*smoothstep(0.,2.,lipCoord.y);
      float edge = lipCoord.y-7.6+4.1*relief.y-2.7*lips.x;
      float angle = expression.x-.14+.55*posture.y+.23*lips.z;
      float film = moisture*bell(edge/6.7);
      float gloss = bell(edge/2.1)*bell(angle/.42);
      float grain = clamp(.7+7.*detail.r,.12,1.36);
      // Reflections baked into the texture stay on the original ridge.
      // Filter their bright peaks there, even when the moving highlight
      // above has rolled away from that part of the lower lip.
      float ridgeLight = moisture*bell((lipCoord.y-9.5)/8.);
      float glint = smoothstep(.16,.38,skin.g);
      skin -= ridgeLight*max(vec3(0.),detail-.012)*(.56+.64*glint);
      sheen += film*vec3(.095,.064,.053)*gloss*grain;
      skin *= 1.-.14*moisture*(lips.z+.43*lips.x)*bell((lipCoord.y-21.)/5.);
    }
    skin += muscle*sheen*smoothstep(.066,.39,skin.r);
    if (optics.z>0. && muscle>0.) {
      // Register the fill to each socket in the neutral mesh. It follows
      // the cheek through a smile without tracking the rotating eyeball.
      vec4 iris = st.x<ridge.x ? irises[0] : irises[1];
      vec2 local = (st-iris.xy)/iris.zw;
      float below = smoothstep(1.,2.1,local.y);
      float bridge = smoothstep(0.,32.,abs(st.x-ridge.x));
      float skinLight = muscle*optics.z*bridge*smoothstep(.22,.50,skin.r)*(1.-smoothstep(.81,1.,skin.r));
      float socket = below*bell(local.x/3.35)*bell((local.y-2.25)/1.73);
      float cheek = bell((local.x+.26)/3.8)*bell((local.y-5.)/3.45);
      skin += skinLight*(vec3(.048,.043,.041)*socket+vec3(.059,.017,.030)*cheek);
    }
    if (optics.w>0. && abs(lipCoord.x)<1.) {
      // Use the photographed pigment and the two lip rolls. The tint
      // travels with the margins and never crosses onto teeth or tongue.
      float roll = lipCoord.y<0. ? -lipCoord.y/14. : lipCoord.y/20.;
      float border = roll+.64*lipCoord.x*lipCoord.x;
      float pigment = smoothstep(.11,.26,skin.r-skin.g);
      float tint = pigment*(1.-smoothstep(.64,1.15,border))*(1.-smoothstep(.73,1.,abs(lipCoord.x)));
      skin += muscle*optics.w*tint*vec3(.073,-.009,.029);
    }
    if (optics.y>0.) {
      // Window bounce across the cheekbones. Keep the texture's own
      // freckles, tiny shadows, and the shape of the lower lid.
      vec2 cheek = vec2((abs(st.x-451.)-65.)/46.,(st.y-299.)/43.);
      float bounceLight = muscle*exp2(-dot(cheek,cheek))*smoothstep(.23,.56,skin.r);
      skin += vec3(.036,.023,.021)*bounceLight*(.81+.34*max(0.,lips.w));
    }
  }
  // Blue instrument bounce and warm key roll across the glass and metal.
  float rim = max(0.,skin.b-skin.r*.85);
  skin += vec3(.01,.09,.115)*rim*(.5+.24*posture.z+.18*posture.y)*(1.-smoothstep(400.,476.,st.y));
  if (portrait.w>0. && surface==9.) {
    vec2 led = (st-diode)/vec2(22.,30.);
    skin += vec3(.11,.46,.59)*exp2(-dot(led,led))*(.22+.27*posture.z);
  }
  if (isolate) {
    float opacity = (surface<7. || body ? coverage : maskData.r)*step(0.,maskPoint.y);
    skin = cabinLight(skin,n,uv);
    float value = dot(skin,vec3(.213,.715,.072));
    skin = mix(skin,.95*mix(skin,vec3(value),.22),radioFeed);
    // The fade belongs to the frame. The cloth moves through it.
    vec2 frame = 362.+(position.xy-362.)/(1.-position.z/1440.);
    float side = abs(frame.x-362.)/362.;
    float taper = frame.y+108.*side*side;
    opacity *= (1.-smoothstep(604.,716.,taper))*(1.-smoothstep(.79,1.,side));
    // Keep the collar opaque. A soft shadow behind the shoulders
    // attenuates bright scenery as the clothing falls out of frame.
    vec3 shade = vec3(.012,.023,.045);
    skin = mix(skin,shade,.74*smoothstep(portrait.z,689.,taper));
    float shadow = .48*bell(side*1.27)*bell((frame.y-592.)/104.)*smoothstep(504.,594.,frame.y)
      *(1.-smoothstep(.70,1.,side))*(1.-smoothstep(594.,717.,frame.y));
    // The shadow ends with the cloth. Without this it would switch on
    // along the soft outline of a moving shoulder.
    float backing = body ? coverage : 1.;
    color = vec4(skin,1.)*opacity + vec4(shade,1.)*(shadow*(backing-opacity));
    return;
  }
  color = vec4(skin*coverage,coverage);
}`;
