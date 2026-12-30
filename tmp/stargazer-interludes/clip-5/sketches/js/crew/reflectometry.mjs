// Use the two paintings as measurements in the undeformed surface.
// A strand, a projected fleck of mascara and a grazing surface need a
// different confidence from the interior of a cheek. No camera-dependent
// switch between the two colour fields is needed as the actor turns.
import * as T from '/three/three.module.js';

function origin(sample){
  const orientation=new T.Quaternion(...sample.rotation).invert();
  return new T.Vector3(...sample.center).sub(new T.Vector3(...sample.shift).applyQuaternion(orientation));
}

export function captureFields(samples){
  return {primary:origin(samples.front),secondary:origin(samples.turn)};
}

export const captureConfidence=`
  uniform vec3 primary,secondary;

  vec2 captureAngle(vec3 point,vec3 pole){
    vec3 a=normalize(primary-point),b=normalize(secondary-point);
    return max(vec2(dot(pole,a),dot(pole,b)),vec2(0.));
  }
  vec2 observations(vec3 point,vec3 pole,float noseArea,vec2 mask){
    vec3 d=1000.*(point-orbit);
    vec2 cosine=captureAngle(point,pole);
    vec2 weight=mask*(.021+.979*cosine*cosine);
    // The raised portrait resolves the cartilage and underside of the
    // tip. Retain that detail in the low angle and in profile.
    weight.y*=1.45+.27*noseArea;
    weight.x*=1.-.35*noseArea;
    // The actual groom supplies the temporal hairline. Exclude clipped
    // roots and any magnified hair strokes from the grazing projection.
    float side=abs(d.x+orbit.x*1000.-jaw.x*1000.)/max(10.,1000.*abs(orbit.x-jaw.x));
    float top=smoothstep(14.,34.,d.y)*smoothstep(1.29,1.61,side);
    float brow=smoothstep(4.,9.,d.y)*smoothstep(1.52,1.79,side);
    float streak=max(top,brow)*studioHair;
    weight*=1.-streak;
    // At grazing incidence a single dark pore can cover many millimetres
    // of a turned head. Let the diffuse skin primer span that interval.
    vec2 available=cosine*mask;
    float visibility=max(available.x,available.y);
    float edge=smoothstep(1.26,1.73,side);
    float coating=mix(1.,smoothstep(.111,.696,visibility),edge);
    // The underside and far wing of the nose can be edge-on to
    // both portraits. No longitudinal detail is recoverable there.
    // Discard the stretched image band and keep true skin relief.
    float alar=noseArea*(1.-smoothstep(.051,.18,abs(masks.a)));
    coating*=mix(1.,smoothstep(.239,.62,visibility),alar);
    float coverage=(1.-(1.-mask.x)*(1.-mask.y))*coating;
    coverage*=1.-streak;
    return vec2(weight.y/max(.0001,weight.x+weight.y),coverage);
  }
`;
