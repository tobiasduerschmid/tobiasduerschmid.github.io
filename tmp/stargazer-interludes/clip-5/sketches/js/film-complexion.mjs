// The light of the portable lamp and the return from the observatory window.
// All fine detail is in the rest surface, independent of the movie camera.
import * as T from '/three/three.module.js';
import { grainWindow,sampledDermis } from './crew/sampled-dermis.mjs';
import { dermalSample,dermis } from './crew/dermis.mjs';
import { tissueFields, microstructure, skinDisplacement } from './crew/relief.mjs';
import { strainResponse } from './crew/deformation.mjs';
import { tearContact,wetlineVertex } from './crew/wet-line.mjs';
import { lidProfile } from './crew/lids.mjs';
import { fitCanthi } from './crew/canthus.mjs';
import { captureFields, captureConfidence } from './crew/reflectometry.mjs';
import { cartilage } from './film-crew-nose.mjs';
import { tearMargin } from './film-crew-margin.mjs';
import { ocularMaterial, prepareCornea } from './film-crew-ocular.mjs';
import { oralMaterial, lipOpening } from './film-enamel.mjs';
import { filmCurve } from '/js/light-curve.mjs';
import { castShadows,pictureWidth } from './film-crew-shadow.mjs';
import { foldControls, expressionFolds } from './film-crew-folds.mjs';
import { ownWrinkles } from './rig/wrinkles.mjs';
import { neckControls, throatSurface } from './film-crew-neck.mjs';
import { castContact, contactUniforms } from './film-crew-contact.mjs';
import { pigmentProfile, crewLights, calibration, reflectance, sourceCount, sources } from './film-crew-light.mjs';
import { chartVertex, chartFragment } from './crew/skin-map.mjs';
import { layered, layeredSkin, skinLight } from './crew/skin-layers.mjs';

const vertexShader=`
  attribute vec4 features;
  attribute vec4 lidRegion;
  varying float lidInset;
  attribute float pinna;
  attribute vec2 cartilage;
  attribute vec3 albedoStops;
  varying float earWeight;
  varying vec3 depthBias;
  varying vec2 earShape;
  varying vec4 rim;
  attribute vec3 rest;
  #ifdef DENTAL
    varying mat3 arch;
  #endif
  uniform mat3 headBasis;
  attribute vec3 skinSpan;
  varying vec3 diffuseRest,distributed;
  #ifdef CORNEA
    uniform mat3 eyeFrame;
    varying mat3 eyeWorld;
  #endif
  attribute vec3 turning,bindNormal,complexionBase,reverse;
  varying vec3 restNormal,opposite,undercoat,posed;
  varying vec3 P,N,local,quarter;
  varying vec4 masks;
  varying vec2 st;
  ${chartVertex}
  ${skinDisplacement}
  #ifdef LID_CONTACT
    ${wetlineVertex}
  #endif
  void main(){
    vec3 surface=position;
    #ifdef DERMAL_SURFACE
      surface+=normal*displacement();
    #endif
    #ifdef LID_CONTACT
      wetDistance=separation(surface);
    #endif
    vec4 p=modelMatrix*vec4(surface,1.);
    P=p.xyz;
    N=mat3(modelMatrix)*normal;
    local=rest;
    posed=position;
    #ifdef DENTAL
      arch=mat3(modelMatrix)*headBasis;
    #endif
    #ifdef CORNEA
      eyeWorld=mat3(modelMatrix)*eyeFrame;
    #endif
    quarter=turning;
    restNormal=bindNormal;
    diffuseRest=mat3(modelMatrix)*headBasis*bindNormal;
    distributed=mat3(modelMatrix)*skinSpan;
    opposite=reverse;
    undercoat=complexionBase;
    masks=features;
    earWeight=pinna;
    earShape=cartilage;
    depthBias=albedoStops;
    rim=vec4(lidRegion.xyz,dot(normal,headBasis[1]));
    lidInset=lidRegion.w;
    st=uv;
    #ifdef SKIN_MAP
      chartPlace=chart;
    #endif
    gl_Position=projectionMatrix*viewMatrix*p;
  }`;

const lighting=`
  varying vec3 P,N,local,quarter;
  varying vec4 masks;
  varying vec2 st;
  uniform vec3 lamp;
  uniform float warmth,reflectionMask;
  float rand3(vec3 x){
    x=fract(.1031*x);
    x+=dot(x,x.yzx+31.32);
    return fract((x.x+x.y)*x.z);
  }
  float grain(vec3 v){
    vec3 f=fract(v),a=floor(v);
    f=f*f*(3.-2.*f);
    return mix(mix(mix(rand3(a),rand3(a+vec3(1,0,0)),f.x),
                   mix(rand3(a+vec3(0,1,0)),rand3(a+vec3(1,1,0)),f.x),f.y),
               mix(mix(rand3(a+vec3(0,0,1)),rand3(a+vec3(1,0,1)),f.x),
                   mix(rand3(a+vec3(0,1,1)),rand3(a+vec3(1,1,1)),f.x),f.y),f.z);
  }
  float lobe(vec3 n, vec3 l, vec3 v, float power) {
    return pow(clamp(dot(n,normalize(l+v)),0.,1.),power);
  }
  vec3 warm=vec3(1.,.578,.326);

`;

