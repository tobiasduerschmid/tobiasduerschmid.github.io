// Hydrogen that burns with oxygen: nearly invisible, a pale blue cone. In thick air the jet is squeezed again and again, and where it is squeezed
// it shines; in thin air it opens wide and fades. Every jet is round, so the light along a line of sight through it has a closed form.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { opticsSize } from './light-fineness.mjs';
import { engrave, finishFor } from './surface-detail.mjs';

const long = 34, wide = 4.2;

export function createFire({ radius, mouth }) {
  const shape = new T.CylinderGeometry(wide, 1.05, long, opticsSize(24,96), 1, false);
  shape.rotateX(Math.PI);
  shape.translate(0, -long/2, 0);
  const uniforms = { power:{ value:0 }, air:{ value:1 }, seconds:{ value:0 } };
  const material = new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.BackSide,
    vertexShader:`
      varying vec3 at, eye; varying float own;
      void main(){
        mat4 place=modelMatrix*instanceMatrix;
        at=position; own=float(gl_InstanceID);
        eye=(inverse(place)*vec4(cameraPosition,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*place*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 at, eye; varying float own;
      uniform float power, air, seconds;
      ${finishFor()}
      void main(){
        vec3 way=normalize(at-eye);
        // Where the line of sight comes nearest to the middle of the jet.
        float flat_=max(1.-way.y*way.y,.02), t=-dot(eye.xz,way.xz)/flat_;
        vec3 p=eye+way*t; float s=-p.y, off=length(p.xz);
        float shake=.03*sin(seconds*57.+own*2.4)+.02*sin(seconds*91.+own*5.1);
        float open=mix(.26,.012,air), cell=2.35*air+.6, beat=s/cell, k=fract(beat);
        float girth=.86*(1.-.20*air*sin(3.14159*k)*exp(-s*.07))+open*s+.012*s;
        float core=exp(-off*off/(girth*girth*.55))*.9, edge=exp(-pow((off-girth*.86)/(.16+.03*s),2.))*.42;
        // The bright knots stand still where the jet is narrowest.
        float knot=air*exp(-pow((k-.80)/.055,2.))*exp(-off*off/.30)*exp(-s*.075)*1.1;
        float tail=exp(-s*mix(.11,.085,air))*smoothstep(0.,.25,s)*smoothstep(${long.toFixed(1)},${(long*.6).toFixed(1)},s);
        float hot=exp(-s*1.3);
        vec3 light=vec3(.045,.16,.33)*(core+edge)*(1.+shake*3.)+vec3(.62,.80,1.)*knot+vec3(.75,.85,1.)*core*hot*1.6;
        ${engrave(`
          // Shock diamonds converge on the axis. The outer shear layer
          // twists with the escaping plume and breaks up downstream.
          vec3 plume=vec3(p.xz*3.2+own*2.,s*.67-seconds*8.);
          float mix_=mineral(plume)+.33*mineral(plume*2.68);
          float radius=off/max(girth,.1);
          float shock=abs(radius-.81*abs(2.*fract(beat+.2)-1.));
          float width=max(fwidth(shock),.046);
          float glint=(1.-smoothstep(.0,width,shock))*(.046/width);
          light*=1.+.30*(mix_-.65)*smoothstep(.12,.82,radius)*smoothstep(1.,7.,s);
          light+=vec3(.18,.39,.75)*air*glint*exp(-.13*max(s,0.))*core;
        `)}
        gl_FragColor=vec4(light*tail*power*.42*min(1./sqrt(flat_),3.),1.);
      }`,
  });
  const mesh = new T.InstancedMesh(shape, material, 12), pose = new T.Object3D();
  for (let i = 0; i < 12; i++) {
    const a = i*Math.PI/6;
    pose.position.set(radius*Math.cos(a), mouth + .3, radius*Math.sin(a));
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
  }
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  return {
    mesh,
    /** POWER from 0 to 1, AIR from 1 at the sea to 0 where there is none. */
    burn(seconds, power, air) {
      mesh.visible = power > .001;
      uniforms.seconds.value = seconds;
      uniforms.power.value = power;
      uniforms.air.value = air;
    },
  };
}
