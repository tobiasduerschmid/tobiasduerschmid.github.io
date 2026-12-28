// A sealed recording eye. Its objective faces camera -Z and both grips share
// the swimmer's coordinate system. The two mirrors share the Blender meshes.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { model } from './assets.mjs';

const parts = await model('recording-camera');

// The mirror scene has no environment map. The coated front element reflects
// two broad sources in the water, leaving the mechanical iris visible behind it.
function coating() {
  return new T.ShaderMaterial({
    transparent:true, depthWrite:false,
    vertexShader:`
      varying vec3 n,eye;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        n=normalMatrix*normal; eye=-p.xyz;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 n,eye;
      void main(){
        vec3 N=normalize(n), V=normalize(eye), R=reflect(-V,N);
        float glancing=1.-clamp(dot(N,V),0.,1.);
        float fresnel=.025+.975*pow(glancing,5.);
        float gold=max(0.,dot(R,normalize(vec3(-.56,.83,1.))));
        float blue=max(0.,dot(R,normalize(vec3(.66,-.45,.8))));
        float light=pow(gold,100.), pool=pow(blue,32.);
        vec3 coat=mix(vec3(.012,.07,.25),vec3(.035,.60,.64),smoothstep(.03,.20,glancing));
        vec3 reflection=coat+vec3(3.2,2.28,1.41)*light+vec3(.12,.47,1.02)*pool;
        gl_FragColor=vec4(reflection,clamp(.20+fresnel+.51*light+.22*pool,0.,1.));
      }`,
  });
}

/** The tally material accepts a small change of intensity while the camera runs. */
export function recordingCamera() {
  const body = new T.Group();
  const finishes = {
    shell:new T.MeshPhysicalMaterial({ color:0x126078, metalness:.39, roughness:.31, clearcoat:.70, clearcoatRoughness:.20 }),
    brass:new T.MeshStandardMaterial({ color:0xeab771, metalness:.66, roughness:.24, emissive:0x472607 }),
    black:new T.MeshStandardMaterial({ color:0x152436, metalness:.48, roughness:.32 }),
    vanes:new T.MeshStandardMaterial({ color:0x235483, metalness:.46, roughness:.43 }),
    glass:coating(),
    lumens:new T.MeshBasicMaterial({ color:new T.Color(.14,1.92,2.78) }),
    tally:new T.MeshStandardMaterial({ color:0x5b1705, emissive:0xff4718, emissiveIntensity:4.6 }),
  };
  for (const [name, material] of Object.entries(finishes)) {
    const mesh = new T.Mesh(parts[name],material);
    mesh.name = name;
    body.add(mesh);
  }
  body.userData.tally = finishes.tally;
  body.userData.handle = parts.about.handle;
  return body;
}