const skin=`
  ${lighting}
  ${filmCurve}
  uniform sampler2D pigment,second,bodyTone;
  uniform vec3 bodyColour;
  #ifdef FLESH
    uniform float fleshTinge,fleshLimit,fleshDetail,fleshSheen,fleshNeck,fleshCap;
  #endif
  uniform float piercing,lipMoisture,earShade,cheekBloom,cheekPad,reliefTilt;
  uniform vec3 orbit,jaw,nose,bite,ala;
  ${sources}
  ${reflectance}
  ${castContact}
  varying vec3 posed,diffuseRest,distributed;
  varying float earWeight;
  varying vec3 depthBias;
  varying vec2 earShape;
  varying vec4 rim;
  ${tearMargin}
  ${expressionFolds}
  ${throatSurface}
  uniform float studioHair;
  ${captureConfidence}
  ${chartFragment}
  ${ownWrinkles}
  ${dermis}
  ${sampledDermis}
  ${microstructure}
  ${strainResponse}
  // The mandibular shelf blocks the upper hemisphere. Keep the original
  // freckle and pore contrast underneath it, but soften leftover baked light.
  float jawShelter(){
    vec3 d=(local-jaw)*1000.;
    float halfWidth=1.-smoothstep(28.,66.,abs(d.x));
    float below=smoothstep(-4.,11.,-d.y)*(1.-smoothstep(14.,64.,-d.y));
    return halfWidth*below*smoothstep(4.,33.,-d.z);
  }
  // The upper neck is recessed under the lower edge of the jaw.
  // The falloff follows the mandible towards the ears, so a turn
  // carries the narrowest part of its contact shadow with it.
  float jawReturn(vec3 normal){
    vec3 d=(local-jaw)*1000.;
    float slope=1.-smoothstep(-.74,.42,restNormal.y);
    float recess=smoothstep(5.,41.,-d.z)*(1.-smoothstep(61.,121.,-d.z));
    float edge=d.y-.0087*d.x*d.x-.13*d.z;
    float fold=1.-smoothstep(1.28,20.,abs(edge+2.5));
    float distance=abs(d.x);
    float taper=(1.-smoothstep(36.,68.,distance));
    float upper=mix(.46,.92,clamp(slope,0.,1.))*(1.-smoothstep(.18,.86,normal.y));
    return 1.-.074*upper*taper*recess*fold;
  }
  // Take only the spatial frequency that lies between the high-resolution
  // measurement and a footprint about half a millimetre in radius. Use a
  // broad chromatic rejection for ink, hairs and folds in intrinsic shadow.
  // This perturbs the normal on the moving skin. It never offsets screen UVs.
  float microScan(vec4 cell,vec4 average){
    vec3 broad=average.rgb+vec3(.032,.016,.009);
    vec3 ratio=(cell.rgb-average.rgb)/broad;
    float signal=dot(ratio,vec3(.248,.612,.14));
    float spread=length(ratio-vec3(signal));
    float trust=smoothstep(.012,.087,average.r)*(1.-smoothstep(.39,.85,average.r));
    trust*=1.-smoothstep(.127,.398,abs(signal)+.49*spread);
    return trust*clamp(signal,-.27,.23);
  }
  float poreScan(float width){
    vec4 detail0=texture2D(pigment,st,-.21);
    vec4 detail1=texture2D(second,quarter.xy,-.19);
    float a=microScan(detail0,textureLod(pigment,st,1.46));
    float b=microScan(detail1,textureLod(second,quarter.xy,2.18));
    float w0=smoothstep(.1,.73,masks.x)*detail0.a;
    float w1=smoothstep(.23,.69,quarter.z)*detail1.a;
    // Average only perspectives that resolve this patch in both
    // dimensions. Unobserved pores come from the tissue field.
    vec2 sine=smoothstep(vec2(.169),vec2(.568),captureAngle(local,restNormal));
    float where=mix(w0*sine.x*a,b,.87*w1*sine.y);
    float fidelity=1.-smoothstep(.15,.38,width*1000.);
    fidelity*=1.-smoothstep(.02,.31,abs(masks.a));
    fidelity*=1.-smoothstep(.11,.55,rim.x);
    fidelity*=smoothstep(-.028,.019,local.z-orbit.z);
    fidelity*=1.-smoothstep(.011,.056,local.y-orbit.y);
    return fidelity*where;
  }
  vec3 skinNormal(vec3 n,Surface layer,float relief,out Throat throat,out float fleck,out float height,out float compression,out float measured){
    float pore=grain(local*1830.);
    float thread=grain(local*698.);
    fleck=grain(local*143.);
    float footprint=max(length(dFdx(local)),length(dFdy(local)));
    float fine=1.-smoothstep(.00015,.00052,footprint);
    height=(.56*pore+.32*thread+.12*fleck-.5)*fine;
    vec3 X=dFdx(P),Y=dFdy(P),s=cross(Y,n),t=cross(n,X);
    float determinant=dot(X,s);
    compression=skinCompression(1000.*footprint,fleck-.5);
    #ifdef SKIN_LINES
      // The scanned wrinkles carry the lines; of the drawn ones only a soft hollow stays under them.
      compression*=.4;
    #endif
    throat=neckSurface(1000.*footprint);
    float bump=.000021*height-.000093*compression+throat.relief
    #ifdef FLESH
      *fleshNeck
    #endif
      +layer.height+.000061*relief;
    if(st.x<1.)bump+=lidCrepe(1000.*footprint);
    measured=0.;
    #ifndef HAND_FINISH
    #ifdef SKIN_MAP
      // Fine height baked from the paintings' own pores and lines; fades before it would alias.
      Chart place=chartAt();
      float texel=max(length(place.dx),length(place.dy))*float(textureSize(skinFine,0).x);
      measured=st.x<1.?(textureGrad(skinFine,place.at,place.dx,place.dy).r-.5)*.62*(1.-smoothstep(.7,2.2,texel)):0.;
      // Pores finer than any painting resolves: MetaHuman's scanned micro relief, repeated 44 times across the chart as Epic
      // does (one tile is about 6 mm of cheek). Its mip levels flatten it by themselves as the camera backs away.
      if(st.x<1.)bump+=.000016*(textureGrad(skinMicro,44.*place.at,44.*place.dx,44.*place.dy).r-.5)*(1.-masks.b);
    #else
      measured=poreScan(footprint);
    #endif
    bump+=.000127*measured;
    #endif
    vec2 lean=vec2(0.);
    vec4 frame=vec4(0.);
    #if defined(SKIN_RELIEF) && !defined(HAND_FINISH)
      if(st.x<1.){
        Chart spot=chartAt();
        // Pores and fine lines as tilts of the surface, in the chart's own directions; the lips keep less (their furrows are in the map's height).
        lean=(textureGrad(skinPores,spot.at,spot.dx,spot.dy).rg-.5)*(1.+.35*masks.b);
        frame=vec4(spot.dx,spot.dy);
        #ifdef SKIN_LINES
          // Folds beside the mouth, frown, raised brows and squint, as strong as the acting has them on this side of the face.
          vec4 acted=mix(creaseR,creaseL,smoothstep(-.004,.004,local.x-jaw.x));
          float down=1.-spot.at.y;
          float strip=(1.-smoothstep(.035,.06,abs(spot.at.x-.5)))*(1.-smoothstep(.375,.395,down));
          float low=smoothstep(.325,.35,down);
          float share=mix(mix(acted.z,mix(acted.w,acted.x,smoothstep(.43,.49,down)),low),acted.y,strip);
          if(share>.004)lean+=1.15*share*(textureGrad(skinLines,spot.at,spot.dx,spot.dy).rg-.5);
        #endif
        #ifdef OWN_RIG
          lean+=2.*foldGain*foldLayer(foldTilt,spot,foldShares(spot)).rg;
        #endif
      }
    #endif
    float sx=dFdx(bump)+dot(layer.slope,dFdx(local));
    float sy=dFdy(bump)+dot(layer.slope,dFdy(local));
    // At a grazing silhouette a single texel can span a wide sliver of
    // skin. Filter the reconstructed gradient so a stray saturated back
    // light cannot travel through the jaw from one adjacent triangle.
    vec3 grad=(sx*s+sy*t)/max(1.e-10,abs(determinant));
    float distance=dot(grad,grad);
    float limit=.47+.48*masks.b;
    grad*=inversesqrt(1.+distance/(limit*limit));
    vec3 result=normalize(n-sign(determinant)*grad);
    if(dot(lean,lean)>0.){
      // The chart's u and v directions on the surface, from how position and chart place change across the screen.
      vec3 along=s*frame.x+t*frame.z,up=s*frame.y+t*frame.w;
      float unit=inversesqrt(max(1.e-24,max(dot(along,along),dot(up,up))));
      result=normalize(result+reliefTilt*unit*(along*lean.x+up*lean.y));
    }
    return result;
  }
  float oralCavity(){
    vec3 tissue=local-bite;
    float edge=1.-smoothstep(.006,.014,abs(tissue.y));
    edge*=1.-smoothstep(.012,.025,abs(tissue.x));
    // Only as deep as a mouth is: without the far limit the nape, at the same height, was darkened in a rectangle.
    // Only what lies behind the wet line of the lips. Without this a box of 5 by 3 cm of the outer skin round the mouth counted as its inside:
    // no sheen, no light through the skin, and dark fields with straight sides beside both corners.
    edge*=smoothstep(.04,.4,-masks.a);
    return edge*(1.-smoothstep(-.014,.001,tissue.z))*smoothstep(-.085,-.07,tissue.z);
  }
  ${cartilage}
  // Use the inpainted primer at the edges of the external ear. These
  // narrow patches include hair and background in both flat references.
  float rimOfEar(vec3 d,float lateral){
    float pinna=smoothstep(2.,2.48,abs(lateral))*(1.-smoothstep(.023,.047,abs(d.z)));
    float edge=smoothstep(-.005,.005,d.y)+1.-smoothstep(-.048,-.033,d.y);
    return pinna*(.19+.73*edge);
  }
  // Mara's moving hardware covers different points on the two surfaces.
  // Remove the capsule from each source independently, preserving the skin
  // photographed by the other camera beneath the free end of the boom.
  float micFree(vec2 uv,vec2 a,vec2 b){
    float t=clamp(dot(uv-a,b-a)/dot(b-a,b-a),0.,1.);
    return smoothstep(.016,.026,length(uv-mix(a,b,t)));
  }
  vec3 nasalSkin(sampler2D source,vec2 uv,vec2 center,vec3 paint,float mip){
    float hole=1.-smoothstep(.0021,.0049,length(uv-center));
    if(hole<=0.)return paint;
    vec2 stepY=vec2(.0008,.0051);
    vec3 above=textureLod(source,uv+stepY,mip).rgb;
    vec3 below=textureLod(source,uv-stepY,mip).rgb;
    return mix(paint,.5*(above+below),hole);
  }
  // Each camera has its own visibility field. Consume the side projection
  // first and let the frontal image fill only its uncovered part.
  // On Malik's far temple the painted edge of the old hairline runs
  // diagonally through the angled exposure. Replace that strip with the
  // clean frontal pigment before the physical curls cast their shadows.
  float templeStatus(vec2 uv){
    float edge=uv.y+.92*(uv.x-.7);
    float overlap=smoothstep(.78,.826,uv.y)*smoothstep(.622,.672,uv.x);
    return 1.-studioHair*overlap*smoothstep(.843,.866,edge);
  }
  vec4 portrait(vec3 ground,float lateral){
    // The underside of the raised nose is seen in the angled portrait.
    // Keep it together, since a split across the alae doubles the nostrils.
    vec3 d=local-nose;
    float nasal=(1.-smoothstep(.018,.026,abs(d.x)))*(1.-smoothstep(.013,.025,abs(d.y)));
    nasal*=smoothstep(-.034,-.016,d.z);
    vec4 front=texture2D(pigment,st,-.55), side=texture2D(second,quarter.xy,-.55);
    if(piercing>.5){
      front.a*=micFree(st,vec2(.388,.354),vec2(.452,.341));
      side.a*=micFree(quarter.xy,vec2(.479,.426),vec2(.551,.412));
      front.rgb=nasalSkin(pigment,st,vec2(.4993,.5073),front.rgb,1.2);
      side.rgb=nasalSkin(second,quarter.xy,vec2(.5996,.6259),side.rgb,2.25);
    }
    vec3 pole=normalize(restNormal+vec3(0.,0.,.00001));
    vec2 mask=vec2(masks.r*front.a,templeStatus(quarter.xy)*quarter.z*side.a);
    vec2 confidence=observations(local,pole,nasal,clamp(mask,0.,1.));
    float weight=confidence.x,coverage=confidence.y;
    vec3 earSpace=local-hairPivot;
    float edge=smoothstep(.51,1.13,abs(lateral))*(1.-smoothstep(-.027,.009,local.z-orbit.z));
    float lower=edge*(1.-smoothstep(.001,.036,local.y-jaw.y));
    coverage*=1.-max(rimOfEar(earSpace,lateral),lower*.89);
    float margin=max(smoothstep(.41,1.26,abs(lateral)),smoothstep(-.016,.007,jaw.y-local.y));
    vec3 straight=pigmentAt(front.rgb,textureLod(pigment,st,2.4).rgb,
                            studioStops(pole,faceField),ground,margin);
    vec3 turned=pigmentAt(side.rgb,textureLod(second,quarter.xy,3.25).rgb,
                          studioStops(pole,sideField),ground,margin);
    vec2 distanceToRim=(quarter.xy-cheekSpot.xy)/cheekSpot.zw;
    float angleMask=1.-smoothstep(.13,1.23,length(distanceToRim));
    float cheek=smoothstep(.81,1.78,abs(lateral))*(1.-smoothstep(-.041,.002,local.z-orbit.z));
    cheek*=1.-smoothstep(.19,.87,earWeight);
    coverage*=1.-max(cheek*.29,cheekGain*angleMask*weight);
    vec3 primer=oppositeGrain(ground,coverage);
    vec3 reflectivity=mix(primer,mix(straight,turned,weight),coverage);
    // Keep the individual hairs out of the soft base colour.
    // The groom provides the missing coverage in the inner brow.
    float temple=abs(1000.*(local.x-jaw.x))-27.;
    float ridgeHeight=1000.*(local.y-orbit.y)-17.47-.094*temple;
    float brow=exp(-.5*pow(abs(ridgeHeight/2.85),2.));
    brow*=smoothstep(-14.,-7.,temple)*(1.-smoothstep(4.,15.,temple));
    float blocked=1.-smoothstep(.097,.44,luminance(reflectivity)/max(.009,luminance(primer)));
    float veil=brow*blocked*smoothstep(.501,.794,cheekPad);
    reflectivity=mix(reflectivity,primer,.065*veil);
    vec3 tint=reflectivity/max(midTone,vec3(.014));
    float cold=smoothstep(.04,.42,max(tint.b,tint.g)-tint.r);
    reflectivity=mix(reflectivity,primer,.89*cheek*cold);
    if(piercing>.5){
      // Mara's soot is a thin film over the malar plane. Keep its fine,
      // dark particles while suppressing the green halo under the headset.
      float sootRadius=length(distanceToRim*vec2(.675,.89));
      float soot=(1.-smoothstep(.51,1.73,sootRadius))*weight;
      float amount=luminance(reflectivity)/max(.004,luminance(midTone));
      vec3 skin=midTone*amount;
      reflectivity=mix(reflectivity,skin,.54*soot);
    }
    return vec4(reflectivity,coverage);
  }
  // Restore the vermilion just outside the moving lip seal.
  vec3 softenCrease(vec3 pigment,vec3 ground){
    vec3 fromLip=(local-bite)*1000.;
    float density=luminance(pigment)/max(.006,luminance(ground));
    float lipEdge=(1.-smoothstep(1.3,5.8,abs(fromLip.y)));
    lipEdge*=smoothstep(-15.,-4.5,fromLip.z)*(1.-smoothstep(25.,32.,abs(fromLip.x)));
    lipEdge*=1.-smoothstep(.22,.54,-masks.a);
    float pigmentLoss=1.-smoothstep(.07,.54,density);
    vec3 vermilion=ground*vec3(.882,.565,.643);
    return mix(pigment,vermilion,.776*lipEdge*pigmentLoss);
  }
  // Epic's body pattern is redder at knuckles, pads and forearms than these faces are; keep its light and dark, and two fifths of its hue.
  vec3 bodyVariation(vec3 factor){
    float level=dot(factor,vec3(.35,.5,.15));
    return mix(vec3(level),factor,.4);
  }
  #ifdef FLESH
  // A warm lamp on warm skin multiplies red by red: brown faces and shadows turn brick-coloured, which no eye and no painted portrait
  // shows. Beyond a tenth above the person's own ratio of red to green only two fifths of the excess stay; the brightness is kept.
  vec3 restrained(vec3 c,float share,float kept){
    float limit=share*dermal.r/dermal.g,ratio=c.r/max(.00005,c.g);
    if(ratio<=limit)return c;
    float wanted=limit+kept*(ratio-limit);
    vec3 softer=vec3(c.r,c.r/wanted,c.b*mix(1.,ratio/wanted,.8));
    return softer*luminance(c)/max(.00005,luminance(softer));
  }
  #endif
  float visibilityAt(float mask,float below,float reach,float nostril){
    float tissue=clamp(masks.g,.005,1.);
    float throat=smoothstep(.002,.031,below)*(1.-smoothstep(2.35,3.21,reach));
    float occlusion=.51+.49*sqrt(tissue);
    occlusion=mix(occlusion,.886+.114*tissue,mask);
    occlusion=mix(occlusion,max(.89,occlusion),throat);
    return mix(occlusion,tissue,oralCavity())*(1.-.327*nostril);
  }
  // The exterior ear has a much narrower range of baked visibility than
  // the cheek. Expand it within the measured ear weights only.
  float auricle(vec3 d,float reach){
    float outline=smoothstep(2.04,2.47,reach)*(1.-smoothstep(.017,.032,abs(d.z)));
    outline*=1.-smoothstep(.022,.04,abs(d.y+.023));
    return max(.56*outline,smoothstep(.08,.73,earWeight));
  }
  // The cheek and jaw carry most of the fine vellus coat. The lips,
  // eyelids and nose must not pick up the same rim around their contours.
  float vellus(float reach,float neck){
    float cheek=smoothstep(.59,1.23,reach);
    float chin=smoothstep(.002,.027,bite.y-local.y);
    float jawline=smoothstep(.011,.076,orbit.y-local.y);
    float growth=max(cheek,chin);
    float border=mix(.20,1.,jawline);
    return growth*border*(1.-.76*neck)*(1.-.8*earWeight);
  }
  vec3 transmission(vec3 n,float back,float ridge){
    vec3 cartilage=vec3(.11,.035,.021)*(.33+.81*max(0.,-back));
    vec3 top=vec3(.136,.184,.211)*(.08+.93*max(n.y,0.));
    Ray bulb=illuminate(${sourceCount},P);
    return cartilage*min(vec3(.9),bulb.energy)*.21+top*ridge*ambient;
  }
  ${layered()}
  ${layeredSkin}
  #ifdef FACE_ONLY
  void main(){layeredHead();}
  #else
  void main(){
    #ifdef LAYERED
      if(st.x<1.){layeredHead();return;}
    #endif
    vec3 V=normalize(cameraPosition-P);
    vec3 L=normalize(lamp-P);
    vec3 n=normalize(N);
    #ifdef HAND_FINISH
    n=palmNormal(n,P,st);
    #endif
    float below=jaw.y-local.y;
    vec3 orbitOffset=1000.*(local-vec3(sign(local.x)*abs(orbit.x),orbit.yz));
    float span=max(.001,abs(orbit.x-jaw.x));
    float lateral=(local.x-jaw.x)/span;
    float reach=abs(lateral);
    float neck=smoothstep(-.018,.031,below)*(1.-smoothstep(.122,.18,below));
    neck*=1.-smoothstep(2.1,3.24,reach);
    // Hands use the same shader without the head's projection attributes.
    bool head=st.x<1.;
    vec3 ground=head&&dot(undercoat,undercoat)>.0001?undercoat:dermal.rgb;
    #ifdef SKIN_MAP
      Chart place=chartAt();
      vec4 sampled=vec4(ground,0.);
      if(head){
        // Read the map a little finer than the default filter would: that filter is safe against shimmer but soft, and
        // sixteen samples along the slope already guard the grazing angles.
        vec3 tone=textureGrad(skinColour,place.at,.62*place.dx,.62*place.dy).rgb;
        // From a group shot's distance a face covers a few hundred pixels and its pores fall between them. What must
        // stay readable there are the features a camera still resolves: lines, lips, lids, moles. Keep their contrast
        // against the skin around them (the same texel read two levels wider), growing with distance.
        float texels=max(length(place.dx),length(place.dy))*float(textureSize(skinColour,0).x);
        float distant=smoothstep(1.5,6.,texels);
        if(distant>0.){
          vec3 around=textureGrad(skinColour,place.at,4.*place.dx,4.*place.dy).rgb;
          #ifdef FLESH
            tone*=pow((tone+.01)/(around+.01),vec3(.25*distant));
          #else
            tone*=pow((tone+.01)/(around+.01),vec3(.55*distant));
          #endif
        }
        #ifdef OWN_RIG
          // The blood that a contracting muscle presses out or holds, and the shade in its folds (rig/wrinkles.mjs).
          tone=flushed(tone,foldGain*foldLayer(foldTone,place,foldShares(place)));
        #endif
        sampled=vec4(tone,1.);
      }
      vec3 baked=head?textureGrad(skinFine,place.at,place.dx,place.dy).rgb:vec3(.5,0.,0.);
      // Epic's cavity: pores and fine lines hold a little less light and no sheen. 1 on level skin.
      float pit=1.;
      #ifdef SKIN_RELIEF
        if(head)pit=clamp(textureGrad(skinPores,place.at,place.dx,place.dy).b/.75,0.,1.2);
      #endif
      float sooty=0.;
      #ifdef SKIN_SOOT
        // Soot is a thin matte film: it takes colour away and, further down, the sheen with it.
        vec3 sootFilm=mix(vec3(1.),textureGrad(skinSoot,place.at,place.dx,place.dy).rgb,head?sootAmount:0.);
        sampled.rgb*=sootFilm;
        sooty=1.-dot(sootFilm,vec3(.3,.5,.2));
      #endif
    #else
      vec4 sampled=head?portrait(ground,lateral):vec4(ground,0.);
    #endif
    float fleck,fineHeight,compression;
    Throat throat;
    float footprint=1000.*max(length(dFdx(local)),length(dFdy(local)));
    Surface layer=skinRelief(footprint);
    #ifndef HAND_FINISH
      if(head){
        float strength=(1.-smoothstep(.36,.96,footprint))*(1.-.83*masks.b);
        strength*=1.-smoothstep(.33,.87,rim.x);
        deformPores(layer,local,posed,strength);
      }
    #endif
    float outside=head?peripheralSkin(local):1.;
    float coverage=1.;
    if(head){
      float shield=max(abs(masks.a),masks.b);
      coverage=(1.-smoothstep(.04,.41,shield))*(1.-smoothstep(.02,.41,rim.x));
      outside*=coverage;
    }
    float extend=coverage*mix(outside,1.,1.-sampled.a);
    #ifdef SKIN_MAP
      float bare=0.;
    #else
      float bare=head?intrinsicStrength*clearSkin(local,orbitOffset,coverage):0.;
    #endif
    extend=mix(extend,1.,bare);
    vec3 donor=tissueGrain(local-jaw,restNormal,footprint);
    float measured;
    vec3 micro=skinNormal(n,layer,extend*dot(donor,vec3(.26,.58,.16)),throat,fleck,fineHeight,compression,measured);
    vec3 light=sampled.rgb*(1.+.031*fineHeight+.033*(fleck-.5));
    if(!head){
      // Torso, arms and hands: the person's tone times MetaHuman's scanned variation over the body (redder knuckles and palms,
      // veins, paler inner arms), in the body's own chart, which is the second tile.
      light=bodyColour*layer.tint*(1.+.031*fineHeight+.033*(fleck-.5))*bodyVariation(2.*texture2D(bodyTone,vec2(st.x-1.,st.y)).rgb);
    }
    Ala wing=Ala(0.,0.,0.);
    if(head)wing=nostrils();
    float nostril=wing.interior;
    float tarsalOil=1.;
    float padArea=head?mandibularPad(local)*(.08+.92*cheekBloom):0.;
    if(head){
      #ifdef SKIN_MAP
        light=alarSkin(wing,light,ground);
      #else
        light=alarSkin(wing,softenCrease(light,ground),ground);
      #endif
      light=upperLid(light,ground,midTone,local,rim,lidClosure);
    }
    float visibility=visibilityAt(sampled.a,below,reach,nostril);
    // The place where the lips meet is measured on the closed mouth. Where they part, each sees the other one and the light in front.
    if(head)visibility=mix(visibility,max(visibility,.8),smoothstep(.1,.6,masks.b));
    // The posed head already casts a directional shadow at each fixture.
    // On the throat only its residual ambient contact is missing. Leave
    // sleeves and the collar on their original wider occlusion profile.
    float throatArea=head?throat.mask:0.;
    float contact=mix(chinShade(posed),1.,.81*throatArea)*collarShade(posed);
    if(head){
      #ifdef SKIN_MAP
        // The map is already the skin's own colour: no painted shade to take back, no white point to apply.
        light*=layer.tint*clamp(1.-.16*compression,.78,1.08);
      #else
      light=mix(light,ground,max(.24*jawShelter(),throat.original));
      light*=exp2(depthBias*(1.-.572*padArea))*layer.tint*skinBalance*clamp(1.-.16*compression,.78,1.08);
      #endif
      // Keep the fold pigment and the small mark on the same moving skin.
      float pad=exp(-dot(orbitOffset.xy/vec2(15.1,5.34)+vec2(0.,1.62),orbitOffset.xy/vec2(15.1,5.34)+vec2(0.,1.62)));
      pad*=smoothstep(1.7,10.,orbitOffset.z);
      #ifndef SKIN_MAP
      light=mix(light,midTone*vec3(1.174,1.038,.915),(.103+.077*cheekPad)*pad);
      #endif
      float lateralLid=(sign(local.x)*orbitOffset.x+.5)/13.6;
      float belowLid=-3.72+1.09*lateralLid+2.27*lateralLid*lateralLid-orbitOffset.y;
      float orbitalScale=(1.-smoothstep(.76,1.42,abs(lateralLid)))*smoothstep(3.,10.2,orbitOffset.z);
      float belowRoll=(belowLid-6.02-.39*lateralLid)/1.17;
      // Broken sheen just below the translucent rim over the orbital muscle.
      float tarsalFold=exp(-.5*belowRoll*belowRoll);
      tarsalOil=1.+orbitalScale*(.027-.206*tarsalFold);
      float rimCrest=(belowLid-3.12-.124*lateralLid)/1.41;
      float rimFlesh=exp(-.5*rimCrest*rimCrest);
      #ifdef DRAWN_SHADE
      // Drawn shade and light under the lower lid, from the time of the projected paintings; the head's own shape and the lamps make them now.
      light*=1.-.222*orbitalScale*tarsalFold;
      light*=1.+vec3(.093,.105,.116)*orbitalScale*rimFlesh;
      #endif
      float ink=smoothstep(.42,1.,studioHair)*(1.-smoothstep(.167,.46,luminance(light)));
      vec3 detailTint=layer.tint*(1.+.044*fineHeight+.042*(fleck-.5));
      #ifndef SKIN_MAP
      light=nativeTissue(light,outside,detailTint,ink);
      light=mix(light,bareTone(local,orbitOffset,detailTint,compression),bare);
      #endif
      light*=throat.pigment*mix(vec3(1.),vec3(.067,.032,.025),throat.mark);
      contact*=1.-(.058-.021*throat.mask)*jawShelter();
      #ifdef FLESH
        // The hair that now stands on these heads casts its own shadow; the analytic one put a dark band on the bare forehead.
        contact*=mix(1.,hairShade(),.3)*jawReturn(n);
      #else
        contact*=hairShade()*jawReturn(n);
      #endif
    }
    // The portrait coverage already falls away at the jaw. Let the
    // actual lamps and moving chin supply its shadow only once.
    visibility=mix(visibility,.958+.042*visibility,.66*outside);
    visibility*=contact;
    float ear=head?auricle(local-hairPivot,reach):0.;
    float exposed=smoothstep(.113,.449,masks.g);
    float convexFold=smoothstep(.008,.165,earShape.y);
    float groove=1.-smoothstep(-.192,-.008,earShape.y);
    float ridge=exposed*mix(.77,1.,convexFold);
    float fitted=smoothstep(.01,.48,earShape.x);
    vec3 throughEar=vec3(0.);
    if(ear>.001){
      // Nine inward rays measured the shortest reliable exit from
      // each vertex. Distances are in mm. Old packets have no exit data.
      vec3 chroma=exp(-vec3(.271,.542,.771)*max(1.,earShape.x));
      throughEar=.548*ear*fitted*chroma*(.3+.7*exposed);
      // The core and rim have similar pigment. Their contrast comes
      // from the shape of the folds and the area of the visible sky.
      float shelter=smoothstep(-.024,.011,local.y-hairPivot.y);
      float hairline=1.-smoothstep(.014,.032,local.z-hairPivot.z);
      float shadow=1.-(.106+.521*earShade)*hairline*shelter;
      float cavity=(.265+.562*exposed)*(1.+.19*convexFold-.285*groove)*shadow;
      visibility=mix(visibility,cavity*contact,ear);
    }
    light*=1.+mix(.136*(1.-sampled.a),.048,bare)*(grain(local*517.)-.5);
    // Cartilage catches a narrow reflection along the antihelix. The
    // recessed canal stays diffuse even in a strong backlight.
    float wet=.695*masks.b+.14*max(0.,masks.a)+.06*nostril;
    wet+=ear*(.043+.092*convexFold)*ridge;
    wet+=.51*smoothstep(.791,.955,rim.x);
    wet=clamp(tarsalOil*wet+layer.wet,0.,.96);
    #ifdef SKIN_MAP
      // Soot is matte; so is skin under cropped hair.
      wet*=(1.-.85*sooty)*(1.-.7*baked.g);
    #endif
    vec3 spec;
    #ifdef FLESH
      float detailGain=fleshDetail;
    #else
      float detailGain=.34;
    #endif
    vec3 shaped=normalize(mix(n,micro,detailGain*(1.-.78*padArea)));
    // The nasolabial plane scatters light across a folded smile. Preserve
    // the moving ridge for oil and sweat, broadening only the soft diffuse
    // normal over the cheek muscle between the mouth and the nasal wing.
    if(head){
      float zone=smoothstep(-.013,.002,local.z-orbit.z)*smoothstep(.21,.57,reach);
      zone*=(1.-smoothstep(1.03,1.54,reach))*smoothstep(-.006,.016,nose.y-local.y);
      zone*=smoothstep(-.022,.002,local.y-bite.y);
      shaped=normalize(mix(shaped,diffuseRest,.46*zone));
      vec3 offset=1000.*(local-nose);
      float alar=(1.-smoothstep(13.,23.,abs(offset.x)))*smoothstep(-25.,-9.,offset.z);
      alar*=1.-smoothstep(11.,26.,abs(offset.y));
      vec3 foldOffset=(orbitOffset-vec3(-sign(local.x)*3.,-7.,6.))/vec3(15.,7.,16.);
      float aroundEye=exp(-.5*dot(foldOffset,foldOffset));
      float bridge=smoothstep(6.,16.,offset.y)*(1.-smoothstep(19.,34.,offset.y));
      float wrap=max(alar,aroundEye)*(1.-.94*nostril);
      float blend=.624*alar+cheekPad*(.251*wrap+.087*aroundEye);
      shaped=normalize(mix(shaped,distributed,clamp(blend,0.,.92)));
      // Restore the diffuse tone underneath fine folds. The turning brow,
      // eyelid and nasal bridge still occlude each actual lamp in the set.
      vec3 substrate=mix(ground,midTone,.74);
      float stain=1.-smoothstep(.315,.963,luminance(light)/max(.01,luminance(substrate)));
      #ifndef SKIN_MAP
      light=mix(light,substrate,cheekPad*.411*wrap*stain*(1.-.78*bridge));
      light=mix(light,mix(ground,midTone,.664),.492*alar*(1.-nostril));
      #endif
      // The rounded nose casts a soft occlusion over both wings. Keep
      // relief shading on the lower side and a narrow return on top.
      float arch=smoothstep(-1.,6.8,-offset.y)*(1.-smoothstep(7.,12.8,-offset.y));
      #ifdef DRAWN_SHADE
      light*=1.-(.103-.079*cheekPad)*arch*alar*(1.-nostril);
      #endif
      float slope=exp(-.061*pow(abs(abs(offset.x)-11.8),2.));
      float tip=exp(-.017*pow(abs(offset.y-1.21),2.));
      wet=mix(wet,.571,.719*tip*alar*smoothstep(-.09,.67,restNormal.z)*(1.-.59*slope));
      // Fine capillaries give the apple of the cheek a distinct hue.
      vec3 cheekPoint=vec3(abs(orbitOffset.x)-8.21,orbitOffset.y+22.8,orbitOffset.z-13.2);
      vec3 patchUV=cheekPoint/vec3(13.7,10.1,15.8);
      float blush=exp(-.5*dot(patchUV,patchUV))*smoothstep(.011,.025,abs(local.x));
      light*=1.+cheekBloom*blush*vec3(.061,-.019,.008);
    }
    // Recover the pore contrast attenuated by the two low-frequency
    // pigment fits. The same rest-space field drives oil and albedo.
    float detail=measured*sampled.a*(1.-smoothstep(.05,.56,masks.b));
    vec2 mark=skinMarks(footprint);
    float fineScale=mix(.226+.633*cheekBloom+.39*outside,.246,bare);
    float strength=mix(mix(.31,.476,extend)*coverage,(.951-.082*neck)*sqrt(1.-.486*mark.y*mark.y),bare);
    light*=1.+bare*mark.x*vec3(.946,1.113,1.168);
    #ifdef SKIN_MAP
      // The map carries its own pores. The grown grain only adds what is finer than its texels.
      light*=1.+.35*strength*donor;
    #else
    light*=1.+strength*donor;
    light*=clamp(1.+fineScale*detail,.835,1.148);
    #endif
    wet=clamp(wet-.42*detail,.0,.96);
    wet=clamp(wet-.19*luminance(donor),.0,.96);
    float fibre=head?vellus(reach,neck):.045;
    // Compute the two diffuse scales before applying pores and specular.
    // The body and the inside of the lips do not use the face diffusion field.
    float scattering=head?.944*(1.-.87*oralCavity()):0.;
    scattering*=1.-.75*ear;
    scattering*=1.-.83*throat.mask;
    float softFold=head?palpebralLobe(rim,lidClosure):0.;
    vec3 mean=mix(shaped,distributed,scattering);
    if(softFold>.00001){
      vec3 pad=orbitSurface(orbitOffset,sign(local.x));
      shaped=normalize(mix(shaped,pad,.874*softFold));
      mean=mix(mean,pad*.917,.78*softFold);
    }
    vec3 padDirection=shaped;
    if(padArea>.0001){
      padDirection=padNormal(local);
      mean=mix(mean,padDirection*.86,.47*padArea);
    }
    vec3 dome;
    vec3 faceNormal=normalize(mat3(modelMatrix)*headBasis*vec3(0.,0.,1.));
    vec3 film=micro;
    #ifdef FLESH
      // The film of oil bridges the small ridges of a smile on full young cheeks; followed exactly, each of them shone like a wet thread. Pores stay.
      if(head)film=normalize(mix(n,normalize(distributed),.95*cheekPad*(1.-smoothstep(.1,.5,max(masks.b,ear)))*(1.-smoothstep(.2,.7,rim.x)))+micro-n);
    #endif
    vec3 incident=cabinIrradiance(shaped,film,V,wet,fibre,mean,throughEar,padArea,
                                   padDirection,faceNormal,dome,spec);
    if(head){
      // Soft return from the malar pad reaches the underside of the
      // eye and the alar sulcus. Fall off across the nearby cheek.
      float socket=exp(-.5*dot((orbitOffset-vec3(0.,-9.,7.))/vec3(13.9,6.3,12.2),
                              (orbitOffset-vec3(0.,-9.,7.))/vec3(13.9,6.3,12.2)));
      vec3 noseOffset=(local-nose)*1000.;
      vec3 alarFold=(vec3(abs(noseOffset.x),noseOffset.yz)-vec3(11.,-2.1,-11.6))/vec3(7.1,7.8,11.8);
      float returnMask=max(socket,.96*exp(-.5*dot(alarFold,alarFold)));
      returnMask*=(.18+.82*cheekPad)*(1.-smoothstep(.12,.81,nostril))*(1.-smoothstep(.24,.71,rim.x));
      incident+=returnMask*(.401*ambient+.082*luminance(incident))*vec3(1.11,.923,.811);
      #ifdef FLESH
        // Pale sheets of sheen beside the nose and at the inner corner under the eye: no painting has them.
        float oil=1.-.75*returnMask;
        vec2 innerLid=vec2(sign(local.x)*orbitOffset.x+11.,orbitOffset.y+11.)/vec2(8.,7.);
        vec2 besideNose=vec2(abs(noseOffset.x)-19.,noseOffset.y-6.)/vec2(6.,11.);
        oil*=1.-.7*max(exp(-.5*dot(innerLid,innerLid)),exp(-.5*dot(besideNose,besideNose)));
      #else
      float oil=1.-.65*returnMask;
      #endif
      spec*=oil;
      // The oily nose ridge is soft where the two alar cartilages turn
      // into the cheek. Suppress a second thin highlight along the fold.
      float crease=smoothstep(6.,11.,abs(noseOffset.x))*(1.-smoothstep(15.,23.,abs(noseOffset.x)));
      spec*=1.-.472*crease*exp(-.005*dot(noseOffset.yz+vec2(0.,12.),noseOffset.yz+vec2(0.,12.)));
    }
    // A collar can return part of the key into the underside of the
    // jaw. The diffuse environment already contains ambient bounce.
    float foldBack=1.-smoothstep(-.83,.71,n.y);
    vec3 direct=max(vec3(0.),incident-ambient*vec3(.416,.43,.46));
    float energy=min(1.,luminance(direct)/max(.0001,luminance(incident)));
    vec3 chest=(.056+.134*foldBack)*luminance(direct)*vec3(1.08,.955,.891);
    float screened=1.-smoothstep(.11,.42,energy);
    incident+=neck*(chest+(.188+neckReturn)*.48*energy*direct);
    incident+=neck*screened*min(.16*dome,.34*incident);
    float belowJaw=smoothstep(.0,.036,below)*(1.-smoothstep(.064,.101,below));
    incident+=belowJaw*neck*min(.122*dome,.19*incident)*vec3(1.04,.978,.824);
    // A broad part of the environment remains visible on oblique skin
    // facing the return from the window and the top of the collar.
    float inward=1.-smoothstep(.036,.71,dot(n,faceNormal));
    float shadowed=1.-smoothstep(.19,.58,luminance(incident)/(luminance(dome)+.001));
    float wrap=bare*(1.-.64*ear)*inward;
    incident+=vec3(.014,.184,.197)*ambient*wrap;
    incident+=bare*neck*(.12+.24*shadowed)*min(dome,2.1*incident)*vec3(.861,1.,.853);
    float transfer=coverage*max(outside,.76*smoothstep(.18,.86,1.-dot(n,faceNormal)));
    transfer=mix(transfer,.081+.46*inward,bare);
    transfer*=1.-.36*ear;
    incident=broadReturn(incident,dome,n,faceNormal,transfer);
    if(head)incident*=1.-.047*jawShelter();
    incident+=ear*transmission(n,dot(n,L),ridge);
    // Diffuse interreflection in the concha. The external ear sees warm
    // cartilage on all sides of the canal, even under a cool grazing strip.
    float bowl=ear*(1.-ridge);
    light=mix(light,dermal.rgb,.362*bowl);
    light*=1.+ear*(vec3(.034,.037,.039)+.108*convexFold-.045*groove);
    incident+=bowl*vec3(.87,.715,.646)*(.237*ambient+.084*luminance(incident));
    float grazing=pow(1.-clamp(dot(n,V),0.,1.),3.);
    spec*=1.+ear*ridge*(.094+.298*convexFold);
    spec+=ear*convexFold*incident*vec3(.017,.014,.01);
    spec+=.071*ear*ridge*incident*grazing;
    if(head){
      // The underside of the upper lip turns away from every lamp above. What it gets comes back from the lower lip and the teeth: warm and red.
      float under=smoothstep(.15,-.65,dot(n,normalize(mat3(modelMatrix)*headBasis[1])))*smoothstep(.2,.8,masks.b);
      incident+=under*luminance(dome)*vec3(.30,.20,.17);
    }
    vec3 diffuse=light*incident*visibility;
    diffuse*=vec3(1.,1.,1.02)+layer.blood*vec3(.022,-.012,-.004);
    diffuse=mix(diffuse,vec3(luminance(diffuse)),.039*neck);
    // The fold above the globe intercepts most of the grazing light
    // before it reaches the upper surface of the lower lid.
    float shelf=clamp(rim.y,0.,1.)*smoothstep(.27,.899,rim.x);
    float tearAngle=.26+.74*abs(rim.w);
    float lashOcclusion=shelf*tearAngle;
    spec*=1.-.789*lashOcclusion;
    diffuse*=1.-.164*lashOcclusion;
    spec*=contact*sqrt(max(.001,masks.g))*(1.-.92*nostril);
    spec*=1.-.822*wing.base*(1.-smoothstep(.04,.55,restNormal.z));
    vec3 plate=normalize(pagePosition-P);
    float ice=pow(max(0.,dot(mix(n,shaped,softFold),plate)),1.59);
    diffuse+=light*page*ice*.74*visibility;
    spec+=page*lobe(micro,plate,V,65.)*.018;
    // A smooth response over exposed skin, independent of the lamp's
    // colour or intensity. Keep the narrow wet reflections at the eyes,
    // the lips, ear cartilage and at the crest of the nose.
    float cheekSpotting=grain(1197.*local);
    float dry=1.-smoothstep(.34,.816,max(masks.b,wet));
    dry*=1.-.89*max(ear,smoothstep(.48,.89,rim.x));
    float mantle=.93-.347*cheekBloom;
    vec2 highPoint=(abs(orbitOffset.xy)-vec2(6.9,23.))/vec2(15.,9.);
    float curve=exp(-.5*dot(highPoint,highPoint));
    curve*=smoothstep(6.,19.,-orbitOffset.y)*smoothstep(-.014,.009,local.z-orbit.z);
    mantle+=.417*curve*cheekBloom;
    mantle+=.528*curve*bare;
    float tight=1.-smoothstep(.08,.403,footprint);
    float oilgrain=1.+tight*(1.192*(cheekSpotting-.5)+.46*fineHeight);
    spec*=mix(1.,mantle*max(.34,oilgrain),dry);
    #ifdef SKIN_MAP
      spec*=pit*pit;
      #ifdef FLESH
        // Living skin carries a thin oily film: strongest down the middle of the forehead, on nose, cheekbones and chin, least on the
        // sides of the cheeks and the neck. Lips and the wet rims of the eyes have their own.
        if(head){
          vec3 up=(local-nose)*1000.;
          float middle=exp(-.5*up.x*up.x/650.);
          float zone=.7+.8*middle*(1.-.6*neck)+.7*curve;
          spec*=mix(1.,fleshSheen*zone*(1.-.45*neck),dry*(1.-.9*max(masks.b,ear)));
          // A lamp close to the face must not turn that film into gold leaf: bright returns are compressed, soft ones are not.
          spec/=1.+fleshCap*dry*luminance(spec);
        }else{
          // Arms and hands are drier than a face, and nearer to the table lamp.
          spec*=.55;
          spec/=1.+fleshCap*luminance(spec);
        }
      #endif
      diffuse*=mix(1.,pit,.35);
    #endif
    #if defined(FLESH) && !defined(SKIN_MAP)
      // The hands' finish (film-hand-light.mjs) has no map: drier than a face, and nearer to the table lamp.
      spec*=.55;
      spec/=1.+fleshCap*luminance(spec);
    #endif
    #ifdef FLESH
      // The film over living skin is thin, uneven and lies over blood: what it returns towards us carries the skin's own hue. Returned as white
      // it lay as a grey veil on every lit plane of a dark face, and a cool lamp left blue spots on it. A rim seen at a slant stays the lamp's colour.
      vec3 tinged=spec*dermal.rgb*vec3(1.1,1.,1.25);
      tinged*=luminance(spec)/max(.00001,luminance(tinged));
      spec=mix(spec,tinged,fleshTinge*smoothstep(.08,.4,dot(n,V))*(1.-.6*clamp(masks.b,0.,1.)));
    #endif
    // The free edge of skin reflects the environment. At the lower
    // cheek it faces the throat. Limit reflected light to the part
    // of the hemisphere not occupied by the actor's own body.
    float intoNeck=smoothstep(-.57,.18,-restNormal.y)*smoothstep(.03,.22,outside);
    spec*=1.-.502*intoNeck*(1.-smoothstep(.08,.36,abs(dot(n,V))))*(1.-ear);
    // The underside of the upper lid is shielded by the lash roots.
    // Especially at a low practical, keep the wet catchlight on the eye.
    float tarsus=upperShelf(rim);
    spec*=(1.-.982*tarsus)*(1.-.67*softFold);
    diffuse*=1.-.235*tarsus;
    // A lip shades its wet inner rim from the blue cabin window.
    float inside=clamp(-masks.a,0.,1.);
    if(head){
      spec*=1.-.971*max(smoothstep(.04,.35,inside),oralCavity());
      spec/=1.+masks.b*2.16*luminance(spec);
      // A fine broken salivary film remains on the vermilion. Less
      // light is picked up on the dry upper lip or in the oral recess.
      float lower=smoothstep(-.0014,.0057,bite.y-local.y);
      float front=smoothstep(.16,.81,dot(n,V));
      float vermilion=smoothstep(.23,.74,masks.b);
      float fresh=lipMoisture*lower*front*vermilion;
      diffuse*=1.-vec3(.043,.095,.085)*vermilion*lipMoisture;
      spec*=1.-.59*vermilion*(1.-lipMoisture);
      diffuse*=1.-.133*vermilion*(1.-lipMoisture);
      float facet=grain(local*vec3(1920.,870.,1663.));
      float grainCover=smoothstep(.697,.917,facet+1.09*fineHeight);
      spec*=1.+fresh*(-.589+2.527*grainCover);
      spec+=fresh*spec*grainCover*1.171;
      // The back of the mouth only receives a faint red return between
      // the two lips. It cannot see any of the cabin sources directly.
      // Towards the opening the inner lip is wet rose skin that still sees the light in front of the mouth; it darkens step by step.
      vec3 wetRose=vec3(.150,.040,.034)*(.30*ambient+.30*luminance(incident));
      vec3 back=mix(wetRose,vec3(.053,.0081,.0073)*(.234*ambient+.064*luminance(incident)),smoothstep(.55,1.,inside));
      diffuse=mix(diffuse,back,smoothstep(.31,.856,inside));
    }
    float fringe=1.-smoothstep(.0,.56,clamp(dot(n,V),0.,1.));
    vec3 fuzz=fringe*incident*.007*fibre;
    float backlight=1.-smoothstep(.038,.551,nostril);
    vec3 radiance=diffuse+(spec+fuzz*masks.g)*backlight*(1.-smoothstep(.42,.82,inside));
    // The vermilion receives only the diffuse light admitted by the
    // moving contact. Scale the red return by that local energy so even a
    // uniform field cannot shine through a closed mouth.
    if(head){
      float margin=1.-smoothstep(.23,.48,inside);
      margin*=smoothstep(.06,.59,masks.b)*(1.-smoothstep(.004,.011,abs(local.y-bite.y)));
      float shadow=1.-smoothstep(.11,.64,masks.g);
      vec3 returnLight=min(.72*diffuse,ground*vec3(.16,.109,.076)*ambient);
      radiance=mix(radiance,.88*radiance+.38*returnLight,margin*shadow);
    }
    #ifdef FLESH
      // Cool light on brown or rosy skin leaves red and blue without green: a violet bruise. Skin under a cool lamp reads grey-brown,
      // so the blue that stands above the green is mostly taken back where red is the strongest. A teal or blue rim keeps its colour.
      // "Above the green" is measured by the person's own skin: a tenth more blue against green than it has at rest is the bound.
      float violet=max(0.,radiance.b-min(1.,1.1*dermal.b/dermal.g)*radiance.g)*smoothstep(1.1,1.5,radiance.r/max(.0001,radiance.g));
      radiance+=violet*vec3(-.08,.1,-.8)*(1.-.6*clamp(masks.b,0.,1.));
      // Hands lie nearest to the warm table lamp: they keep a little more of it than the face.
      radiance=mix(radiance,head?restrained(radiance,fleshLimit,.4):restrained(radiance,1.04*fleshLimit,.5),1.-.75*max(clamp(masks.b,0.,1.),inside));
    #endif
    // After the two rules for skin: the wet pink rims of the lids are mucosa and keep their own hue.
    lidEdge(radiance,n,V,incident,ground,spec,dome);
    gl_FragColor=vec4(clamp(vestibule(wing,radiance),vec3(.0001),vec3(2.)),reflectionMask);
  }
  #endif`;

