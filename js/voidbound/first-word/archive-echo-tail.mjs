// A turn travels down the spine. Sample past headings on the film
// clock so a seek, an offline exposure and live playback all agree.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

const links = 10;

export function trailingSpine(forward, young) {
  const directions = Array.from({ length:links+1 }, () => new T.Vector3());
  const inverse = new T.Quaternion(), delay = young ? 1.04 : 1.76;
  function follow(seconds, orientation, { phase, energy }) {
    inverse.copy(orientation).invert();
    for (let i = 0; i <= links; i++) {
      const u = i/links, wake = 2.13*phase-5.6*u;
      const axis = directions[i].copy(forward(seconds-delay*u)).negate().applyQuaternion(inverse);
      // The loose tip still sculls when the shoulders brake for the reach.
      axis.x += u*(.14+.13*energy)*Math.sin(wake);
      axis.y += u*.13*Math.cos(wake-.65);
      axis.normalize();
    }
  }
  return { directions, follow };
}

// Integrate unit tangents, keeping the length of the tapered tail
// through the tight bank. Skin and drifting lights use the same curve.
export const tailPose = `
  uniform vec3 spine[${links+1}];
  void trail(vec3 rest, inout vec3 place, inout vec3 facing) {
    const float base=.70, span=2.065;
    if (rest.z<=base || abs(rest.x)>.10) return;
    float lengthOfLink=span*build.y/${links}.;
    float along=(rest.z-base)*${links}./span;
    vec3 centre=flex(vec3(0.,0.,base)), tangent=spine[0];
    for (int i=0; i<${links}; i++) {
      float part=clamp(along-float(i),0.,1.);
      if (part<=0.) break;
      tangent=normalize(mix(spine[i],spine[i+1],part));
      centre+=lengthOfLink*part*normalize(spine[i]+tangent);
    }
    // Shortest rotation from the resting tail's +Z to the new tangent.
    vec3 v=vec3(-tangent.y,tangent.x,0.);
    mat3 frame=mat3(tangent.z,0.,-tangent.x, 0.,tangent.z,-tangent.y, tangent);
    frame+=outerProduct(v,v)/max(.00001,1.+tangent.z);
    float weight=smoothstep(base,base+.32,rest.z);
    place=mix(place,centre+frame*vec3(rest.xy,0.),weight);
    facing=normalize(mix(facing,frame*normal,weight));
  }`;
