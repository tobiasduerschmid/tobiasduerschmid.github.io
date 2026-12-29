import { noseShader } from './nose-paint.mjs';
import { partsShader } from './face-parts.mjs';
import { eyeball, irisOverLid } from './eyes.mjs';
import { gazeArc, headCarry, lowerLidGives } from './pose-units.mjs';
import { hemSurface, mandibleShader } from './skeleton.mjs';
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
layout(location=7) in vec3 outward;
layout(location=8) in vec3 onSkin;
// Skin that a nose hides at rest has no paint of its own. It borrows some from this
// far away in the picture.
layout(location=9) in vec2 borrowed;
// Where its colour comes from: on the side of the nose, on the cheek, and how much
// from the cheek.
layout(location=10) in vec4 toneAt;
layout(location=11) in float toneShare;
// How much nearer the skin lies on the soft relief that the cabin lights.
layout(location=12) in float softer;
layout(location=13) in vec2 onNose;
out vec3 soft;
out vec4 toneFrom;
out float cheekShare;
// How far a turn has brought skin into sight for which the painting has no paint.
out float opening;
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
// How far free hair is behind the turn and the nod of the head, in units of the pose.
uniform vec2 hairLag;
// How far the shoulders have turned, in units of the turn of the head.
uniform float trunk;
// How far a surprise has opened the eyes and lifted the brows beyond what a feeling does, 0 to 1.
uniform float awake;
// The muscles between the brows, if they are played by themselves: how much tighter they are than in the painting (-1 is a
// painted frown that has let go), whether they are played, and how tight they are in all, 0 to 1.
uniform vec3 knit;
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
// How far the lower neck has turned, and the head on top of it (neck.mjs).
uniform mat3 neckTurn, skullTurn;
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
// Which way the skull faces under this place of the skin, at rest.
out vec3 skullFacing;
// The place on the skin itself, and how far the painting shows too little of it.
out vec3 skinPlace;
out vec2 nosePlace;
centroid out vec4 expression;
flat out float surface;
mat2 turn(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
float bell(float a) { return exp2(-a*a); }
${mandibleShader}
${irisOverLid}
uniform vec4 jawJoint;

// Back-project onto the fitted head so the rest pose lines up exactly
// with the portrait and parallax is proportional to camera-space depth.
vec3 projected(vec3 p) {
  return vec3(362.+(p.xy-362.)*(1.-p.z/1440.),p.z);
}

// How much nearer hair and a headset count than they are when parts cover each
// other.
const float hairFirst=40., gearFirst=80.;

// Reframe about the base of the face. Keep room for the crown
// while holding the jaw, microphone and collar at their usual height.
const float anchor=420.;
float portraitScale() { return isolate ? 1. : 1.-headroom/anchor; }

// Where the lower neck carries a point.
vec3 onNeck(vec3 point) {
  vec3 base=projected(neckBase);
  return neckTurn*(point-base)+base;
}

// How far the throat follows the lower neck: fully at the jaw, not at all
// at the collar or on the shoulders. The torso is flat, so give the skin
// the depth of a round neck. A flat one would barely move in a turn.
vec2 throatTravel(vec2 p) {
  float collar=portrait.z, across=p.x-neckBase.x;
  float follow=(1.-smoothstep(throat.y-55.,collar,p.y))*(1.-smoothstep(118.,205.,abs(across)));
  float side=across/124.;
  float depth=neckBase.z+62.+124.*sqrt(max(0.,1.-side*side));
  vec3 moved=onNeck(projected(vec3(p,depth)));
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
  // Shoulders that turn go to the side in front of the spine, the far one less than the near one, and the side to
  // which they turn sinks back and a little down.
  float round=(p.x-362.)/362., aside=trunk*.279*body*smoothstep(throat.y-40.,throat.y+50.,p.y);
  return edge*vec2((p.x-362.)*grow+aside*(128.-70.*round*round), body*(-chest.x+5.8*chest.y)+(p.y-362.)*grow+aside*26.*round)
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
  vec3 top=projected(neckTop);
  vec3 onSkull=skullTurn*(point-top)+onNeck(top)
    +vec3(0.,-${headCarry.toFixed(4)}*chest.x+5.8*lean,1.52*breath+24.*lean);
  point=mix(onChest,onSkull,followHead);
  // Gravity deflects only free lengths relative to their tilted roots.
  // Equilibrium is deterministic after a seek, even at a low frame rate.
  if (rest.w==8.) point.xy+=mouth.x*vec2(5.*nod+8.*mood.z-16.*hairLag.x,-6.*hairLag.y), point.z+=mouth.x*(13.*nod-3.*yaw);
  if (inspection.x>0.) {
    point-=vec3(pivot,0.);
    point.xz=turn(inspection.y)*point.xz;
    point=point*.90+vec3(362.,295.,0.);
  }
  position = point;
  float depth = 1440.-point.z;
  vec2 lens = (point.xy-362.)*1440./362.;
  // Hair lies as deep as the skin under it and still covers it.
  float order = depth-(rest.w==8. ? hairFirst : rest.w==7. ? gearFirst : 0.);
  gl_Position = vec4(lens.x,-lens.y,(order-1210.)*depth/order,depth);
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
  skullFacing=outward;
  skinPlace=onSkin;
  nosePlace=onNose;
  opening=0.;
  soft=projected(vec3(rest.xy,rest.z+softer));
  toneFrom=toneAt;
  cheekShare=toneShare;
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
  // At rest it is out of sight, and the picture stays the painting. As it comes into
  // sight it takes the borrowed paint.
  vec3 farSide = -sign(anatomy[0].z)*normalize(anatomy[0]);
  float coming = max((skullTurn*outward).z-outward.z,(skullTurn*farSide).z-farSide.z);
  // Fill and borrowed colour must arrive together. A hidden vertex at
  // the tear duct shares triangles with the painted lid. Keep its own
  // coordinates there so a cheek sample cannot run through the corner.
  float revealed = smoothstep(0.,.045,coming);
  opening = onSkin.z*revealed;
  st = rest.xy+borrowed*revealed*smoothstep(-14.,-4.,localPoint.y);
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
  float grin = max(0.,draw)*spread, joy = max(0.,draw), droop = max(0.,-draw);
  // One muscle runs from each corner up to the cheekbone, another one down to the
  // jaw and a little outwards. The lips hang between the two corners as an even
  // arc: their middle hardly moves, and the corners do not break off.
  // Blend through the corner. The line must keep its slope where
  // the pull of the lip gives way to the pad of the cheek.
  float bow = (isolate ? smoothstep(.0,1.18,abs(u)) : min(1.,u*u))
    *bell(max(0.,abs(u)-1.)/.62)*bell(height/35.);
  point.x += (4.8*joy-3.9*grin+1.3*droop)*corner*u;
  point.y += 3.3*grin*bell((abs(u)-.68)/.41)*bell(height/25.);
  // The lip corners stay supported as the jaw falls. Opening an A
  // carries them down more than a spread E, even at the same gape.
  float relax = mandible.x*(1.-spread)*(1.-pucker);
  // The corner is a shared anchor. Its vertical travel is only a
  // fraction of the chin's excursion and a smile braces it further.
  float carry = (3.8*mandible.x+2.45*relax)*(1.-.46*joy);
  point.y += (carry-.85*wide)*corner-joy*(5.*corner+4.9*bow)+9.8*droop*bow;
  // With sinking corners the chin pushes the lower lip up from below.
  float boss = droop*lower*bell(u/.78)*smoothstep(7.,22.,height)*bell((height-30.)/24.);
  point.y -= 4.2*boss;
  point.z += 3.4*boss;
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
  // A smile that only the mouth shows is a polite one. The cheek rises with it as
  // one pad, up to the lower lid.
  float fullness = smile+.45*joy+.17*padPull;
#ifdef FILMED
  // A rounded vowel can interrupt the smile at the lips in a single
  // syllable. The pad by the cheekbone stays up while the eye smiles.
  float happy = max(0.,smile);
  float gathered = happy*smoothstep(.0,.65,orbit.x+.38*happy);
  fullness += .45*(happy-joy)+.32*gathered;
#endif
  float lift = lateral*fullness*bell((abs(u)-1.23)/.86)*bell((height+54.)/52.);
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
  float pull = (.57*smile+.3*joy+.19*tissue.x+.14*padPull-.19*roundness)
    *bell((height+21.)/41.);
  float groove = bell(path/(isolate ? .32 : .25))*pull*(1.-.36*portrait.y);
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
#ifdef FILMED
  // The nasal wings sit above the speech mask. Follow the upper lip's
  // lift and the slower expansion of a breath, leaving the tip, bridge
  // and lip seal anchored. Measure each side on its own portrait.
  float wingX = (2.*rest.x-nose.x-nose.y)/(nose.y-nose.x);
  float wingY = (rest.y-nose.z)/nose.w;
  float ala = skin*bell((abs(wingX)-.85)/.48)*bell((wingY+.42)/.61)
    *(1.-smoothstep(.12,.65,wingY));
  float spreadNose = 1.35*(posture.z-.5)+1.8*happy+.82*tissue.x;
  point.x += ala*clamp(wingX*1.6,-1.,1.)*spreadNose;
  point.y -= ala*(1.9*happy+1.25*tissue.x+.65*gathered);
  // A quiet lip press bunches the chin first, then releases as speech
  // starts. The dent below the lower lip stays clear of both margins.
  float chin = max(0.,mood.y)*(1.-smoothstep(.01,.23,mandible.x))
    *bell(u/.63)*bell((height-41.)/18.)*smoothstep(18.,32.,height)*jawline;
  point.y -= 2.8*chin;
  point.z += 2.2*chin;
#endif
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
  float follow = -.085*awake*eye+clamp(.034+.31*down+.22*tensionLid+.14*widening-.094*brow
    +worry*(.113*outer-.044),-.074,.38);
  float cheerful = max(0.,lips.w+.45*tissue.z*sideSign);
  float lowerLid = clamp(.19*tensionLid+.055*widening-.104*down
    +.31*cheerful*(.79+.51*outer)+.038*worry,-.093,.3);
#ifdef FILMED
  // Squint and smile both recruit the same lower lid. Let the cheek
  // keep rising after the lid slows, especially in a downward glance.
  // The two margins still meet on the same curve for a full blink.
  float overlap = smoothstep(.05,.54,cheerful)*smoothstep(.0,.55,tensionLid);
  lowerLid -= overlap*.085*(1.-.35*outer);
  follow -= .056*overlap;
#endif
  // Close over the posed globe. A fixed contact curve would push a
  // smiling lower lid back down and relax the cheek during every blink.
  // Keep the canthi pinned and share the same seam on all three meshes.
  float clearance = min(.20*span,lowerLidRest*eye);
  // Far down, the lower lid gives way to the eye as well. It drops by up to a quarter of the iris,
  // or it would cover the pupil of everybody who looks down at the viewer.
  float iris = rest.x>ridge.x ? paintedRims[1].w : paintedRims[0].w;
  float giving = ${lowerLidGives.toFixed(3)}*iris*eye*smoothstep(.45,1.7,orbit.w-browFit.w);
  float waterline = (1.-lowerLid)*span+clearance+giving;
  float contactLine = min(lid.w,waterline-.08*(waterline-follow*span));
  float top = mix(follow*span,contactLine,blink);
  float bottom = mix(waterline,contactLine,blink);
  relief = vec4((pad*.067-groove*.16)*lowerFace*(isolate ? .44 : 1.),roll*lowerFace,0.,0.);
  float slide = 0., depthChange = 0.;
  // The corners have skin inside the opening. Shut lids leave no room
  // for it, so it folds onto the line where they meet.
  float folding = step(.001,span)*smoothstep(.4,.95,blink);
  if (band==0.) {
    // The lashes stand on the edge of the lid and come down with it in one piece. The skin above them unrolls.
    float unroll = 1.-smoothstep(9.,30.,-lash);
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
    // Long lashes sweep out past the outer corner. They turn with the lid too.
    float outside = lid.z*(rest.x>ridge.x ? 1. : -1.);
    relief.w = blink*(1.-smoothstep(.78,outside>0. ? 1.62 : 1.28,abs(lid.z)));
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
    // A shut eye shows no white beside the sliver, so its lid stays as it is.
    st.y += (1.-blink)*irisOverLid(rest.x,lash-span);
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
#ifdef FILMED
  // Knit brows are held: a stressed word lifts their outer ends, hardly the inner ones.
  float fromBridge = abs(rest.x-bridge), innerEnd = 1.-smoothstep(24.,58.,fromBridge);
  float elevation = (10.4-.8*sideSign)*frontalis*(1.-.6*knit.z*innerEnd)+8.1*gather;
#else
  float elevation = (10.4-.8*sideSign)*frontalis+8.1*gather;
#endif
  float travel = ridgeMask*bell(heightBrow/29.);
  point.y -= range*tanh(elevation/range)*travel;
  // A surprise lifts the brow as a whole, with the skin above and below it. Under a fringe its outer half cannot follow
  // far, so there the lift grows softly towards the middle, or the brow would break into an angle.
  point.y -= 5.4*awake*mix(1.,.72,portrait.y)*orbitMask*(2.-orbitMask)*bell(max(0.,abs(along)-10.)/96.)*smoothstep(1.,16.,-lash)*(1.-smoothstep(53.,79.,-lash))*bell(heightBrow/48.);
  // Relax a resting frown, retaining the inner brow raise and
  // cheek response of the performance under the fringe.
  if (portrait.y>0.) {
    point.y -= portrait.y*1.3*travel*bell((along-9.)/30.);
    point.y -= portrait.y*2.32*corner*lowerFace*skin*(1.-pucker)*(1.-smoothstep(.06,.35,-smile));
  }
#ifdef FILMED
  point.x -= sideSign*(3.6*abs(gather)-3.*(1.-knit.y)*min(frontalis,0.))*travel;
  // They pull the inner ends of the brows together and a little down. The skin between them is pushed together or drawn
  // apart, most at the brows and not at all in the middle, and the pores on it go along.
  float drawnIn = bell(max(0.,fromBridge-27.)/25.)*smoothstep(0.,27.,fromBridge);
  point.x -= (rest.x<bridge ? -1. : 1.)*5.6*knit.x*drawnIn*travel;
  point.y += 2.9*knit.x*bell(max(0.,fromBridge-20.)/24.)*travel;
#else
  point.x -= sideSign*(3.6*abs(gather)-3.*min(frontalis,0.))*travel;
#endif
  point.z += (2.*abs(gather)-2.1*frontalis)*travel;
  // The outer canthus rides on a raised cheek. A soft compression
  // below the orbital bone keeps a squint from reading as a blink.
  float bag = orbitMask*eye*bell((lash-span-14.)/11.)*smoothstep(0.,9.,lash-span);
  float pinch = bag*(tensionLid+.62*cheerful)*speech;
  point.y -= 2.65*pinch;
  point.z += 3.1*pinch;
#ifdef FILMED
  // Carry the compression around the outer corner. A low roll catches
  // the light just below the lid and fades before the hairline.
  float fan = smoothstep(.18,.95,outer)*bell((abs(lid.z)-1.01)/.68)
    *smoothstep(2.,14.,lash-span)*bell((lash-span-17.)/21.)*orbitMask;
  point.y -= 4.1*fan*gathered;
  point.z += 2.3*fan*gathered;
  relief.x += .065*fan*gathered*(bell((lash-span-16.)/6.)-bell((lash-span-24.)/4.));
#endif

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
uniform mat3 skullTurn;
uniform vec3 posture;
uniform vec2 region;
uniform vec4 portrait;
uniform vec4 optics;
uniform float irisScatter;
uniform float softness;
uniform float lidLines;
// How far the tips of loose hair reach over its traced edge, 0 for combed hair.
uniform float frizz;
uniform vec4 clearSkin;
// The middle and half the width of both lids, and the length and darkness of the
// upper lashes on a shut lid.
uniform vec4 lidSpans;
uniform vec2 lashes;
uniform vec2 lidRounding;
uniform vec4 irises[2];
uniform vec4 catchlights[2];
uniform vec2 sideTravel;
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
in vec3 soft;
in vec3 skullFacing;
in vec3 skinPlace;
in vec2 nosePlace;
in vec4 toneFrom;
in float cheekShare;
in float opening;
centroid in vec4 expression;
// The torso, the eyes and the hair have programs of their own, see
// portrait-pass.mjs.
#ifdef ONLY_SURFACE
const float surface = ONLY_SURFACE;
#else
flat in float surface;
#endif
uniform vec2 pivot;
// The line in front of the near ear: a point of it, and how far it leans to the
// right on the way down. The ear and all that lies behind it, up to a headset, are
// one piece with the hair.
uniform vec3 earLine;
// 1 behind that line, 0 in front of it. Skin and hair look alike in between.
float behindEar(vec2 at) {
  return 1.-smoothstep(-13.,0.,at.x-earLine.x-earLine.z*(at.y-earLine.y));
}
uniform bool isolate;
uniform vec2 inspection;
uniform float radioFeed;
uniform vec2 sourceDirection;
uniform vec3 sourceColor;
uniform vec3 cabinFill;
uniform vec3 behind; // the colour of the light from behind
uniform float modelled; // how much more the source shapes the face than the painting does
// Finer skin, eyes and lids, see createFaceRenderer.
#ifdef LIFELIKE
const bool lifelike = true;
#else
const bool lifelike = false;
#endif
uniform sampler2D silhouette;
uniform float silhouetteLod;
uniform vec3 skullOrigin;
uniform vec4 nosePlane;
uniform vec3 canthus;
uniform highp sampler2DArray fields;
out vec4 color;

float bell(float a) { return exp2(-a*a); }
// How strong a swallow is, and how far the larynx has gone up in it.
uniform vec2 swallow;
// Light from the front on the eyes alone.
uniform vec3 eyeLight;
uniform vec3 knit;

${partsShader}
${mouthShader}
${noseShader}

// How much of the source reaches a place that lies in a hollow or under something, 1 in the open.
#ifdef LIFELIKE
float sourceOpen = 1.;
#define SOURCE (sourceColor*sourceOpen)
#else
#define SOURCE sourceColor
#endif

// Remove the saturated studio rim before adding the local backlight.
// Retain individual glints in the hair and the internal light of headsets.
vec3 cabinLight(vec3 skin, vec3 normal, vec2 uv, vec2 point) {
  float cyan = max(0.,min(skin.g,skin.b)-skin.r);
  // The lamps on the headset and in the earpiece are at the same place of their portraits.
  float lamp = smoothstep(.68,.95,skin.b)*smoothstep(.53,.77,skin.g)
#ifdef LIFELIKE
    *(1.-smoothstep(.85,1.3,length((point-vec2(222.,306.))/vec2(31.,32.))));
#else
    *(1.-smoothstep(.85,1.3,length((point-vec2(231.,304.))/vec2(24.,32.))));
#endif
  // The clothes keep some of their own colour, which can be just as blue.
  float cloth = smoothstep(440.,500.,point.y);
  float blueRim = smoothstep(0.,mix(.10,.19,cloth),cyan)*(1.-lamp);
  skin = mix(skin,behind*skin.b,mix(.97,.86,cloth)*blueRim);
  // Where that light and the warm one meet, the painting is grey with green in it.
  float green = max(0.,skin.g-.5*(skin.r+skin.b))*(1.-smoothstep(.12,.36,skin.r-skin.b));
  skin.g -= green*(1.-cloth)*(1.-lamp);

  vec2 offset = (point-vec2(366.,261.))/vec2(211.,242.);
  float facing = dot(offset,sourceDirection);
  // A soft, inward-only penumbra follows the actual outline, including
  // wisps and the shoulders. Keep skin and shadow alpha independent.
  float edge = max(0.,1.-textureLod(silhouette,uv,5.).r);
  float grazing = smoothstep(.42,.94,facing);
  float shoulder = smoothstep(465.,540.,point.y)*smoothstep(-.32,.35,offset.x*sourceDirection.x);
  grazing = max(grazing,shoulder*min(1.,2.5*edge));
  float strands = smoothstep(.04,.38,max(skin.r,skin.b));
  float rim = grazing*(.12+.88*strands)*(.36+edge);
  float diffuse = smoothstep(-.7,1.,dot(normal.xy,sourceDirection));
  // The painting has the light on every feature already. Only the head as a whole turns from
  // light to shade, or one would see the facets of the mesh.
  float broad = smoothstep(-.95,.95,facing);
  vec3 lit = skin*cabinFill*(1.-.30*modelled*(1.-broad)*(1.-broad));
  // Bright skin takes on far more of the light than hair does. There it is weaker, and what is
  // bright already hardly gets any brighter. The edge of the hair keeps all of its gold.
  float pale = modelled*smoothstep(.34,.66,skin.r)*(1.-cloth);
  lit += SOURCE*skin*(.08*diffuse+.20*modelled*broad*broad+.12*grazing)*(1.-.22*pale);
  float most = max(lit.r,max(lit.g,lit.b)), calm = .67+.25*(1.-exp(-max(0.,most-.67)/.25));
  lit *= mix(1.,min(1.,calm/max(most,.001)),pale);
#ifdef LIFELIKE
  // Light on the edge of the hair lies on single strands. As an even film it would be a yellow patch.
  float around = dot(textureLod(plate,uv,log2(7.*float(textureSize(plate,0).y)/724.)).rgb,vec3(.3,.55,.15));
  float strand = clamp(dot(skin,vec3(.3,.55,.15))/max(.03,around),.0,2.2), onHair = modelled*(1.-pale)*(1.-cloth);
  rim *= mix(1.,.20+.80*strand*strand,onHair);
#endif
  lit += SOURCE*rim*.62*(1.-.35*pale);
#ifdef LIFELIKE
  float gilt = max(lit.r,max(lit.g,lit.b));
  lit *= mix(1.,(1.-exp(-1.15*gilt))/max(.001,gilt)*1.05,onHair*smoothstep(.25,.8,gilt));
#endif
  return lit;
}

// The portrait at a point, averaged over \`blur\` portrait units.
vec3 atlasBlurred(vec2 point, float blur) {
  vec2 uv = point/724.;
  uv.x = (uv.x+region.x)/region.y;
  float texels = blur*float(textureSize(plate,0).y)/724.;
  return textureLod(plate,uv,log2(max(1.,texels))).rgb;
}

// Smooth noise between 0 and 1 on a grid of unit cells.
float strandNoise(vec2 at) {
  vec2 cell = floor(at), f = at-cell;
  f *= f*(3.-2.*f);
  vec4 corners = fract(sin(vec4(0.,1.,57.,58.)+cell.x+57.*cell.y)*43758.55);
  return mix(mix(corners.x,corners.y,f.x),mix(corners.z,corners.w,f.x),f.y);
}

#ifdef LIFELIKE
// Light comes through the outermost loose hair, between the strands. How much of the hair is left there.
float airy(vec2 uv) {
  float thin = 1.-smoothstep(.50,.98,textureLod(silhouette,uv,4.4).r);
  vec2 strands = vec2(dot(st,vec2(.866,.5)),dot(st,vec2(-.5,.866)));
  return 1.-thin*(.22+.58*smoothstep(.40,.74,.7*strandNoise(strands*vec2(.21,.028)+31.)+.3*strandNoise(strands*vec2(.9,.04)+7.)));
}
#endif

#ifdef FILMED
// The mask of the Captain's hair breaks off in steps at his temple. There it runs out along the strands, see loose-hair.mjs.
float atTemple() {
  return region.x==1. && region.y>2. && st.x>532. ? 1.-smoothstep(222.,248.,st.y+13.*(strandNoise(vec2(.6*st.x+.12*st.y,.04*st.y))-.5)) : 1.;
}
#endif

// How much of a pixel the locks cover. The green of MATTE falls off softly
// across the outline of the hair, the blue is the whole head.
float lockCoverage(vec3 matte, vec2 uv) {
  // Over the skin the hairline stays soft.
  bool overSkin = matte.b>.98;
  if (overSkin) return matte.g;
  // Between the outermost strands lies the background of the painting, a
  // dark band on every lighter scene. Cut the edge short and ragged, and let
  // single strands that shine in the painting reach over it.
  float around = log2(9.*float(textureSize(plate,0).y)/724.);
  vec3 ground = textureLod(plate,uv,around).rgb;
  vec3 glint = textureLod(plate,uv,0.).rgb-ground;
  float strand = max(glint.r,max(glint.g,glint.b));
  float contrast = clamp(strand/(.05+max(ground.r,max(ground.g,ground.b))),-1.,1.);
  // Where the painting is dark there are no strands to go by, and the traced line
  // would look like the edge of a leaf. Fine tips end it there, along the fall of
  // the hair.
  vec2 fall = vec2(-.5,.866);
  vec2 tip = vec2(dot(st,vec2(fall.y,-fall.x)),dot(st,fall));
#ifdef LIFELIKE
  // On bright ground even tips look like fur, and the dark of the painting between them like smoke. So loose hair ends in
  // tufts of different width, and close. Its single strands are drawn over it, see loose-hair.mjs.
  if (frizz>0.) {
    float tufts = .74*strandNoise(tip*vec2(.33,.045))+.26*strandNoise(tip*vec2(.85,.07)+17.);
    return smoothstep(.30,.74,matte.g+.12*contrast+.48*frizz*(tufts-.5));
  }
#endif
  float tips = .62*strandNoise(tip*vec2(.95,.075))+.38*strandNoise(tip*vec2(2.1,.13)+17.);
  float edge = smoothstep(.28,.62,matte.g+.2*contrast+frizz*(tips-.5));
  // The low Sun fills whole tufts, not only single strands.
  float sunlit = max(0.,ground.r-ground.b-.06);
#ifdef LIFELIKE
  // Farther out such a strand would be a speck in the air.
  return max(edge,clamp(4.*strand+3.*sunlit,0.,.9)*smoothstep(.14,.5,matte.g));
#else
  return max(edge,clamp(4.*strand+3.*sunlit,0.,.9)*smoothstep(0.,.4,matte.g));
#endif
}
vec3 atlas(vec2 point) { return atlasBlurred(point,0.); }

const vec3 luma = vec3(.3,.59,.11);

// How much lighter or darker a pore of the clear skin is than the skin around it.
// \`pixel\` is the size of a pixel in units of the portrait.
float poreAt(vec2 clear, float pixel) {
  float around = dot(atlasBlurred(clear,4.),luma);
  // A freckle stands out more than a pore. Somebody would notice it twice.
  const float most = .1;
  return most*tanh((dot(atlasBlurred(clear,pixel),luma)/max(.02,around)-1.)/most);
}

// Pores for any place on the skin. Every cell of a grid shows another piece of the
// clear skin, and neighbours run into each other. One piece laid out again and
// again would look like a pattern, and mirrored like a face.
float poresOn(vec2 onSkin, float pixel) {
  const float cell = 9.;
  vec2 grid = onSkin/cell, corner = floor(grid), f = grid-corner;
  f *= f*(3.-2.*f);
  float sum = 0., power = 0.;
  for (int k=0;k<4;k++) {
    vec2 side = vec2(k&1,k>>1), own = corner+side;
    vec2 weight = mix(1.-f,f,side);
    float share = weight.x*weight.y;
    vec2 pick = fract(sin(vec2(dot(own,vec2(127.1,311.7)),dot(own,vec2(269.5,183.3))))*43758.55)*2.-1.;
    vec2 clear = clearSkin.xy+pick*max(vec2(0.),clearSkin.zw-cell)+onSkin-own*cell;
    sum += share*poreAt(clear,pixel);
    power += share*share;
  }
  // An average of several pieces would be smoother than each of them.
  return sum/sqrt(power);
}

// Skin for which the painting has only a narrow strip or none. Its colour and its
// light come from the clear skin on both sides of the strip. Its pores have their
// natural size: they continue those of clear skin in the same painting. \`onSkin\`
// is the place on the skin itself.
vec3 unfolded(vec2 onSkin, float pixel) {
  vec3 tone = mix(atlasBlurred(toneFrom.xy,4.),atlasBlurred(toneFrom.zw,4.),cheekShare);
  // Pores are shade. They change how light the skin is, hardly its colour.
  return tone+.85*poresOn(onSkin,pixel)*mix(vec3(dot(tone,luma)),tone,.35);
}

// A view ray can touch both the rim and the back of a nostril, many
// millimetres apart. Intersect it once at the depth of the aperture so
// the two surfaces agree on one sample even at their occlusion boundary.
// All coordinates are in the original camera, before the head turned.
vec2 atDepth(vec3 ray, float depth) {
  vec3 point = neutral+ray*(depth-neutral.z);
  return 362.+(point.xy-362.)/(1.-depth/1440.);
}

struct Nose {
  vec2 point;   // continuous address for light and the occlusion boundaries
  float slope;  // share of the rounded skull normal
  float hollow; // share of the aperture projection alone
};

Nose nasalSurface(bool skin) {
  float turn = skin ? smoothstep(0.,.045,length(headTurn)) : 0.;
  if (turn==0.) return Nose(st,0.,0.);
  vec3 ray = transpose(skullTurn)*(position-vec3(362.,362.,1440.));
  ray /= min(-1.,ray.z);
  vec2 base = atDepth(ray,nosePlane.z);
  vec2 span = (base-nosePlane.xy)/nosePlane.w;
  float slope = (1.-smoothstep(1.28,1.59,abs(span.x)))*smoothstep(-3.4,-2.7,span.y)
                *(1.-smoothstep(.55,.86,span.y));
  if (slope==0.) return Nose(st,0.,0.);
  // The inner corner sits much deeper than the bridge. Meet its own
  // painting there and leave the moving eyelid to the lid material.
  vec2 inner = atDepth(ray,canthus.z);
  vec2 delta = inner-canthus.xy;
  float besideLid = 1.-smoothstep(-3.,2.,delta.x)*(1.-smoothstep(7.,21.,abs(delta.y)));
  float rise = smoothstep(12.,61.,delta.y);
  vec2 address = mix(inner,base,rise);
  float hollow = (1.-smoothstep(.31,.62,abs(span.y-.06)))*(1.-smoothstep(1.12,1.45,abs(span.x)));
  // Restrict the rounded light to the far slope above the nasal base.
  float across = smoothstep(-.8,-.35,span.x)*besideLid;
  slope *= turn*max(across,hollow);
  return Nose(address,slope,hollow*slope);
}

vec3 nasalColour(Nose nose, float pixel) {
  vec2 span = (nose.point-nosePlane.xy)/nosePlane.w;
  // The far opening is foreshortened in the original portrait. As the
  // head turns, recover its width about its centre, half a wing out.
  float reveal = smoothstep(0.,.12,-headTurn.x)*smoothstep(0.,.36,span.x)*nose.hollow;
  // Looking down foreshortens both openings. Keep this within the
  // nostrils so the skin on the outer wing stays fixed to the head.
  float down = smoothstep(0.,.142,headTurn.y)*nose.hollow*(1.-smoothstep(.65,.94,abs(span.x)));
  vec2 p = nose.point+nosePlane.w*vec2(-.085*reveal*(span.x-.53),.27*down*(span.y-.08));
  vec3 tone = atlasBlurred(p,.8);
  if (reveal>0.) {
    // Average across the rim in portrait units. Coarser mip levels
    // alone leave a staircase on its diagonal edge at close range.
    vec2 tap = vec2(1.04,.52);
    vec3 around = atlasBlurred(p+tap,1.)+atlasBlurred(p-tap,1.)
                 +atlasBlurred(p+vec2(-tap.y,tap.x),1.)+atlasBlurred(p-vec2(-tap.y,tap.x),1.);
    tone = mix(tone,around*.25,.75*reveal);
    // A studio highlight on the old silhouette fades as skin turns out.
    float rim = smoothstep(.46,.82,span.x)*(1.-smoothstep(-.2,.03,span.y));
    vec3 local = atlasBlurred(p,6.);
    tone = mix(tone,min(tone,local),.76*rim*reveal);
    // Light from the wing reaches the lip of the hollow.
    tone += .24*reveal*max(vec3(0.),local-tone);
  }
  return tone*(1.+.55*poresOn(p,pixel));
}

// The brightness of the skin in one row along the lid. A crease that runs
// across the rows dissolves, the shade from row to row stays. The samples
// draw together at the corners, short of the temple and the nose.
float lightAlongLid(vec2 point, float middle) {
  const float halfWidth = 20., spacing = 9.;
  float light = 0., weight = 0.;
  for (int i=-3; i<=3; i++) {
    float x = middle+halfWidth*tanh((point.x+spacing*float(i)-middle)/halfWidth);
    float share = bell(float(i)/3.4);
    light += share*dot(atlasBlurred(vec2(x,point.y),4.),luma);
    weight += share;
  }
  return light/weight;
}

// How much of a pixel the upper lashes cover once the lid has come down. They are
// stiff and turn with its edge: from pointing up, past the line of sight, to
// lying over the lower lid. The outer ones are longer and sweep outwards, and all
// of them curl. \`outward\` runs along the lid from its middle towards the temple,
// \`below\` down from its edge. \`turned\` is 1 for a shut lid.
float lashesDown(float outward, float below, float halfLid, float turned, float pixel, float seed) {
  float cover = 0.;
  if (below<0. || turned<=0.) return cover;
  float curl = below*(1.+.04*below);
  float root = (outward-.08*curl)/(1.+.66*curl/halfLid), across = root/halfLid;
  float ends = smoothstep(1.1,.93,abs(across)), longest = lashes.x*turned*ends*(.46+.54*smoothstep(-1.,.35,across));
  for (int row=0; row<2; row++) {
    float gap = row==0 ? 1.75 : 2.6, cell = root/gap+.4*float(row), id = floor(cell);
    vec3 own = fract(sin(vec3(12.99,78.23,37.72)*(id+seed+61.*float(row)))*43758.55);
    float along = below/max(.01,longest*(.68+.42*own.x));
    if (along>=1.) continue;
    float off = gap*abs(cell-id-.5-.34*(own.y-.5)-.5*along*(own.z-.5)), thick = .36*sqrt(1.-along);
    cover = max(cover,clamp((thick+.5*pixel-off)/pixel,0.,min(1.,2.*thick/pixel)));
  }
  return cover;
}

${eyeball}

// Plate measurements differ even between the two sides of one face.
// The sightline to the player is just below the original camera.
// \`footprint\` holds how far st moves from one pixel to the next.
vec3 gaze(mat2 footprint) {
  bool right = st.x>ridge.x;
  vec4 iris = right ? irises[1] : irises[0];
  vec4 reflection = right ? catchlights[1] : catchlights[0];
  vec2 highlight = reflection.xy, bias = reflection.zw;
  // Limit the downward arc in the low-angle close-ups so the eyelid
  // follows a glance without swallowing the entire lower iris.
  float gazeDrop = ${gazeArc.portraitLow.toFixed(4)}-.11*smoothstep(.27,.77,look.y);
  vec2 arc = vec2(${gazeArc.portraitX.toFixed(4)},optics.y>0. ? ${gazeArc.portraitSideLit.toFixed(4)} : gazeDrop);
  vec2 shift = bias*vec2(1.,optics.y>0. ? 1. : .74)+look.xy*vec2(right ? sideTravel.y : sideTravel.x,1.)*iris.zw*arc;
  shift.x += (right ? -1. : 1.)*.87*max(0.,look.y);
  vec2 rest = 362.+(neutral.xy-362.)/(1.-neutral.z/1440.);
  // Below the edge of the upper lid the mesh carries the distance to it.
  float height = expression.y, sill = relief.z*(1.-height)/max(.02,height);
  // Right under the upper lid both distances are nothing. That is no reason to take the place for the wet edge of the lower lid.
#ifdef FILMED
  if (height < .02) sill = max(sill,4.*(1.-look.z));
#endif
  return eyeball(int(right),rest,BetweenLids(height,sill,expression.w,look.z),iris,highlight,shift,headTurn,footprint);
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
uniform float chinX;
vec3 throatColour(vec2 uv,float buried) {
  float shade=smoothstep(0.,32.,buried);
  float spread=smoothstep(1.,20.,buried);
  vec2 offset=vec2(8.*spread/(724.*region.y),0.);
  vec3 centre=textureLod(plate,uv,1.25+spread).rgb;
  vec3 sides=textureLod(plate,uv-offset,2.7).rgb+textureLod(plate,uv+offset,2.7).rgb;
  // Close under the jaw even a sunlit cord of the neck is in its shadow. Light has a warmer, deeper end there.
  // Towards the ear no chin stands above it.
  float shaded=smoothstep(3.,18.,buried)*smoothstep(-150.,-70.,uv.x*724.*region.y-region.x*724.-chinX);
  vec3 throat=mix(centre,.5*sides,.52*spread)*(1.-.48*shade);
  return throat*mix(vec3(1.),vec3(.6,.53,.5),shaded);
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
#if defined(LIFELIKE) && !defined(ONLY_SURFACE)
  // Keep the skin's depth test after shading. On Metal, early rejection
  // at the folds of the nose can change the neighbouring samples used
  // for lighting derivatives, even when the film repeats the same pose.
  gl_FragDepth = gl_FragCoord.z;
#endif
  vec2 platePoint = st;
#ifdef LIFELIKE
  if (surface==10. && softness>0.) {
    // The front of the throat curves inward below the chin and out
    // towards the collar. Sample its outline and skin together.
    float underChin = bell((st.x-chinX)/35.)*bell((st.y-486.)/29.);
    platePoint.x += 4.6*softness*underChin;
  }
#endif
  vec2 uv = clamp(vec2(platePoint.x,abs(platePoint.y)),vec2(.5),vec2(723.5))/724.;
  uv.x = (uv.x+region.x)/region.y;
  if (inspection.x>0.) {
    if (surface>=10. || (surface==8. && texture(silhouette,uv).g<.5)) discard;
    vec3 normal=normalize(cross(dFdy(position),dFdx(position)));
    float key=max(0.,dot(normal,normalize(vec3(-.5,-.8,.52))));
    color=vec4(vec3(.85,.81,.72)*(.23+.77*key),1.);
    return;
  }
#ifdef ONLY_SURFACE
  if (surface==8.) {
#ifdef LIFELIKE
    // The outline runs out over about a pixel of the picture, which is two of these.
    vec3 matte=texture(silhouette,uv,1.2).rgb;
#else
    vec3 matte=texture(silhouette,uv).rgb;
#endif
    float ear=behindEar(st);
#ifdef LIFELIKE
    // The head's own mask fades out far beyond loose hair, as a dark haze on bright ground.
    if (frizz>0.) matte.b=smoothstep(.62,.92,matte.b);
#endif
    float opacity=max(lockCoverage(matte,uv),ear*matte.b);
#ifdef FILMED
    // The loose curl beside her cheek is so narrow that all of it would be air. Its tail runs out into single hairs, see loose-hair.mjs.
    opacity*=atTemple();
    if (frizz>0.) {
#ifdef LIFELIKE
      opacity*=st.x<552. ? airy(uv) : 1.-smoothstep(366.,432.,st.y);
#endif
      // The painting is cut off through her bun, and ragged down the back of her head. There its edge goes in, round and soft, and drawn curls lie over it, see mara-curls.mjs.
      float onBun=(1.-smoothstep(158.,184.,st.x))*(1.-smoothstep(124.,150.,st.y));
      opacity*=1.-onBun*smoothstep(.70,.98,length((st-vec2(180.,80.))/vec2(62.,58.)));
      // Between the bun and the crown the outline dips.
      opacity*=1.-smoothstep(158.,184.,st.x)*(1.-smoothstep(-4.,7.,st.y-mix(41.,20.,smoothstep(230.,318.,st.x))))*(1.-smoothstep(300.,330.,st.x));
      opacity*=1.-(1.-smoothstep(225.,262.,st.x))*smoothstep(118.,140.,st.y)*(1.-smoothstep(.45,.97,matte.g));
    }
#endif
    if (opacity<.002) discard;
    vec4 owner=textureLod(fields,vec3(st/724.,region.x*2.),0.);
    vec3 painted=texture(plate,uv,-.18).rgb;
#ifdef LIFELIKE
    // What is half transparent still has the painter's background in it. It takes its colour from the hair a little farther in.
    float outer=1.-smoothstep(.55,.98,opacity);
    if (outer>0.) {
      vec2 step_=vec2(4./(724.*region.y),4./724.);
      vec2 inward=vec2(textureLod(silhouette,uv+vec2(step_.x,0.),3.).g-textureLod(silhouette,uv-vec2(step_.x,0.),3.).g,textureLod(silhouette,uv+vec2(0.,step_.y),3.).g-textureLod(silhouette,uv-vec2(0.,step_.y),3.).g);
      painted=mix(painted,textureLod(plate,uv+step_*inward/max(.02,length(inward)),1.6).rgb,.7*outer);
    }
#endif
    // Neither an ear nor a headset has fibres.
    float strands=smoothstep(.2,.8,matte.g)*(1.-smoothstep(.2,.48,owner.g));
    vec3 hair=mix(painted,fibres(painted,st),strands);
    // The wire is modelled. Close the hair and the cup behind it.
    ivec2 size=textureSize(fields,0).xy, cell=clamp(ivec2(st/724.*vec2(size)),ivec2(0),size-1);
    vec4 wire=texelFetch(fields,ivec3(cell,int(region.x*2.)),0);
    if (isWire(wire)) hair=behindWire(uv,wire,vec2(size)*vec2(region.y,1.));
    if (portrait.w>0. && owner.g>.48) {
      vec2 led=(st-diode)/vec2(22.,30.);
      hair+=vec3(.11,.46,.59)*exp2(-dot(led,led))*(.22+.27*posture.z);
    }
    if (isolate) {
      vec3 radial=vec3((st-vec2(364.,224.))/210.,.44);
      hair=cabinLight(hair,normalize(radial),uv,st);
      float value=dot(hair,vec3(.213,.715,.072));
      hair=mix(hair,.95*mix(hair,vec3(value),.22),radioFeed);
    }
    color=vec4(hair*opacity,opacity);
    return;
  }
#endif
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
  mat2 footprint=mat2(dFdx(uv),dFdy(uv)), portraitFootprint=mat2(dFdx(st),dFdy(st));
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
#ifdef ONLY_SURFACE
  bool body=surface==10.;
#else
  const bool body=false;
#endif
  vec2 mapPoint=body ? platePoint : maskPoint.xy;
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
  if (surface<7. && (field.r>.98 && maskData.g>.98 || behindEar(maskPoint.xy)==1.)) discard;
  float coverage=surface<7. ? maskData.b : 1.;
  // Skin under thinning locks ends with them.
  if (maskData.g>.01) coverage=smoothstep(.75,.95,coverage);
#ifdef FILMED
  if (surface<7.) coverage*=mix(1.,atTemple(),smoothstep(.15,.5,maskData.g));
#endif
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
    // Most of the grid is empty. Do not work out what the head hides there.
    if (coverage<.002) discard;
    hidden=textureLod(fields,layer,0.).g;
    if (hidden>0.) {
      borrowed=behindHead(layer,footprint);
      coverage*=borrowed.a;
    }
    if (coverage<.002) discard;
  }
  bool underWire=surface<7. && isWire(field);
  vec2 shift=field.ba*255.-128.;
  bool extend=length(shift)>.1 && surface<7. && !underWire;
  // Outside the far edge of the face lies the edge itself. Under the hair beside
  // it lies shade, but not where the hair is thin: that would darken the painting.
  float shaded=surface==${hemSurface} && extend ? smoothstep(.6,.98,maskData.g) : 0.;
  if (surface==${hemSurface}) extend=false;
  if (surface==7.) {
    vec3 normal=normalize(cross(dFdy(position),dFdx(position)));
    if (normal.z<0.) normal=-normal;
    float shine=pow(max(0.,dot(normal,normalize(vec3(.16,-.69,.65)))),14.);
    float bounce=pow(max(0.,dot(normal,normalize(vec3(-.32,-.93,.18)))),5.);
    vec3 rubber=vec3(.049,.06,.063)*(.45+.66*normal.z);
    color=vec4(rubber+vec3(.105,.13,.136)*shine+vec3(.05,.11,.14)*bounce,1.);
#ifdef LIFELIKE
    // It goes dark with everything else.
    if (isolate) color.rgb*=min(vec3(1.25),1.35*cabinFill+.35*sourceColor*max(0.,dot(normal.xy,sourceDirection)));
#endif
    return;
  }
  vec3 skin = texture(plate,uv).rgb;
  vec3 filteredPlate = textureLod(plate,uv,1.23).rgb;
  vec3 detail = skin-filteredPlate;
  // The filmed portraits already supply pores, freckles and folds. Leave
  // a little more of the shared microstructure on the smaller crew sheet.
  float captured = isolate ? max(softness,lifelike ? .56 : .35) : 0.;
#ifdef FILMED
  if (knit.x<0. && surface==0.) {
    // The folds between the brows are painted: two upright ones that begin at the inner ends of the brows, and a short one across
    // the root of the nose. They get flatter as the brows go apart, light and shadow together, and never quite vanish. What is
    // finer than a fold, the pores, stays, and so does the broad shade of the brow. The right fold is the stiffer one.
    // Seen from the side, the middle between the brows lies a little beyond the bridge.
    vec2 at = st-ridge.xy-vec2(8.,0.);
    float upright = (1.-smoothstep(16.,24.,abs(at.x)))*smoothstep(-58.,-34.,at.y)*(1.-smoothstep(12.,24.,at.y));
    float across = (1.-smoothstep(13.,22.,abs(at.x)))*bell((at.y-22.)/11.);
    if (upright+across>.004) {
      vec3 here = atlasBlurred(st,2.2), beside = vec3(0.), above = vec3(0.);
      for (int k = -3; k <= 3; k++) {
        beside += atlasBlurred(vec2(ridge.x+8.+clamp(at.x+5.*float(k),-20.,20.),st.y),4.5);
        above += atlasBlurred(st+vec2(0.,3.4*float(k)),3.);
      }
      float left = 1.-.86*smoothstep(0.,1.,-knit.x), right = 1.-.80*pow(-knit.x,1.5);
      float flatter = 1.-mix(left,right,smoothstep(-5.,5.,at.x));
      skin -= flatter*(upright*(here-beside/7.)+(1.-upright)*across*(here-above/7.));
    }
  }
#endif
  // A turn opens up skin beside the nose that the painting shows as a narrow strip.
  bool onSkull = surface<7.;
  vec3 before = onSkull ? normalize(skullFacing) : vec3(0.,0.,1.);
  vec3 after = onSkull ? skullTurn*before : before;

  Nose nose = nasalSurface(onSkull && surface!=1. && surface!=3.);
  if (isolate && softness>0. && nose.slope>0.) {
    // The far cheek projects behind the bridge. Light the overlap
    // from the same gently curved surface on both sides of that edge.
    vec2 span = (nose.point-nosePlane.xy)/nosePlane.w;
    float across = smoothstep(-.32,.48,span.x);
    vec3 bridge = normalize(vec3(.07+.50*across,-.08,1.));
    before = normalize(mix(before,bridge,nose.slope*across));
    after = skullTurn*before;
  }
  float opened = onSkull ? opening : 0.;
  // The screen footprint is continuous across a fold. The derivative
  // of borrowed paint can be many times larger on one triangle.
  float row = (position.y-362.)/(1.-position.z/1440.);
  float pixel = length(vec2(dFdx(row),dFdy(row)));
  // Its derivatives are undefined inside the branch.
  vec4 behindNose = paintedNose(nosePlace);
  if (opened>0. && nose.hollow<1.) {
    vec3 fresh = unfolded(skinPlace.xy,pixel);
    // Partly the plain skin beside it, so that the two paintings meet softly.
    fresh = mix(fresh,behindNose.rgb,.75*behindNose.a);
    // Nostrils, lashes and whiskers are no skin. They stay as they are painted. On the slope of the nose there are none.
    opened *= mix(smoothstep(.4,.72,dot(skin,luma)/max(.02,dot(fresh,luma))),1.,smoothstep(0.,.4,nose.slope*(1.-nose.hollow)));
    skin = mix(skin,fresh,opened);
    detail *= 1.-opened;
  }
  if (nose.slope>0.) {
    // The painted light on the far edge of the nose belongs to an edge. Once skin shows beyond it, it would be a
    // pale stroke. The nose from the front says how light this place is.
    vec3 lit = behindNose.rgb*1.05;
    float over = smoothstep(1.,1.15,dot(skin,luma)/max(.02,dot(lit,luma)))*clamp(1.6*(nose.slope-.6*nose.hollow),0.,1.)*behindNose.a;
    skin = mix(skin,skin*min(1.,dot(lit,luma)/max(.02,dot(skin,luma))),over);
  }
  if (nose.hollow>0.) {
    skin = mix(skin,nasalColour(nose,pixel),nose.hollow);
    detail *= 1.-nose.hollow;
    opened = max(opened,nose.hollow);
  }
  float noseEdge = 0.;
  // Suppress only high-frequency variation on exposed skin. Keep
  // pores at close range and retain catchlights, nostrils and lip relief.
  if (softness>0. && surface<7. && surface!=1. && surface!=3.) {
    vec2 cheek=vec2((abs(st.x-ridge.x)-67.)/42.,(st.y-307.)/40.);
    float flush=exp2(-dot(cheek,cheek));
    float mouth=(1.-smoothstep(.88,1.22,abs(lipCoord.x)))*(1.-smoothstep(18.,34.,abs(lipCoord.y)));
    float exposed=smoothstep(.24,.57,skin.r)*(1.-mouth)*smoothstep(264.,290.,st.y);
    exposed*=1.-.75*bell(lipCoord.x/.92)*bell((lipCoord.y+43.)/36.);
    // The moving close-up resolves the original fine skin through its
    // soft fill. Keep the cheek texture as the light moves over it.
    float weight=softness*exposed*(lifelike ? .24 : 1.)*(1.-captured);
    vec3 scatter=textureLod(plate,uv,2.24).rgb;
    skin+=weight*(.44*clamp(scatter-skin,-.07,.07)+vec3(.044,.04,.044)+flush*vec3(.045,.006,.016));
    detail*=1.-weight;
    if (lifelike) {
      // A streak of studio light follows the far slope of the nose.
      // Light that same strip with the smooth skull below. The facets
      // otherwise trace a dark hairline beside the highlight in a turn.
      // The bridge and cheek can share a viewing ray but have different
      // texture coordinates. Sample the same patch along the overlap.
      vec2 along = mix(st,nose.point,nose.slope);
      noseEdge = bell((along.x-486.+.52*(310.-along.y))/9.)*bell((along.y-300.)/30.)*(1.-nose.hollow);
      if (noseEdge>.01) {
        vec3 slope = .5*(atlasBlurred(along-vec2(3.,0.),1.3)+atlasBlurred(along+vec2(3.,0.),1.3));
        skin += smoothstep(0.,.65,noseEdge)*clamp(slope-skin,vec3(-.09),vec3(.055));
        detail *= 1.-noseEdge;
      }
    }
  }
  // Filter low-contrast texels where they are magnified. Protect lashes,
  // mouth edges and highlights, and leave distant shots to the mipmaps.
  float smoothSkin = captured*muscle*smoothstep(.23,.52,skin.r)
    *(1.-smoothstep(.018,.065,length(detail)))*(1.-smoothstep(.32,.75,pixel));
  const float detailLimit = .034;
  skin += clamp((.20-.38*smoothSkin)*detail,-detailLimit,detailLimit);
  if (hidden>0.) {
    // The colour comes from below, the pores belong to this place.
    skin=mix(skin,borrowed.rgb/borrowed.a*(1.+.9*poresOn(st,pixel)),hidden);
  } else if (underWire) {
    skin=behindWire(uv,field,scale);
    detail=vec3(0.);
  } else if (surface<7. && (extend || shaded>0. || max(field.r,field.g)>.5)) {
    // The scalp is in shadow beneath the groom. Only the independent
    // hair geometry owns fibre colour, and only the cup owns its LEDs.
    float distance=length(shift)*724./scale.y;
    vec3 shade=vec3(.046,.03,.026);
    if (extend) shade=mix(textureLod(plate,uv+shift/scale,1.45).rgb,shade,smoothstep(2.,16.,distance));
    skin=mix(shade,skin,shaded>0. ? 1.-shaded : 0.);
    detail=vec3(0.);
  } else if (surface!=3. && surface!=1. && surface!=10.) {
    skin=mix(fibres(skin,st),skin,smoothSkin);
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
    // The red of the inner lip turns into shadow across the rim. Let
    // the photograph carry the contact colour into the open mouth.
    float depth=oral.z*min(expression.y,1.-expression.y);
    part*=1.-.72*captured*(1.-smoothstep(0.,1.18,depth));
    // Opening the mouth stretches a single row of the photograph.
    // Soften only the bright reflections it carries across the gap,
    // leaving the dark contact line and the moving lip gloss intact.
    vec3 contact = textureLod(plate,uv,0.).rgb;
    if (isolate) contact -= softness*max(contact-filteredPlate-detailLimit,vec3(0.));
    skin=mix(contact,cavity(expression.x,expression.y,oral),part);
  }
#ifdef ONLY_SURFACE
  if (surface==1.) skin = gaze(portraitFootprint);
#endif
  // From half shut to shut the gap between the lids closes to a line.
  float shut = smoothstep(.55,1.,look.z);
  if (surface==0. && relief.w>.001 && relief.z<42.) {
    // Lashes rotate out of view over the globe. A band of skin
    // unrolls behind their roots. Its fine texture comes from just
    // below this eye, away from the brows and painted highlights.
    float d = relief.z;
    float arc = d+6.*(1.-expression.w);
    // The skin of the lid comes early, for the lashes are drawn on it below. At the corners of the eye it runs out softly.
    float lowered = max(look.z,relief.w);
    float roll = partsReady ? smoothstep(.05,.3,lowered)*smoothstep(.02,.9,relief.w/max(.01,lowered)) : smoothstep(.08,.81,relief.w);
    // Keep the exposed tissue inside the socket. The moving lid
    // narrows to a point where the inner lashes meet the tear duct.
    float reach = sqrt(max(0.,expression.w));
    // The lash tips were visible above the *open* eye. Account for
    // their original roots as well as the distance from the moving
    // edge. Otherwise a second row can remain under a raised brow.
    // The outer lashes are longer and sweep outwards over the temple.
    float fan = expression.z*(st.x>ridge.x ? 1. : -1.);
    float length = max(6.,.85*lashes.x)*smoothstep(.08,.89,fan);
    float roots = 1.-smoothstep(12.+length,20.+length,expression.x-st.y);
    float folded = 1.-smoothstep(19.+6.*reach,31.9,arc);
    float edge = mix(smoothstep(.55,2.45,d),smoothstep(-.1,.7,d),shut*smoothstep(0.,.3,expression.w));
    float cover = edge*max(roots,folded)*(1.-smoothstep(36.,42.,d));
    // The skin that unrolls never covers the brow. Halfway down it did, and the brow was a thin line for a picture or two.
    float browHair = !lifelike ? 0. : 1.-smoothstep(.66,.90,dot(atlasBlurred(st,1.),luma)/max(.02,dot(atlasBlurred(vec2(st.x,expression.x-14.),5.),luma)));
    cover *= 1.-browHair*smoothstep(15.,19.,expression.x-st.y);
    vec2 donor = vec2(st.x,relief.y+12.+d*.63);
    vec3 cheek = atlas(donor);
    // The crease under the eye would run across the lid as an orange
    // streak. Take its colour out and even its broad shadow. The light
    // and shade of wrinkles, veins and pores stay, no deeper than the
    // lines on this person's lids.
    const float keptHue = .25, borrowedShade = .8, patchWidth = 26., wrinkleWidth = 3.;
    vec3 around = atlasBlurred(donor+vec2(0.,4.),patchWidth);
    float shade = dot(around,luma), broad = dot(atlasBlurred(donor,wrinkleWidth),luma);
    float light = mix(broad,shade,borrowedShade);
    float fine = 1.+lidLines*tanh((dot(cheek,luma)/max(.02,broad)-1.)/lidLines);
    vec3 ownHue = cheek/max(.02,dot(cheek,luma));
    vec3 hue = mix(around/max(.02,shade),ownHue,keptHue);
    // The wide patch also takes the shade towards the lashes, which makes
    // the lid round. Where the crease is strong, even it along the lid
    // instead. Higher up there is no crease, and the skin stays as it is.
    float rounding = st.x<ridge.x ? lidRounding.x : lidRounding.y;
    if (rounding>0.) {
      const float roundedLines = .03;
      float middle = (st.x<ridge.x ? irises[0] : irises[1]).x;
      float clear = smoothstep(8.,22.,d);
      light = mix(light,mix(lightAlongLid(donor,middle),broad,clear),rounding);
      hue = mix(hue,ownHue,.9*clear*rounding);
      fine = mix(fine,1.+roundedLines*tanh((fine-1.)/roundedLines),rounding*(1.-clear));
    }
    if (partsReady) {
      // The painted lid has the fine folds of a lid. Those under the eye run differently.
      bool right = st.x>ridge.x;
      vec2 lidHere = right ? lidSpans.zw : lidSpans.xy;
      float along = (st.x-lidHere.x)/lidHere.y, known = (1.-smoothstep(.8,1.05,abs(along)))*(1.-smoothstep(18.,28.,d));
      fine = mix(mix(1.,fine,min(1.,lidLines*2.)),lidMap(right,along,-d,abs(portraitFootprint[0].y)+abs(portraitFootprint[1].y)).r,known*(1.-min(.6,1.2*lidLines)));
      // It has pores like the skin around it.
      fine *= 1.+.75*poresOn(skinPlace.xy,pixel);
    }
    cheek = hue*light*fine;
    // Stay below the eyebrow, however far the lid has come down.
    vec3 orbit = atlasBlurred(vec2(st.x,expression.x-7.-9.*tanh(d/16.)),lifelike ? 3.+5.*relief.w : 3.);
    // Keep the socket's colouring at the corners. The fold moves
    // with the upper lid and shallows as the skin unfolds over it.
    vec3 tone = mix(cheek,clamp(orbit,cheek*.68,cheek*1.13),.31);
    float crown = bell((arc-7.)/6.)*expression.w;
    // The fold runs out before both corners of the eye.
    // As the lid comes down its fold is pulled out and flattens.
    float closed = lifelike ? smoothstep(.3,1.,relief.w) : 0.;
    float crease = bell((arc-6.-(lifelike ? 8.5 : 10.)*relief.w)/(1.9+1.5*closed))*smoothstep(.12,.55,expression.w)*(1.-.62*closed);
    // Skin in the shade of the fold stays warm. No fold is drawn with
    // an even hand.
    vec3 fold = 1.3*vec3(.75,1.07,1.2)*(.8+.2*sin(.31*st.x+2.*sin(.12*st.x)))*crease;
    vec3 lid = tone*vec3(.932,.889,.866)*(.88+.18*crown-(.18-.12*roll+.055*reach*roll)*fold);
    // Above the lashes of the open eye the portrait already shows this
    // skin. Where it is lighter than the band, keep its light, colour
    // and pores. A deep-set socket is darker there and keeps the band.
    const float mostLift = 1.45, poreDepth = .06;
    vec3 open = atlasBlurred(place,5.);
    vec3 pores = clamp(atlas(place)-open,-poreDepth*open,poreDepth*open);
    float lift = dot(open,luma)/max(.02,dot(lid,luma));
    float above = smoothstep(4.,18.,expression.x-place.y);
    // Sunlight painted on the temple would leave a pale patch beside a
    // rounded lid.
    above *= 1.-rounding*smoothstep(-.3,.5,fan);
    lid = mix(lid,open*min(1.,mostLift/lift)+pores,above*smoothstep(1.,1.3,lift));
    // On these eyes the skin comes from a place below them that lies in far more light than the socket.
    if (lifelike) lid *= 1.-.24*rounding*smoothstep(.1,.6,relief.w);
    // Under a shut lid lies the ball. The lid is round over it, bright towards the light and with a soft sheen, and
    // thin enough for fine folds and a little blood to show.
    float over = closed*expression.w*(1.-smoothstep(17.,31.,d));
    if (over>0.) {
      vec2 globe = vec2(expression.z,(8.-d)/14.), from = isolate ? normalize(sourceDirection) : vec2(.82,-.57);
      float turned = dot(globe,from), middle = max(0.,1.-dot(globe,globe));
      float line = d+1.1*sin(.13*st.x+1.7)+.5*sin(.37*st.x), lines = 0.;
      for (int k=0;k<4;k++) {
        float at = 3.6+3.1*float(k)+.35*float(k*k);
        lines += bell((line-at)/(.42+.09*float(k)))*smoothstep(.30,.68,strandNoise(vec2(.17*st.x+13.*float(k),float(k))))*(1.-.16*float(k));
      }
      lid *= 1.+over*(.13*turned+.07*middle-.105*lines);
      vec2 shine = (globe-.42*from)*vec2(1.5,1.9);
      lid += over*vec3(.034,.025,.021)*exp2(-dot(shine,shine));
      lid *= 1.+over*vec3(.030,-.022,-.014)*(.4+.6*strandNoise(st*vec2(.21,.34)));
    }
    if (partsReady) {
      // The painted lashes point up. As the lid comes down they turn towards us and look shorter and shorter, until
      // they point down and lie over the lower lid.
      float seen = d/mix(1.,.1,smoothstep(.12,.62,lowered));
      vec2 root = vec2(st.x,expression.x);
      vec3 tuft = atlas(root-vec2(0.,seen)), bare = atlasBlurred(root-vec2(0.,19.),5.);
      float dark = clamp(1.15*(1.-dot(tuft,luma)/max(.02,dot(bare,luma)))-.08,0.,1.)*(1.-smoothstep(11.,16.,seen));
      lid *= 1.-.92*dark*edge;
    }
    skin = mix(skin,lid,cover*roll);
    detail *= 1.-cover*roll*(1.-above);
    skin *= 1.-.22*relief.w*(1.-shut)*bell((d-.63)/1.15);
  }
  if (socket>0. && (surface==1. || surface==2.) && relief.z<22. && look.z>.18) {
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
    // open. There the lashes only throw a soft shadow, deepest under
    // the middle of the lid.
    float shadow = (.2+.28*expression.w)*exp2(-d*d/(10.+26.*expression.w));
    // With painted lashes to come, that band goes as soon as the lid is on its way.
    skin *= 1.-socket*roll*tips*mix(.23+.73*density,shadow,partsReady ? max(shut,smoothstep(.22,.5,look.z)) : shut);
    // In the last slit the eye lies in the shade of both lids, up to its wet edge.
    float slit = smoothstep(.5,.85,look.z)*(1.-shut);
    if (partsReady) skin *= 1.-.72*socket*slit*(surface==1. ? 1. : exp2(-relief.z*relief.z/2.2)*smoothstep(.02,.3,expression.w));
    // The lashes have turned down with the lid and lie over the lower one.
    bool right = st.x>ridge.x;
    vec2 lidHere = right ? lidSpans.zw : lidSpans.xy;
    float outward = right ? st.x-lidHere.x : lidHere.x-st.x;
    float pixel = length(vec2(portraitFootprint[0].x,portraitFootprint[1].x));
    // Halfway down they point at us and look short. Then they turn over the lower lid.
    float down = partsReady ? smoothstep(.3,.9,look.z) : smoothstep(.45,1.,look.z);
    float cover = partsReady ? smoothstep(0.,.2,down)*lidMap(right,(st.x-lidHere.x)/lidHere.y,max(0.,d)*10./(lashes.x*mix(.55,1.,down)),pixel).g
      : lashesDown(outward,d,lidHere.y,down,pixel,right ? 3. : 11.);
    // None of them grow at the tear duct.
    if (partsReady) cover *= 1.-smoothstep(.96,1.06,(right ? -1. : 1.)*(st.x-lidHere.x)/lidHere.y);
    skin *= 1.-lashes.y*socket*cover;
  }
  if (surface==0. || surface==2.) {
    float margin = surface==0. ? 1.-expression.y : expression.y;
    float lash = exp2(-margin*margin*(surface==0. ? 38000. : 8300.));
    // Two soft edges meet, not a drawn line. It is fuller in the middle.
    float contact = exp2(-relief.z*relief.z/(.4+.8*expression.w))*smoothstep(0.,.3,expression.w);
    skin *= 1.-socket*mix(.54*look.z*expression.w*lash,.5*contact,shut);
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
  // At the wet edge a triangle can turn edge-on within one sample.
  // The photographed lighting is the limit at grazing incidence.
  float facing=smoothstep(.025,.26,min(abs(n.z),abs(original.z)));
  // The whole head turns under the light, and its shading moves as on any round
  // body. The skull says how round it is at this place. The sheet does not: it is
  // steep behind a nose, and its flat triangles would show there.
  if (!onSkull) before = after = original;
  float reached = onSkull ? (1.-nose.hollow)*smoothstep(.025,.26,min(before.z,after.z)) : 0.;
  // What the muscles do on top of that is small and full of the mesh's own creases.
  // Around the lips it would draw their edges as pale lines.
  vec3 worked = (1.-noseEdge)*(1.-nose.hollow)*facing*(n-(onSkull ? skullTurn*original : original));
  float lipsHere = exp2(-lipCoord.y*lipCoord.y/500.)*(1.-smoothstep(1.2,1.7,abs(lipCoord.x)));
  // The cheek and the lip roll are lit together. High-frequency
  // changes in triangle slope here otherwise outline the moving patch.
  if (isolate) worked *= 1.-.78*bell(lipCoord.y/36.)*(1.-smoothstep(.92,1.72,abs(lipCoord.x)));
  vec3 lean = 2.7*reached*(after-before)+(1.-.7*lipsHere)*worked;
  float light = dot(lean,key)*(1.-.63*softness);
  vec3 now = normalize(mix(before,after,reached)+worked);
  float spec = (pow(max(dot(now,halfVector),0.),19.)-pow(max(dot(before,halfVector),0.),19.))*(1.-.64*softness);
  if (surface!=3. && surface!=1.) {
    vec2 at=st-vec2(423.,263.);
    // The skin that a turn opens up has its pores already.
    float addedDetail = (1.-softness*(lifelike ? .32 : .65))*(1.-captured);
    skin=complexion(skin,at,lipCoord,muscle*addedDetail*(1.-opened),n);
    // The fold under the brow deepens with a frown. With a lifted brow,
    // the smaller creases in the forehead catch the grazing light.
    float crease = bell((st.y-155.)/32.)*bell((st.x-431.)/87.);
    float frown = bell((st.x-437.)/24.)*bell((st.y-182.)/29.);
#ifdef FILMED
    skin += detail*muscle*(max(look.w,0.)*crease+mix(-min(look.w,0.),max(knit.x,0.),knit.y)*frown)*.62;
#else
    skin += detail*muscle*(max(look.w,0.)*crease-min(look.w,0.)*frown)*.62;
#endif
    // Offset only the change from the photographed light. Keep the
    // colour and grain of the original face on every unposed surface.
    float fill = dot(lean,bounce);
    vec3 diffuse = vec3(.37,.31,.28)*light+vec3(.038,.13,.183)*fill;
    skin *= 1.+muscle*(clamp(diffuse*.55,vec3(-.2),vec3(.2))+relief.x);
    vec3 sheen = vec3(.084,.065,.048)*spec;
    sheen += vec3(.014,.038,.055)*fill*(1.-smoothstep(.09,.59,skin.r));
    if ((surface==2. || surface==4.) && abs(lipCoord.x)<1.) {
      // The photographed seam includes reflected light from both rolls.
      // As they separate that reflection would split into two sharp
      // highlights. Turn the wet edges into the same shadow as the cavity.
      float inside = 1.-smoothstep(.74,1.,abs(lipCoord.x));
      float shadow = inside*bell(lipCoord.y/1.42)*(1.-.44*captured);
      float parted = smoothstep(.01,.19,lips.x);
      skin -= shadow*max(detail,vec3(0.));
      skin = mix(skin,min(skin,vec3(.18,.054,.058)),shadow*(.32+.45*parted));
    }
    if (lifelike && softness>0. && surface==2. && abs(lipCoord.x)<1.) {
      // The bright flecks along the Cupid's bow are baked into the
      // photograph. They should not split the upper lip as it stretches.
      float bow = bell((st.x-470.)/13.)*bell((st.y-363.)/4.8);
      if (bow>.01) {
        vec3 base = atlasBlurred(st,2.8);
        skin -= softness*bow*max(skin-base-.005,vec3(0.));
      }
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
      if (lifelike && softness>0.) {
        // Broad white spots in the plate would stay on the lip through
        // the whole turn. Retain the moving, broken glint instead.
        vec3 base = atlasBlurred(st,2.5);
        skin -= .86*softness*ridgeLight*max(skin-base-.012,vec3(0.));
        gloss *= .56+.31*grain;
      }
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
      float skinLight = muscle*optics.z*(1.-captured)*bridge*smoothstep(.22,.50,skin.r)*(1.-smoothstep(.81,1.,skin.r));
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
      skin += muscle*optics.w*tint*vec3(.073,-.009,.029)*(lifelike ? .16 : 1.)*(1.-captured);
      // The dry lip is less saturated away from the contact line.
      if (lifelike) skin += smoothstep(1.5,6.,abs(lipCoord.y))*tint*vec3(-.008,.011,.008);
    }
    if (optics.y>0.) {
      // Window bounce across the cheekbones. Keep the texture's own
      // freckles, tiny shadows, and the shape of the lower lid.
      vec2 cheek = vec2((abs(st.x-451.)-65.)/46.,(st.y-299.)/43.);
      float bounceLight = muscle*exp2(-dot(cheek,cheek))*smoothstep(.23,.56,skin.r);
      skin += vec3(.036,.023,.021)*bounceLight*(.81+.34*max(0.,lips.w))*(1.-captured);
    }
  }
  // Blue instrument bounce and warm key roll across the glass and metal.
  float rim = max(0.,skin.b-skin.r*.85);
  skin += (isolate ? .18*behind : vec3(.01,.09,.115))*rim*(.5+.24*posture.z+.18*posture.y)*(1.-smoothstep(400.,476.,st.y));
  if (isolate) {
    float opacity = (surface<7. || body ? coverage : maskData.r)*step(0.,maskPoint.y);
    vec3 form = normalize(cross(dFdy(soft),dFdx(soft))+vec3(0.,0.,.00001));
    // A folded sheet has a different derivative on every triangle.
    // Light the opening with the smooth skull and the aperture plane.
    vec3 roundNormal = mix(after,skullTurn[2],nose.hollow);
    // The edge of the lips is a step in the mesh. Lit by its triangles it would be a pale streak over the corner of a smile.
    float lipEdge = lifelike && surface<7. && surface!=1. && surface!=3. ? exp2(-lipCoord.y*lipCoord.y/420.)*(1.-smoothstep(1.25,1.8,abs(lipCoord.x))) : 0.;
    float smoothLight = max(nose.slope,opening);
    float smoothFace = max(captured*muscle,max(noseEdge,max(smoothLight,.92*lipEdge)));
    vec3 incident = mix(normalize(form+n-original),roundNormal,smoothFace);
    vec2 lightPoint = mix(st,nose.point,smoothLight);
    vec2 lightUV = uv+(lightPoint-st)/vec2(724.*region.y,724.);
    // How much of the source this place of the head gets, from 0 behind it to 1.
    float towards = smoothstep(-.95,.95,dot((lightPoint-vec2(366.,261.))/vec2(211.,242.),sourceDirection));
    float source = max(sourceColor.r,max(sourceColor.g,sourceColor.b));
    // Living skin, without hair, lips and lashes.
    float live = (lifelike && surface<7. && surface!=1. && surface!=3. ? 1. : 0.)*muscle*smoothstep(.20,.42,skin.r)*smoothstep(.02,.09,skin.r-skin.b)
      *(1.-smoothstep(.80,.95,skin.r))*(1.-(1.-smoothstep(.9,1.15,abs(lipCoord.x)))*(1.-smoothstep(14.,24.,abs(lipCoord.y))));
    if (live>0.) {
      // Complexion already supplied the pore relief. Keep only a small,
      // broader colour variation that follows the moving skin.
      float uneven = strandNoise(skinPlace.xy*vec2(.13,.11))+.6*strandNoise(skinPlace.xy*vec2(.31,.27)+9.)-.8;
      skin *= 1.+live*.0175*uneven;
      // A smoothed portrait keeps grey shade on the bridge of the nose. Lit skin has one warm colour.
      skin = mix(skin,dot(skin,luma)*vec3(1.31,.93,.80),.18*live*softness);
      // A raised cheek catches the light above a shallow fold. This
      // colour stays in the skin as the lip turns through each vowel.
      float cheek = bell((abs(lipCoord.x)-1.57)/.72)*bell((lipCoord.y+58.)/39.);
      float warmth = max(0.,lips.w)*cheek*live*(.75+.45*uneven);
      skin *= 1.+warmth*vec3(.09,-.012,-.022);
      if (softness>0.) {
        // Small variations in colour rise with the skin of the cheek.
        float tone = strandNoise(skinPlace.xy*vec2(.065,.091))+.6*uneven-.5;
        skin *= 1.+live*softness*(.35+cheek)*tone*vec3(.027,-.016,-.025);
        // The fold already follows the cheek in relief.x. Drawing
        // another arc in pigment would leave two moving creases.
      }
      // Blood shows through where the skin turns from light to shade.
      skin *= 1.+live*bell((towards-.46)/.20)*min(1.,.5*source)*vec3(.075,-.005,-.030);
    }
    // The near half of Sophia's philtrum is cooler and lighter than the
    // cheek next to it. Match both colour ratios with a gradual falloff
    // to the base of the nose. Adding red alone left a pale band.
    if (softness>0. && (surface==2. || surface==4.)) {
      float above = surface==2. ? 1. : 0.;
      float surround = (1.-smoothstep(.78,1.48,abs(lipCoord.x)))
        *smoothstep(1.7,6.,abs(lipCoord.y))*(1.-smoothstep(22.,38.,abs(lipCoord.y)));
      float adjacent = surround*softness*muscle*(1.-.64*captured);
      float cool = clamp(1.51*skin.g-skin.r,0.,.078);
      float blue = clamp(skin.b-.744*skin.g,0.,.06);
      float skinTone = 1.-smoothstep(.45,.70,(skin.r-skin.g)/max(.05,skin.g));
      // The near side stretches into the cheek when she talks. Remove
      // only its surplus blue, leaving the lip pigment and luminance.
      float nearSide = 1.-smoothstep(-.6,.3,lipCoord.x);
      float warmth = surround*softness*muscle*skinTone*(.42+.45*above*nearSide);
      skin += adjacent*cool*vec3(.70,-.38,-.17)-vec3(0.,0.,blue*warmth);
      // The upper lip thins towards the near corner. Shade the skin
      // turning under its edge without touching the wet seam or teeth.
      float lipTop = 12.5+3.*lipCoord.x-6.*lipCoord.x*lipCoord.x;
      float edge = bell((lipCoord.y+lipTop)/5.);
      skin *= 1.-above*adjacent*edge*(vec3(.026,.063,.025)+nearSide*vec3(-.026,.081,.016));
      skin.r += above*adjacent*nearSide*.033*bell((lipCoord.y+8.)/7.);
    }
#ifdef LIFELIKE
    if (surface==10.) {
      // The neck: the long muscle from behind the ear to the notch of the collar stands out on the side away from
      // which the head turns, and the larynx goes up and down once in a swallow.
      float neckSkin = smoothstep(.10,.24,skin.r)*smoothstep(.03,.10,skin.r-skin.b)*smoothstep(424.,452.,st.y)*(1.-smoothstep(portrait.z-16.,portrait.z+22.,st.y));
      // Carry the cheek's pore scale onto the throat. Follow the torso through turns and soften the relief in shadow.
      if (softness>0. && hasDetail && neckSkin>0. && pixel<2.) {
        vec2 pores = .025+.45*abs(fract((platePoint-vec2(423.,263.))*.00148+.25)*2.-1.);
        float relief = reliefMap(pores,1.4*pixel);
        skin *= 1.+.14*neckSkin*softness*clamp(relief,-.085,.085)*(1.-smoothstep(1.,2.,pixel));
      }
      float fallen = clamp((st.y-425.)/(portrait.z-425.),0.,1.), along = st.x-mix(skullOrigin.x-52.,chinX+4.,fallen);
      float pulled = clamp(-1.7*posture.y,0.,1.)*smoothstep(.05,.3,fallen)*(1.-smoothstep(.80,1.,fallen));
      skin *= 1.+neckSkin*pulled*(.10*bell((along-3.)/6.)-.13*bell((along+8.)/7.));
      // Under the chin less of the light arrives than on the cheek, least of all from below, where the collar stands in its way.
      sourceOpen = 1.-neckSkin*mix(.30,.74,smoothstep(-.1,.45,sourceDirection.y));
      vec2 larynx = vec2((st.x-chinX-6.)/15.,(st.y-508.+11.*swallow.y)/8.);
      skin *= 1.+neckSkin*swallow.x*bell(larynx.x)*(.22*bell(larynx.y)-.28*bell(larynx.y-1.5));
    }
#endif
#if defined(ONLY_SURFACE) && defined(LIFELIKE)
    // An eye lies in its socket, and its white would take on the colour of the source like skin.
    if (surface==1.) sourceOpen = .40;
#endif
#ifdef LIFELIKE
    vec3 unlit = skin;
#endif
    skin = cabinLight(skin,incident,lightUV,lightPoint);
#ifdef LIFELIKE
    if (eyeLight.r>0. && surface<7. && surface!=3.) {
      // A weak light from the front that a shot gives the eyes and the lids round them.
      vec2 socketAt = (st-(st.x<ridge.x ? irises[0] : irises[1]).xy)/vec2(56.,40.);
      skin += unlit*eyeLight*exp2(-dot(socketAt,socketAt));
    }
#endif
    if (live>0.) {
      // A soft down at the edge of the cheek holds the light from behind it.
      float brink = max(0.,1.-textureLod(silhouette,uv,3.5).r);
      // Single flecks in rows would look like flaking paint.
      float down = .85+.3*strandNoise(vec2(dot(st,vec2(.55,.83))*.5,dot(st,vec2(.83,-.55))*.2));
      skin += live*.20*min(vec3(1.4),sourceColor)*smoothstep(.02,.45,brink)*smoothstep(.55,.95,towards)*down;
    }
#if defined(ONLY_SURFACE) && defined(FILMED)
    if (surface==1.) skin += lampInEye*(1.-skin);
#endif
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
