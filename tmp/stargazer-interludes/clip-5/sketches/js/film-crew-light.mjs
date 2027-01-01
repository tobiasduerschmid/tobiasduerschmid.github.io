// Scene lights shared by the face, eye and mouth shaders. Emitters are in
// world metres. The portrait bench uses the same rig with different lights.
import * as T from '/three/three.module.js';
import { lampOcclusion,sourceCount } from './film-crew-shadow.mjs';
import { exposures } from './film-crew-calibration.mjs';

export {sourceCount};
const bench=[
  {at:[.51,1.89,.785], tint:0xfff0dc, power:.88, radius:.58},
  {at:[-.64,1.57,.334],tint:0xdeeaff,power:.235,radius:.55},
  {at:[-.46,1.58,-.42],tint:0x60d8ff,power:.835,radius:.29},
  {at:[.68,1.74,-.31], tint:0xffb05a,power:.846,radius:.31}
];

// Uniform arrays have one identity per physical lighting rig. A moving
// fixture therefore reaches the hair and costume in the same frame as the
// face and its light-space camera. No allocations are needed during a turn.
const banks=new WeakMap();
const sourcePoint=new T.Vector3(),direction=new T.Vector3(),colour=new T.Color();
function vector(target,p){
  return p.isVector3?target.copy(p):target.fromArray(p);
}
function fixtureArray(){
  return Array.from({length:sourceCount+1},()=>new T.Vector4(0,0,0,0));
}

function refreshFixtures({fixture,flux,cone,filament,reachSq},sources){
  let i=0;
  for(const source of sources){
    if(source.name==='Lamplight')continue;
    if(i===sourceCount)break;
    const {at,radius=.12,power,tint,name}=source;
    // Only emitters with visible lamps inside the diffuser return small,
    // separate highlights on the cornea. The fill remains a broad disk.
    filament[i]=source.filament??0;
    reachSq[i]=(source.reach??0)**2;
    vector(sourcePoint,at);
    const beam=cone[i].set(0,0,0,0);
    if(source.focus){
      vector(direction,source.focus).sub(sourcePoint).normalize();
      beam.set(direction.x,direction.y,direction.z,Math.cos(T.MathUtils.degToRad(source.angle??12)));
    }
    colour.set(tint).multiplyScalar(power);
    fixture[i].set(sourcePoint.x,sourcePoint.y,sourcePoint.z,radius);
    flux[i].set(colour.r,colour.g,colour.b,Number(name==='Blue window return'));
    i++;
  }
  for(;i<=sourceCount;i++){
    filament[i]=0;
    reachSq[i]=0;
    fixture[i].set(0,0,0,0);
    flux[i].set(0,0,0,0);
    cone[i].set(0,0,0,0);
  }
}

// The fixture arrays and scalar uniforms all have the lifetime of one rig.
// Reading the scene again at shade time handles a whole replacement lamp,
// a moved lamp and light changes after the last pose update identically.
function lightBank(light){
  const arrays={fixture:fixtureArray(),flux:fixtureArray(),cone:fixtureArray(),
    reachSq:new Float32Array(sourceCount+1),filament:new Float32Array(sourceCount+1)};
  const dark=new T.Color(0),pageOrigin=new T.Vector3(0,1,0);
  const uniforms=Object.fromEntries(Object.entries(arrays).map(([name,value])=>[name,{value}]));
  for(const name of ['lamp','warmth','bulbGain','star','ambient','practical','page','pagePosition']){
    uniforms[name]={value:null};
  }
  function dim(amount=light.power){
    uniforms.lamp.value=light.lamp;
    uniforms.warmth.value=amount;
    uniforms.bulbGain.value=light.directors?1:.11;
    uniforms.star.value=light.star??1;
    uniforms.ambient.value=light.ambient??1;
    uniforms.practical.value=light.practical??1;
    uniforms.page.value=light.page??dark;
    uniforms.pagePosition.value=light.pagePosition??pageOrigin;
  }
  function refresh(){
    dim();
    refreshFixtures(arrays,light.directors??bench);
    // The portable lamp has no entry of its own in the list: its place holds how softly its light falls off close by. On the
    // table .13 (nearly even over a person); `light.lampFloor` near 0 is the true inverse square of a lamp held in the hand.
    arrays.fixture[sourceCount].w=light.lampFloor??.13;
  }
  return {fixture:arrays.fixture,flux:arrays.flux,uniforms,dim,refresh};
}

