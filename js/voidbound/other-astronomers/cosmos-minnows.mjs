// A single shoal in front of the two mountains. They are the same
// lens-shaped fish as in the larger reef, here a few centimetres long.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { patched } from './reef-surface.mjs';
import { recordingSwimmer } from './reef-shoal.mjs';
import { finishFor } from './surface-detail.mjs';

// Phase in the current, height, distance from the shoal's path and length.
const fish = [
  [-.44,.042,.051,.060], [-.34,-.088,-.070,.074],
  [-.20,.122,-.08,.056], [-.157,.011,.07,.084], [-.093,-.123,.02,.063],
  [.00,.051,-.06,.074], [.12,-.071,.055,.071], [.225,.111,.064,.087],
  [.29,-.014,-.12,.068], [.42,.015,.036,.093],
];

export function minnows(floor, clock) {
  const { shape, declare, bend, flick, fragment } = recordingSwimmer();
  const colour = new T.MeshStandardMaterial({ color:0xefad5c, roughness:.34, metalness:.31 });
  const turns = fish.flatMap(([phase,height,offset],i)=>[phase,height,offset,2.4*i]);
  shape.setAttribute('ownIn',new T.InstancedBufferAttribute(new Float32Array(turns),4));
  shape.setAttribute('lengthIn',new T.InstancedBufferAttribute(Float32Array.from(fish,one=>one[3]),1));
  const material = patched(colour,'minnows',{
    uniforms:{ currentTime:clock }, declare:'varying vec3 schoolGleam;\n'+declare,
    vertexDeclare:`
      attribute vec4 ownIn;
      attribute float lengthIn;
      uniform float currentTime;
      vec3 positionAt(float s) {
        float a=(s-5.)*.42+ownIn.x;
        float x=.18+(.89+ownIn.z)*sin(a);
        float z=.76+(.36+ownIn.z)*cos(a);
        float y=-.86+ownIn.y+.083*sin(2.*a+.6)+.026*sin(s*1.7+ownIn.y*19.);
        return vec3(x,y,z);
      }\n`,
    vertex:{
      beginnormal_vertex:`
        vec3 centre=positionAt(currentTime);
        vec3 forward=normalize(positionAt(currentTime+.035)-positionAt(currentTime-.035));
        vec3 side=normalize(cross(vec3(0.,1.,0.),-forward));
        mat3 heading=mat3(side,cross(-forward,side),-forward);
        // The tail clock runs faster than on the big reef.
        float seconds=currentTime*1.69;
        ${bend}
        objectNormal=heading*objectNormal;
        float shine=abs(dot(side,normalize(cameraPosition-centre)));
        schoolGleam=mix(vec3(.046,.189,.145),vec3(.98,.51,.069),smoothstep(.49,.94,shine))*.78;`,
      begin_vertex:`
        ${flick}
        transformed=centre+heading*transformed*lengthIn;`,
    },
    fragmentDeclare:finishFor() || 'float lineAt(float angle){return cos(angle)*(1.-smoothstep(.96,2.9,fwidth(angle)));}\n',
    fragment,
  });
  const mesh = new T.InstancedMesh(shape,material,fish.length);
  mesh.boundingSphere = new T.Sphere(new T.Vector3(.18,-.86,.76),1.3);
  floor.add(mesh);
}
