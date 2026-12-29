// Light scattered in the column of water a ray traverses. The faces of the cone
// mark the end of the scattering volume and its centre is brighter than its edge.
import * as T from '/three/three.module.js';
import { vec, put, form, tau } from './film-forms.mjs';
import { lots } from './draft-kit.mjs';

const haloNoise=`
  float hash(float a) {return fract(sin(a)*15382.315);}
  float ripple(float a){float u=fract(a); return mix(hash(floor(a)),hash(1.+floor(a)),u*u*(3.-2.*u));}
`;
const clear={transparent:true,blending:T.AdditiveBlending,depthWrite:false};
export function shaft(parent,from,to,{width=.085,colour=[1,1,1],brightness=1,focus=14,seed=15}={}) {
  const axis=vec(...to).sub(vec(...from)), length=axis.length();
  const material=new T.ShaderMaterial({...clear,
    uniforms:{illumination:{value:vec(...colour).multiplyScalar(brightness)}, indexOfBeam:{value:seed}, sharp:{value:focus}},
    vertexShader:`varying vec3 n,v; varying float along;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        v=-p.xyz; n=normalMatrix*normal; along=uv.y;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`varying vec3 n,v; varying float along;
      uniform float indexOfBeam,sharp; uniform vec3 illumination;
      ${haloNoise}
      void main(){
        float side=abs(dot(normalize(n),normalize(v)));
        float specks=.75+.68*ripple(along*34.+indexOfBeam)*ripple(13.*along);
        float travelled=pow(1.-along,1.7);
        float beam=(.30*pow(side,5.)+.77*pow(side,sharp))*specks*travelled;
        gl_FragColor=vec4(illumination*beam,1.);
      }`
  });
  const piece=form(parent,new T.CylinderGeometry(width,width*.075,length,40,1,true),material);
  piece.position.set(...from).addScaledVector(axis,.5);
  piece.quaternion.setFromUnitVectors(vec(0,1,0),axis.normalize());
  piece.renderOrder=8;
  return piece;
}

export function eruption(parent,at,camera) {
  const point=put(parent,new T.Group(),at);
  const hot=new T.MeshBasicMaterial({color:new T.Color(32,28,24)});
  form(point,new T.IcosahedronGeometry(.12,4),hot);
  const bubble=new T.MeshPhysicalMaterial({
    transmission:.68,emissive:0xffebbb,emissiveIntensity:3.8,thickness:.18,ior:1.38,color:0xffecdf,roughness:.035,iridescence:1,reflectivity:.72
  });
  form(point,new T.SphereGeometry(.287,96,64),bubble);
  // Bright arcs from jagged edges of the pressure front. Centre an irregular fan on the actual emitting point.
  const front=new T.ShaderMaterial({...clear,uniforms:{sparkGain:{value:1}},
    vertexShader:`varying vec2 off; void main(){off=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 off; uniform float sparkGain;
      ${haloNoise}
      void main() {
        float d=length(off), angle=atan(off.y,off.x), a=angle+3.14159265;
        float shard=.26*ripple(a*15.+4.)+.53*ripple(a*8.5)+.21*ripple(a*61.);
        float flare=pow(shard,5.)+.028*pow(ripple(138.*a),3.);
        float tip=pow(max(0.,1.-d/5.),2.);
        float radial=flare*tip/(.025+.38*d)*(.62+.54*ripple(d*2.1+.68*sin(a*9.)));
        float caustic=.32*exp(-1562.*pow(abs(d-.301-.0025*sin(a*23.)),2.));
        vec3 glow=vec3(1.,.72,.40)*(radial+caustic+.070/(.049+d*d))+vec3(1.,.93,.85)*2.*exp(-d*d*6.6);
        gl_FragColor=vec4(glow*sparkGain,1.);
      }`
  });
  const veil=form(point,new T.PlaneGeometry(14,14),front);
  veil.lookAt(...camera);
  veil.renderOrder=12;
  const random=lots(808);
  for(let i=0;i<28;i++) {
    const a=tau*(i+random())/28, length=1.45+random()*5;
    shaft(point,[0,0,0],[Math.cos(a)*length,Math.sin(a)*length,random()*4-2],{
      width:.13+.59*random()**2,colour:[1,.75,.41],brightness:.113+.42*random(),focus:6,seed:i*19.2
    });
  }
  return point;
}