export function crewLights(light){
  if(!banks.has(light))banks.set(light,lightBank(light));
  const bank=banks.get(light);
  bank.refresh();
  return bank;
}

// White point after accounting for the original key light. These gains were
// measured on broad cheek patches in both camera alignments, in linear RGB.
const whitePoint={
  sophia:[.987,1.15,1.093],mara:[.868,1.019,1.035],
  malik:[1.104,1.149,1.113],captain:[.979,1.,1.]
};

// Ear midpoint and measured lower hair root envelope in mm, at 12° steps.
const border={
  sophia:[[0,1557,-9],[70,64,56,42,30,21,13]],
  mara:[[0,1612,-4],[66,62,54,46,35,28,26]],
  malik:[[0,1760,-8],[66,62,57,51,41,33,27]],
  captain:[[0,1673,1],[75,72,58,43,29,18,8]]
};

// Soft optical exclusions in the angled portrait's native UV coordinates.
// The two cool hair rims are under the actual strands. Keep Mara's soot
// between the curls, reducing the extra density of the angled exposure.
const cheek={
  sophia:[.411,.517,.037,.081,.89],
  mara:[.449,.564,.059,.069,.145],
  malik:[.393,.571,.044,.091,.42],
  captain:[.352,.488,.041,.101,.73]
};

export function pigmentProfile(key){
  const [origin,roots]=border[key];
  return {skinBalance:new T.Vector3(...whitePoint[key]),
    cheekSpot:new T.Vector4().fromArray(cheek[key]),cheekGain:cheek[key][4],
    neckReturn:({sophia:.263,mara:.136,malik:.162,captain:.215})[key],
    templeDetail:({sophia:.36,mara:.31,malik:.96,captain:1})[key],
    hairPivot:new T.Vector3(...origin).multiplyScalar(.001),
    rootHeights:new Float32Array(roots)};
}

export function calibration(key){
  const {mid,front,turn}=exposures[key];
  const readings=series=>series.map(x=>new T.Vector3(...x));
  return {midTone:new T.Vector3(...mid),faceField:readings(front),sideField:readings(turn)};
}

// Consumers provide the portable lamp uniforms and the calibrated warm colour.
export const emitters=`
  uniform vec4 fixture[${sourceCount+1}],flux[${sourceCount+1}],cone[${sourceCount+1}];
  uniform float reachSq[${sourceCount+1}];
  uniform vec3 page,pagePosition;
  uniform float star,bulbGain,ambient,practical;
  struct Ray {
    vec3 direction;
    vec3 energy;
    float span;
  };
  // Inverse-square falloff with the luminous disk's radius as a soft floor.
  Ray illuminate(int i,vec3 point){
    bool portable=i==${sourceCount};
    vec3 delta=portable?lamp-point:fixture[i].xyz-point;
    float radius=portable?.12:fixture[i].w;
    float distance2=max(.00001,dot(delta,delta));
    vec3 watts=portable?warm*warmth*practical*bulbGain*.249:flux[i].rgb*mix(1.,star,flux[i].a);
    // Half angle of a snoot measured at the practical. Feather the outer
    // half of the cone. Every material sees the same falloff in world space.
    if(cone[i].w>0.){
      float alignment=dot(cone[i].xyz,-delta)*inversesqrt(distance2);
      watts*=smoothstep(cone[i].w,mix(cone[i].w,1.,.806),alignment);
    }
    // Short baffles behind the nearby seats intercept the blue spots
    // before their cones can illuminate the opposite side of the table.
    if(reachSq[i]>0.)watts*=1.-smoothstep(.417*reachSq[i],reachSq[i],distance2);
    float softening=portable?fixture[i].w:.055;
    float divisor=distance2+radius*radius+softening;
    return Ray(delta*inversesqrt(distance2),watts/divisor,radius*inversesqrt(divisor));
  }
`;

