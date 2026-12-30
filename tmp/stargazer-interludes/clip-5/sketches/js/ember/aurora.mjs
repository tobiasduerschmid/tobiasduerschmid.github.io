import * as T from '/three/three.module.js';
import {shore} from './listener-contact.mjs';
import {fade, pulse} from '../film-architect-camera.mjs';

// Two rippling curtains in the upper atmosphere. Emit most strongly at
// their lower edges. The reflected camera and the taking camera see the same
// folds. Seen obliquely, several layers can line up along one line of sight.
function curtain(scene,index) {
  const geometry = new T.PlaneGeometry(1,1,496,21);
  const material = new T.ShaderMaterial({
    transparent:true, side:T.DoubleSide, blending:T.AdditiveBlending, depthWrite:false,
    uniforms:{clock:{value:0}, intensity:{value:0}, bank:{value:index}},
    vertexShader:`
      uniform float clock,bank;
      varying vec2 coord;
      varying float energy;
      void main(){
        float u=uv.x, h=uv.y;
        float t=clock*.081;
        float q=(u-.5)*4.16+.096;
        float arc=1.8*bank;
        float f=3.45*q-.35+t*.32;
        float r=891.+265.*bank+212.*sin(f+arc)+139.*sin(2.12*f+.56*t+arc);
        r+=52.*sin(6.41*f+1.82+t+1.47*bank)+21.*sin(13.19*f-t*1.3);
        float folded=q+.059*sin(5.68*q+arc+.22*t)+.024*sin(14.*q-.36*t-.4);
        folded+=.006*sin(39.*q+1.27*t+bank);
        float altitude=153.+56.*bank+66.*sin(3.9*q-.56+.12*t+1.53*bank)+36.*sin(10.1*q+arc+.21*t);
        float length_=371.+116.*sin(5.53*q+arc+t*.42);
        float a=altitude + length_*h;
        vec3 p=vec3(r*sin(folded)-h*62.,a,-r*cos(folded)-h*53.);
        coord=vec2(q,h);
        energy=(.68+.32*sin(q*4.+arc+t*.177))*(1.-smoothstep(1.26,1.82,abs(q)));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float clock,bank,intensity;
      varying vec2 coord;
      varying float energy;
      float rand(float n){return fract(41.373*fract(5.43*n)*fract(.9187*n));}
      float stripe(float x){
        float f=fract(x),i=floor(x);
        float v=mix(rand(i),rand(i+1.),smoothstep(0.,1.,f));
        return mix(v,.5,smoothstep(.26,1.46,fwidth(x)));
      }
      void main(){
        float h=coord.y;
        float x=coord.x+.00083*clock+.0009*sin(clock*.79+11.*coord.x+.26*h);
        float fine=.36*stripe(x*725.)+.49*stripe(x*364.+6.82)+.15*stripe(x*123.+1.05);
        float broad=.55*stripe(x*35.+clock*.024)+.45*stripe(x*9.1-.07*clock);
        float height=h/(.45+1.11*broad);
        float edge=.014+.048*broad+.011*fine;
        float curtain=smoothstep(edge,edge+.057,h)*exp(-height*(4.9-1.68*fine));
        curtain*=.38+fine*1.37;
        float seam=exp(-1550.*(h-edge-.027)*(h-edge-.027));
        vec3 low=vec3(.023,.71,.496), high=vec3(.51,.121,.62);
        vec3 colour=mix(low,high,smoothstep(.024,.36,height));
        vec3 light=colour*curtain+vec3(.53,.88,.57)*seam*.147;
        float fade=(1.-smoothstep(.64,1.,h))*(.24+.81*broad);
        gl_FragColor=vec4(light*energy*fade*intensity,1.);
      }`
  });
  material.forceSinglePass = true;
  const band = new T.Mesh(geometry,material);
  band.name = 'Airglow over home ' + (index+1);
  band.frustumCulled = false;
  band.renderOrder = -258 + index;
  scene.add(band);
  return (t, power) => {
    material.uniforms.clock.value = t-299.52;
    material.uniforms.intensity.value = power * (index ? .48 : 1);
  };
}

export function listening(set) {
  const {scene,update} = set;
  shore(scene);
  const clouds = scene.getObjectByName('Molecular clouds');
  const turn = 1.28;
  clouds.parent.rotation.y = turn;
  // Star positions are transformed with their parent. The gas is sampled
  // by direction, so rotate its sampling basis by the inverse angle.
  const basis = new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationY(-turn));
  clouds.material.uniforms.belt.value.multiply(basis);
  const curtains = [curtain(scene,0),curtain(scene,1)];
  const gold = new T.DirectionalLight(0xffb462,0);
  gold.position.set(-1.68,.26,-1.35);
  scene.add(gold);
  set.update = frame => {
    const t = frame.time;
    const hand = pulse(309.35,312.47,314.73,317.81,t);
    const horizon = fade(318.3,325.3,t);
    // A last trace of the dusk, just enough for a rim. The wings themselves are dark: it is night.
    gold.intensity = .20+1.15*hand*fade(311.2,312.8,t)+.06*horizon;
    for (const move of curtains) move(t,.57-.076*hand+.18*horizon);
    scene.userData.look.warmth = .36;
    scene.userData.look.exposure = 1.023-.094*horizon;
    scene.userData.look.bloom = .72+.198*horizon;
    update(frame);
  };
  return set;
}