// How strongly Epic's scanned pore relief tilts the surface: 1 is as scanned, each person's own strength is in the map's json. `&relief=2` in the address tries another strength.
function reliefStrength(own=1){
  const asked=Number(new URLSearchParams(globalThis.location?.search??'').get('relief')??NaN);
  return Number.isFinite(asked)&&asked>0?asked:own;
}

// How skin with a round 4 map takes light (see throughSkin and skinDiffuse in film-crew-light.mjs): how far red, green and blue wrap
// round a shadow's edge, how much of each travels deep, how much of the pores' relief the diffuse light sees.
// round, how strong the oily film is, and how much of the drawn neck creases stays.
// `&flesh=.25,.18,.15,.42,.25,.17,.6,1.8,.5,5` in the address tries other numbers.
function flesh([ownSheen,ownCap,ownLimit=1.1,ownTinge=.7]=[1.8,5.]){
  const asked=(new URLSearchParams(globalThis.location?.search??'').get('flesh')??'').split(',').map(Number);
  const [r,g,b,deepR,deepG,deepB,detail,sheen=ownSheen,creases=.5,cap=ownCap]=asked.length>6?asked:[.25,.18,.15,.42,.25,.17,.6];
  return {fleshSigma:{value:new T.Vector3(r,g,b)},fleshBroad:{value:new T.Vector3(deepR,deepG,deepB)},fleshLimit:{value:Number(new URLSearchParams(globalThis.location?.search??'').get('limit')??ownLimit)},fleshTinge:{value:Number(new URLSearchParams(globalThis.location?.search??'').get('tinge')??ownTinge)},fleshDetail:{value:detail},fleshSheen:{value:sheen},fleshNeck:{value:creases},fleshCap:{value:cap}};
}