export const sources=emitters+lampOcclusion+`
  // A broad diffuse term transports a little red farther past the light's
  // terminator. Integrate the apparent size of each fixture in the same pass.
  #ifdef FLESH
    uniform vec3 fleshSigma,fleshBroad;
  #endif
  vec3 throughSkin(float incidence,float spread){
    #ifdef FLESH
      // Close to measured skin: red travels millimetres past the shadow edge, green and blue hardly at all. Together with a
      // finished skin map (round 4) this gives cheekbones, nose and jaw their edges back.
      vec3 sigma=fleshSigma+spread*.3;
    #else
      vec3 sigma=vec3(.358,.312,.293)+spread*.38;
    #endif
    vec3 width=sigma*sigma;
    return smoothstep(-.62,-.03,incidence)*(incidence+sqrt(incidence*incidence+width))/(1.+sqrt(1.+width));
  }
  // Dual-scale oil film. The broad lobe describes the stratum corneum while
  // the smaller, wetter lobe follows pores, the lip margin and the nose.
  float surfaceLobe(vec3 micro,vec3 v,Ray ray,float wet){
    vec3 sum=ray.direction+v;
    vec3 halfway=sum*inversesqrt(max(1.e-9,dot(sum,sum)));
    float nv=clamp(dot(micro,v),.01,1.);
    float nl=clamp(dot(micro,ray.direction),.0,1.);
    float nh=clamp(dot(micro,halfway),.0,1.);
    float hv=clamp(dot(v,halfway),.0,1.);
    float alpha=mix(.213,.106,wet)+.132*ray.span;
    float rough2=alpha*alpha;
    float fall=1.+(rough2-1.)*nh*nh;
    float distribution=rough2/(fall*fall);
    float mask=nv*sqrt(rough2+(1.-rough2)*nl*nl)+nl*sqrt(rough2+(1.-rough2)*nv*nv);
    float fresnel=.027+.973*pow(1.-hv,5.);
    float film=.5*distribution*fresnel*nl/max(.028,mask);
    // A broad fixture behind the head should roll gently around the
    // temples. A hard specular cap makes a solid band on the skin.
    float back=smoothstep(.27,.68,-dot(ray.direction,v));
    float shoulder=mix(1.29,4.72,back)*(1.-.65*wet);
    // The narrower return comes from isolated oil on the ridges of
    // the skin, and spreads with the angular extent of the soft box.
    float coat=max(.00265,.106*rough2);
    float axis=1.+(coat-1.)*nh*nh;
    float ridge=.5*coat*fresnel*nl/max(.00000008,axis*axis*mask);
    float gloss=.781*film+.219*ridge;
    return gloss/(1.+shoulder*gloss)*(.354+.29*wet);
  }
  // The short hairs on a cheek catch an approaching light at grazing angles.
  // Only the back-lit edge receives this forward-scattered component.
  float peachFuzz(vec3 n,vec3 v,Ray ray,float facing){
    float grazing=1.-clamp(dot(n,v),.0,1.);
    float back=smoothstep(.04,.71,-dot(v,ray.direction));
    return .52*grazing*grazing*grazing*grazing*back*smoothstep(-.19,.61,facing);
  }
  vec3 skinDiffuse(float cosine,vec3 mean,vec3 direction,float span){
    // First moment of the local normal distribution. The spread carries a
    // little light around a curved terminator, farthest in the red band.
    float turn=sqrt(max(.0,1.-dot(mean,mean)));
    vec3 shallow=throughSkin(cosine,span);
    vec3 broad=throughSkin(dot(mean,direction),span+1.23*turn);
    #ifdef FLESH
      return mix(shallow,broad,fleshBroad);
    #else
      return mix(shallow,broad,vec3(.687,.399,.286));
    #endif
  }
  vec3 cabinIrradiance(vec3 n,vec3 micro,vec3 v,float wet,float fibre,vec3 mean,vec3 throughEar,float padArea,vec3 padDirection,
      vec3 forward,out vec3 dome,out vec3 spec){
    // The depth atlas filters small shadows at the hairline. Restrict its
    // estimate with the thickness of the head, so that a wide filter
    // cannot carry the rim light through the temple or the back of the jaw.
    vec3 offset=P-shadowFocus;
    float extent=length(offset);
    vec3 radial=offset/max(.0001,extent);
    float core=1.-smoothstep(.082,.135,extent);
    vec3 incident=ambient*mix(vec3(.346,.319,.296),vec3(.487,.541,.616),n.y*.5+.5);
    dome=ambient*vec3(.416,.436,.473);
    spec=vec3(0.);
    for(int i=0;i<=${sourceCount};i++){
      if(i!=${sourceCount}&&flux[i].x+flux[i].y+flux[i].z==0.)continue;
      Ray ray=illuminate(i,P);
      if(dot(ray.energy,ray.energy)<1.e-10)continue;
      vec2 path=emitterPath(i,P,n,ray.direction,ray.span,false);
      float rear=1.-smoothstep(-.317,.065,dot(ray.direction,radial));
      float wrap=1.-.98*core*rear;
      // A bent crease can point back towards a strip light which the
      // surrounding cheek still hides. Integrate the visible part of
      // that source over the head's broad horizon before evaluating
      // pore highlights. Leave the cartilage and the neck unoccluded.
      float entry=dot(radial,ray.direction);
      float contour=smoothstep(.021-.21*ray.span,.197+.68*ray.span,entry);
      float inward=1.-smoothstep(-.69,-.23,dot(forward,ray.direction));
      float shade=inward*core*(1.-smoothstep(.009,.075,throughEar.x));
      wrap*=mix(1.,.023+.977*contour,shade);
      float light=path.x*wrap;
      float facing=dot(n,ray.direction);
      vec3 transmission=skinDiffuse(facing,mean,ray.direction,ray.span);
      vec3 returnLight=mix(vec3(.211,.176,.151),vec3(.026,.016,.014),path.y);
      vec3 body=mix(returnLight*wrap,vec3(1.),light);
      // The hull's narrow blue fixtures are visible at grazing incidence.
      // A limit on deep tissue backscatter suppresses the second, diffuse
      // wrap of that saturated light without neutralising the clear coat.
      float cyan=smoothstep(.23,.77,(max(ray.energy.g,ray.energy.b)-ray.energy.r)/
        max(.001,max(ray.energy.g,ray.energy.b)));
      float shallow=smoothstep(-.12,.41,facing);
      transmission*=mix(1.,.16+.78*shallow,cyan);
      if(i==${sourceCount}){
        // Equalize the warm practical against the calibrated studio pigment.
        body*=vec3(.941,1.374,1.563);
        transmission+=.112*fibre*throughSkin(facing+.22,.94);
      }
      // A grazing key spans both sides of the cheek. Estimate the
      // diffuse return from the neighbours on the lit side of the
      // terminator. Long paths through the head remain extinguished.
      float passage=smoothstep(-.57,.02,dot(padDirection,ray.direction));
      float rr=1.-.83*cyan;
      // Share only a fraction of the incident field. A narrow grazing
      // ramp can brighten the face again as its normal turns away.
      float spread=.228+.39*(1.-smoothstep(-.4,.64,facing));
      float openness=smoothstep(.031,.53,dot(n,forward));
      float spill=padArea*passage*rr*spread*mix(.26,1.,openness);
      float lateral=.19+.81*smoothstep(-.72,.063,dot(radial,ray.direction));
      vec3 bounce=throughSkin(dot(padDirection,ray.direction),ray.span+.67);
      vec3 inflow=vec3(1.127,1.352,1.478)*bounce*lateral;
      vec3 recovered=max(inflow-body*transmission,vec3(0.));
      incident+=.548*ray.energy*(body*transmission+spill*recovered);
      // Reference irradiance over the broad front of the moving head.
      // A heavily occluded source contributes only its reflected return.
      float front=dot(forward,ray.direction);
      vec3 broad=throughSkin(front,.57+ray.span);
      vec3 fixtureTint=i==${sourceCount}?vec3(.941,1.374,1.563):vec3(1.);
      dome+=.548*ray.energy*fixtureTint*broad*mix(.115,1.,light);
      // Thin skin filters the light through the opposite wall. Model the
      // path from each real source. The skull still shields the medial root.
      float fromBehind=max(0.,-facing);
      float access=mix(.13,.91,wrap)*mix(.72,1.,path.x);
      incident+=throughEar*ray.energy*access*fromBehind;
      float gloss=surfaceLobe(micro,v,ray,wet);
      float scatter=fibre*peachFuzz(n,v,ray,facing)*(1.-.84*wet);
      // A thin vellus coat returns the hue of the rim. The portable
      // lamp also sees red transmission from beneath the clear fibres.
      vec3 bloom=(i==${sourceCount}?vec3(1.82,.58,.177):vec3(.47,.457,.422))*scatter;
      float skinOil=i==${sourceCount}?.012:.005;
      float oil=skinOil*fibre*throughSkin(facing+.114,.76).g;
      float sheen=mix(1.,.39+.71*shallow,cyan);
      // Keep a backlight reflected in a pore from reaching skin on
      // the shadowed side of the local tangent plane.
      float horizon=smoothstep(-.116,.154,facing);
      spec+=ray.energy*((gloss*horizon+oil)*sheen+bloom)*light;
    }
    return incident;
  }
  vec3 cabinIrradiance(vec3 n,vec3 micro,vec3 v,float wet,out vec3 spec){
    vec3 dome;
    return cabinIrradiance(n,micro,v,wet,0.,n,vec3(0.),0.,n,n,dome,spec);
  }
`;

