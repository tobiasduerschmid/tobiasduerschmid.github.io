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
        float shake=.026*sin(seconds*32.+own*2.4)+.017*sin(seconds*39.+own*5.1);
        float open=mix(.26,.012,air), cell=2.35*air+.6, beat=s/cell, k=fract(beat);
        float girth=.86*(1.-.20*air*sin(3.14159*k)*exp(-s*.07))+open*s+.012*s;
        float boundary=(off-girth*.86)/(.135+.023*abs(s));
        float core=exp(-off*off/(girth*girth*.39))*.89, edge=exp(-boundary*boundary)*.31;
        // The bright knots stand still where the jet is narrowest.
        float pinch=(k-.80)/.077;
        float knot=air*exp(-pinch*pinch)*exp(-off*off/.25)*exp(-s*.105)*1.4;
        float tail=exp(-s*mix(.14,.115,air))*smoothstep(0.,.25,s)*(1.-smoothstep(${(long*.52).toFixed(1)},${long.toFixed(1)},s));
        float hot=exp(-max(s,0.)*.62);
        float mantle=exp(-max(s,0.)*.21)*exp(-off*off*1.45);
        vec3 light=vec3(.064,.34,.84)*(core+edge)*(1.+shake*2.)+vec3(.62,.80,1.)*knot+vec3(.79,.92,1.)*core*hot*4.8;
        light+=vec3(.25,.67,1.32)*mantle*(.79+.21*cos(6.283185*beat+own*.11));
        ${engrave(`
          // Shock diamonds converge on the axis. The outer shear layer
          // twists with the escaping plume and breaks up downstream.
          vec3 plume=vec3(p.xz*3.2+own*2.,s*.67-seconds*8.);
          float mix_=mineral(plume)+.33*mineral(plume*2.68);
          float radius=off/max(girth,.1);
          float shock=abs(radius-.81*abs(2.*fract(beat+.2)-1.));
          float width=max(fwidth(shock),.046);
          float glint=(1.-smoothstep(.0,width,shock))*(.046/width);
          light*=1.+.78*(mix_-.65)*smoothstep(.09,.69,radius)*smoothstep(1.,7.,s);
          light+=vec3(.076,.19,.54)*core*exp(-.31*abs(s-3.))*(.42+.58*cos(6.283*beat));
          light+=vec3(.18,.39,.75)*air*glint*exp(-.13*max(s,0.))*core;
        `)}
        gl_FragColor=vec4(light*tail*power*.68*min(1./sqrt(flat_),3.),1.);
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
