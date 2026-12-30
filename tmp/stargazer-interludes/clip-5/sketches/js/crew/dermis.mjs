// A cheek sample is taken after neutralising both portrait illuminants.
// Linear RGB refers to an open patch beside the nose, clear of beard and
// make-up. All exposed skin, including the body, uses the same reference.
import * as T from '/three/three.module.js';

const samples={
  sophia: [.541,.254,.183,.139],
  mara:   [.459,.155,.074,.126],
  malik:  [.163,.074,.041,.149],
  captain:[.298,.119,.062,.131]
};

export function dermalSample(actor){
  return new T.Vector4(...samples[actor]);
}

export const dermis=`
  uniform vec4 dermal;
  uniform float intrinsicStrength;
  // Confidence falls as the surface rolls out of the two calibrated
  // portraits. It is fixed in tissue space through motion and relighting.
  float peripheralSkin(vec3 point){
    vec3 q=(point-jaw)*1000.;
    float lateral=smoothstep(39.,64.,abs(q.x));
    float outside=smoothstep(20.,65.,-q.z);
    float below=1.-smoothstep(7.,48.,q.y);
    float side=1.-(1.-lateral)*(1.-outside);
    float low=1.-smoothstep(-9.,20.,q.z);
    float roll=1.-(1.-below*low)*(1.-side);
    return roll*(1.-smoothstep(75.,104.,q.y));
  }
  // Use one intrinsic reflectance across bare skin. The portraits
  // document fine markings, but do not determine a second illuminant on
  // one side of the jaw. Protect the lip seal, orbital rim and nostrils.
  float clearSkin(vec3 point,vec3 pupil,float tissue){
    vec3 p=(point-jaw)*1000.;
    float x=abs(p.x);
    float orbitRadius=length((pupil.xy+vec2(0.,1.3))/vec2(17.8,11.7));
    float socket=1.-smoothstep(.82,1.83,orbitRadius);
    socket*=smoothstep(-22.,-1.,pupil.z);
    float brow=smoothstep(-5.,11.,pupil.y)*(1.-smoothstep(41.,64.,x));
    vec3 offset=1000.*(point-nose);
    float bridge=(1.-smoothstep(15.,31.,abs(offset.x)))*smoothstep(-36.,-18.,offset.z);
    bridge*=smoothstep(-25.,-8.,offset.y);
    vec3 mouth=1000.*(point-bite);
    float seal=length(mouth.xy/vec2(26.,11.7));
    float lips=(1.-smoothstep(.98,1.55,seal))*smoothstep(-29.,-14.,mouth.z);
    // The centre of the chin and cheek are unoccluded and resolved
    // in both measurements. Preserve their individual colour there.
    float central=(1.-smoothstep(33.,50.,x))*(1.-smoothstep(6.,19.,-p.z));
    float tip=(1.-smoothstep(8.,24.,x))*(1.-smoothstep(2.,14.,-p.z));
    float middle=max(.66*central,.92*tip);
    return tissue*(1.-max(max(socket,brow),max(bridge,lips)))*(1.-middle);
  }
  // A shallow, broad capillary bed immediately under the cheekbone.
  vec3 bareTone(vec3 point,vec3 pupil,vec3 textureTint,float strain){
    vec3 p=(point-jaw)*1000.;
    vec3 v=vec3(abs(p.x)-36.,pupil.y+24.,p.z+13.)/vec3(24.,16.,32.);
    float warmth=exp(-.5*dot(v,v));
    vec3 skin=dermal.rgb*(vec3(.881,1.025,.983)+vec3(.057,-.014,.008)*warmth);
    return skin*textureTint*clamp(1.-.16*strain,.78,1.08);
  }
  // Exchange some low-frequency colour with the surrounding illuminated
  // skin. The local field still supplies occlusion, highlights and shape.
  // Limit the transfer in deep shadow and under saturated backlighting.
  vec3 broadReturn(vec3 direct,vec3 field,vec3 n,vec3 facing,float cover){
    float localY=luminance(direct),wideY=luminance(field);
    float transfer=smoothstep(.03,.28,wideY/(localY+wideY+.00001));
    float oblique=1.-smoothstep(.04,.93,dot(n,facing));
    float weight=cover*(.65+.33*oblique)*transfer;
    vec3 shared=field*localY/max(.00001,wideY);
    vec3 reflected=clamp(shared-direct,-.47*direct,.57*direct);
    return direct+weight*(reflected+.147*min(field,shared));
  }
  // Keep local skin detail at its own physical frequency. Reduce only
  // the broad chromatic cast from foreshortened or unseen skin. The
  // mouth, lids and the lip seal have their own optical response.
  vec3 nativeTissue(vec3 albedo,float recovery,vec3 layer,float ink){
    vec3 ratio=albedo/max(.012*vec3(1.),dermal.rgb);
    float value=dot(ratio,vec3(.29,.57,.14));
    vec3 residue=ratio-vec3(value);
    float contrast=clamp(value-1.,-.51,.52);
    float exposure=.21+.79*ink;
    vec3 reflectance=dermal.rgb*(vec3(1.+exposure*contrast)+(.086+.32*ink)*residue);
    return mix(albedo,max(reflectance,vec3(.004))*layer,recovery);
  }
`;