// Convert measured pigment back to surface reflectance. Only the bind normal
// enters this part of the calculation. A smile or head turn must not change it.
export const reflectance=`
  uniform vec3 faceField[9],sideField[9],midTone;
  varying vec3 restNormal,opposite,undercoat;
  uniform vec3 skinBalance,hairPivot;
  uniform vec4 cheekSpot;
  uniform float cheekGain,templeDetail,neckReturn;
  uniform float rootHeights[7];
  float hairShade(){
    vec3 d=(local-hairPivot)*1000.;
    float arc=atan(abs(d.x)+.0001,d.z)/.20943951;
    int sector=min(5,int(arc));
    float height=mix(rootHeights[sector],rootHeights[sector+1],min(1.,arc-float(sector)));
    float shadow=smoothstep(height-18.,height+2.,d.y);
    return 1.-.48*shadow*(1.-smoothstep(5.2,7.12,arc));
  }
  vec3 studioStops(vec3 n,vec3 field[9]){
    return field[0]+field[1]*n.x+field[2]*n.y+field[3]*n.z+
      field[4]*n.x*n.y+field[5]*n.y*n.z+field[6]*n.x*n.z+
      field[7]*(n.x*n.x-n.y*n.y)+field[8]*(3.*n.z*n.z-1.);
  }
  vec3 pigmentAt(vec3 paint,vec3 broad,vec3 stops,vec3 ground,float side){
    vec3 residual=paint-broad;
    vec3 detail=clamp(.239*residual,vec3(-.038),vec3(.045));
    detail*=1.-.71*smoothstep(.033,.152,abs(luminance(residual)));
    vec3 color=paint+detail*(1.-.54*max(0.,masks.a)-.22*masks.b);
    vec3 measured=undeveloped(clamp(color,vec3(.004),vec3(.902)));
    // Reduce the low-frequency source key, retaining contact in deep folds.
    vec3 intrinsic=measured*exp2(-.78*clamp(stops,vec3(-.97),vec3(.84)));
    // Exclude the camera's blue and gold rims from the inferred pigment.
    // Their fine detail remains attached to the skin. Relight in world space.
    float blueLeak=smoothstep(.012,.067,min(paint.g,paint.b)-paint.r*.62);
    vec3 ratio=intrinsic/max(vec3(.018),ground);
    float goldLeak=smoothstep(.44,1.06,ratio.r-ratio.b);
    float energy=max(luminance(intrinsic)/luminance(midTone),intrinsic.r/midTone.r);
    float rimCast=side*max(max(goldLeak,blueLeak),smoothstep(1.07,1.74,energy));
    float residue=rimCast*(1.-max(masks.a,masks.b));
    float textureRatio=clamp((.024+luminance(paint))/(.024+luminance(broad)),.80,1.178);
    float clipped=smoothstep(1.85,2.65,energy);
    vec3 smoothGround=ground*mix(textureRatio,1.,.51*clipped);
    vec3 neutral=mix(intrinsic,smoothGround,max(residue,clipped*side));
    return min(neutral,midTone*2.4+vec3(.08));
  }
  // The side camera resolves pores farther around the head than it can
  // establish a diffuse colour. Recover only their luminance contrast on
  // the blind strip between the malar plane, ear and first hair roots.
  vec3 templePigment(vec3 ground,float coverage,vec3 farPaint,vec3 farBlur){
    vec3 d=1000.*(local-orbit);
    float span=abs(local.x-jaw.x)/max(.018,abs(orbit.x-jaw.x));
    float band=smoothstep(1.73,2.20,span)*(1.-smoothstep(-26.,-4.,d.z));
    band*=smoothstep(-94.,-66.,d.z)*smoothstep(-94.,-61.,d.y)*(1.-smoothstep(24.,51.,d.y));
    band*=templeDetail*(1.-smoothstep(.12,.83,coverage));
    // Band-limit the recovered grain as the lens backs away.
    float pixel=max(length(dFdx(d)),length(dFdy(d)));
    float fine=1.-smoothstep(.57,1.91,pixel);
    if(band<=.001)return ground;
    vec3 paint=farPaint,blur=farBlur;
    if(local.x<jaw.x){
      paint=textureLod(second,quarter.xy,1.15).rgb;
      blur=textureLod(second,quarter.xy,3.53).rgb;
    }
    float skin=luminance(paint);
    float detail=(skin-luminance(blur))/(.022+luminance(blur));
    float interior=smoothstep(.017,.045,skin)*(1.-smoothstep(.23,.52,abs(detail)));
    float pin=grain(d*vec3(.56,.57,.44))-.5;
    float stipple=smoothstep(.675,.857,pin+.5);
    float speckle=grain(d*vec3(.137,.24,.18))-.5;
    float amount=1.+band*(fine*(.84*detail*interior-.18*stipple)+.17*speckle-.054);
    vec3 flesh=midTone*(luminance(ground)/max(.004,luminance(midTone)));
    return amount*mix(ground,flesh,.42*band);
  }
  // Mirror only small-scale, achromatic relief where neither camera saw skin.
  // This leaves a stud or a soot mark on its actual side of the face.
  vec3 oppositeGrain(vec3 ground,float visible){
    vec3 raw=texture2D(second,opposite.xy).rgb;
    vec3 broad=textureLod(second,opposite.xy,3.3).rgb;
    float detail=(.022+luminance(raw))/(.022+luminance(broad))-1.;
    float trust=opposite.z*(1.-visible)*(1.-smoothstep(.12,.34,abs(detail)));
    vec3 grainBase=ground*(1.+trust*clamp(detail,-.13,.16));
    return templePigment(grainBase,visible,raw,broad);
  }
`;