// Without a skin map the body keeps one even tone: a single texel that says "factor 1".
function evenTone(){
  const map=new T.DataTexture(new Uint8Array([128,128,128,255]),1,1);
  map.needsUpdate=true;
  return map;
}

const eye=ocularMaterial(lighting,sources,sourceCount);

const teeth=oralMaterial(lighting,sources,sourceCount);

// Iris, iris radius and corneal curvature.
// Both lengths are in millimetres. Each radius comes from the two
// horizontal iris spans in the corresponding front portrait.
const tone={
  sophia: {iris:0x2e211b,irisRadius:5.386,curvature:16.02,moisture:.924,earShade:.876,bloom:.925,pad:.818},
  mara:   {iris:0x402b17,irisRadius:5.792,curvature:15.67,moisture:.31,earShade:.621,bloom:.169,pad:.474},
  captain:{iris:0x37231b,irisRadius:5.727,curvature:15.64,moisture:.158,earShade:.497,bloom:.044,pad:.238},
  malik:  {iris:0x372619,irisRadius:5.888,curvature:15.9,moisture:.107,earShade:.327,bloom:.075,pad:.186}
};

// A head with both moving skin maps and a dedicated lip map would bind
// 17 textures in the combined face and body material. The body is always
// on the second UV tile. Let it use its own program and share the live
// uniforms for lamps, shadows and the moving collar.
export function bodySkin(base){
  if(!base.defines.OWN_RIG||!base.defines.LIP_FILM)return base;
  base.defines.FACE_ONLY=1;
  const body=new T.ShaderMaterial({vertexShader,fragmentShader:skin,uniforms:base.uniforms});
  Object.assign(body.defaultAttributeValues,base.defaultAttributeValues);
  body.onBeforeRender=base.onBeforeRender;
  for(const name of ['FLESH','SKIN_MAP','SKIN_RELIEF','LID_CONTACT']){
    if(base.defines[name])body.defines[name]=base.defines[name];
  }
  return body;
}

export function complexion(key,meta,rest,texture,turn,light,skinMap=null,{gear=true,soot=1}={}){
  const {iris,irisRadius,curvature}=tone[key];
  if(!(irisRadius>0&&curvature>0))throw new Error('Invalid cornea for '+key);
  const colour=new T.Color(iris);
  const directors=crewLights(light);
  const shadow=castShadows(light,meta,directors);
  function make(fragmentShader,fields={}){
    const uniforms={...directors.uniforms,reflectionMask:{value:1}};
    for(const [k,v] of Object.entries({...shadow.fields,...fields}))uniforms[k]={value:v};
    const finish=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader});
    // Only a signed HDR intermediate explicitly requesting the mask gets
    // a negative value. Ordinary cameras and transparent canvases keep 1.
    finish.onBeforeRender=renderer=>{
      const traced=renderer.getRenderTarget()?.texture.userData.traceReflections;
      uniforms.reflectionMask.value=traced?-1:1;
    };
    if(fields.eyeFrame)prepareCornea(finish,light.cabinMap,key);
    finish.defaultAttributeValues.pinna=[0];
    finish.defaultAttributeValues.cartilage=[0,0];
    finish.defaultAttributeValues.lidRegion=[-1,0,0,0];
    finish.defaultAttributeValues.chart=[0,0,0,0];
    for(const name of ['turning','reverse','complexionBase','bindNormal','skinSpan','albedoStops'])finish.defaultAttributeValues[name]=[0,0,0];
    return finish;
  }
  const folds=foldControls(key),tissue=tissueFields(key);
  const throat=neckControls(key,meta);
  const seal=tearContact(meta,rest);
  const base=make(skin,{...seal.fields,headBasis:new T.Matrix3(),...folds.fields,...throat.fields,...tissue,dermal:dermalSample(key),skinWindow:grainWindow(key),...calibration(key),...pigmentProfile(key),...captureFields(meta.samples),
    pigment:texture,second:turn,intrinsicStrength:Number(key==='sophia'&&!skinMap),piercing:Number(key==='mara'),
    ...(skinMap?{skinColour:skinMap.colour,skinFine:skinMap.fine,skinMicro:skinMap.micro}:{}),
    ...(skinMap?.soot?{skinSoot:skinMap.soot,sootAmount:soot}:{}),
    ...(skinMap?.relief?{skinPores:skinMap.relief}:{}),...(skinMap?.lines?{skinLines:skinMap.lines}:{}),reliefTilt:reliefStrength(skinMap?.tilt),
    bodyTone:skinMap?.body??evenTone(),
    // Read by film-hand-light.mjs: the scanned lines of hands and forearms, and how deep this person's are.
    ...(skinMap?.hands?{handScan:skinMap.hands,scanDepth:{sophia:.75,mara:1.3,malik:1.8,captain:2.1}[key]}:{}),
    // Hands, arms and torso have the face's own tone.
    bodyColour:skinMap?.tone?new T.Vector3(...skinMap.tone):new T.Vector3().copy(dermalSample(key)),
    // With the clean map every mouth has blood and a soft wet sheen as painted; the old table left three of the four dry.
    lipMoisture:skinMap?Math.max(tone[key].moisture,.6):tone[key].moisture,earShade:tone[key].earShade,
    cheekBloom:tone[key].bloom,cheekPad:tone[key].pad,
    studioHair:Number(key==='malik'),lidClosure:0,
    orbit:new T.Vector3(...meta.eyes[1]),jaw:new T.Vector3().fromArray(rest,16958*3),
    ala:new T.Vector3().fromArray(rest,11424*3).sub(new T.Vector3().fromArray(rest,17088*3)).multiplyScalar(1000),
    nose:new T.Vector3().fromArray(rest,17088*3),bite:new T.Vector3().fromArray(rest,2883*3)});
  base.defines.LID_CONTACT=1;
  if(skinMap)base.defines.SKIN_MAP=1;
  // Fixed dark shapes under the lids and round the nose wings, drawn for the projected paintings; `&drawn=1` shows them.
  if(!skinMap||new URLSearchParams(globalThis.location?.search??'').get('drawn')==='1')base.defines.DRAWN_SHADE=1;
  if(skinMap?.soot&&soot>0)base.defines.SKIN_SOOT=1;
  if(skinMap?.relief)base.defines.SKIN_RELIEF=1;
  if(skinMap?.relief&&skinMap.lines)base.defines.SKIN_LINES=1;
  if(skinMap?.flesh){
    base.defines.FLESH=1;
    Object.assign(base.uniforms,flesh(skinMap.sheen));
  }
  // The three layers of living skin (crew/skin-layers.mjs) need the finished map and the lamps' shadow maps.
  const laid=skinMap?.flesh&&light.renderer&&skinMap.layers?skinLight(light.renderer,base.uniforms,
    {size:light.master||pictureWidth(light.renderer)>2100?2048:1024,pores:skinMap.relief,tilt:reliefStrength(skinMap.tilt)}):null;
  if(laid){
    base.defines.LAYERED=1;
    Object.assign(base.uniforms,{skinLit:{value:laid.texture},reliefVariance:{value:skinMap.variance??.0042}});
    if(skinMap.surface){base.defines.SKIN_SURFACE=1;base.uniforms.skinSurface={value:skinMap.surface};}
    if(skinMap.pores){base.defines.SKIN_TILE=1;base.uniforms.skinTile={value:skinMap.pores};}
    if(skinMap.detail&&skinMap.relief&&skinMap.pores&&skinMap.surface&&skinMap.vermilion){
      base.defines.SKIN_DETAIL=1;
      base.uniforms.skinDetailAtlas={value:skinMap.detail};
    }
  }
  if(light.master)base.defines.DERMAL_SURFACE=1;
  Object.assign(base.uniforms,contactUniforms(key));
  // The two ends of the posed lip loop continue the seven interior pairs.
  const loop=meta.rings[2];
  const aperture=lipOpening(meta.aperture,skinMap?.vermilion?[loop[0],loop[loop.length>>1]]:[]);
  const enamel=make(teeth,{bite:new T.Vector3().fromArray(rest,2883*3),...aperture.fields});
  enamel.defines.DENTAL=1;
  // One measurement of the posed lip gap drives both the light on the
  // teeth and the contact shadow on the skin that closes over them.
  if(laid&&skinMap.vermilion){
    base.defines.LIP_FILM=1;
    base.uniforms.lipActivity={value:0};
    enamel.defines.LIP_FILM=1;
    enamel.uniforms.lipActivity=base.uniforms.lipActivity;
    base.uniforms.lipColour={value:skinMap.vermilion};
    for(const name of ['mouthOrigin','upperRim','lowerRim','mouthEnds','mouthBanks'])base.uniforms[name]=enamel.uniforms[name];
  }
  const margins=meta.eyes.map((p,i)=>lidProfile(meta.rings[i],p));
  const eyes=meta.eyes.map((p,i)=>make(eye,{
    curvature,
    center:new T.Vector3(...p),colour,irisRadius,eyeFrame:new T.Matrix3(),...margins[i].fields
  }));
  const corners=key==='sophia'?fitCanthi(base,eyes,margins,meta.eyes,light.master):null;
  return {0:base,1:enamel,3:eyes[1],4:eyes[0],chart:skinMap?.chart,
    express(pose,action){
      folds.express(pose);
      if(base.uniforms.lipActivity)base.uniforms.lipActivity.value=action?.activity??0;
      base.uniforms.lidClosure.value=T.MathUtils.clamp(pose.blink??0,0,1);
    },
    shade(root){shadow.shade(root);laid?.draw(root);},dispose(){laid?.dispose();seal.dispose();tissue.pores.dispose();shadow.dispose?.();skinMap?.dispose();},
    contact(position,action){
      base.uniforms.chinTip.value.fromBufferAttribute(position,16958);
      aperture.follow(position,action?.corners);
    },
    lids(position,frames,action){
      seal.pose(frames);
      aperture.fields.headBasis.setFromMatrix4(frames[3]);
      shadow.pose?.(frames[3]);
      throat.pose(frames);
      base.uniforms.headBasis.value.setFromMatrix4(frames[3]);
      base.uniforms.neckPivot.value.fromArray(meta.joints[1]).applyMatrix4(frames[1]);
      eyes.forEach(({uniforms},i)=>{
        uniforms.eyeFrame.value.setFromMatrix4(frames[4+i]);
        margins[i].follow(position,frames[4+i],frames[3]);
      });
      corners?.(frames[3],action);
    },
    dim:directors.dim
  };
}
