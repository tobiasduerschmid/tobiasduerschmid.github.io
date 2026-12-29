// A current splits the water: hydrogen at one comb, oxygen at the other, twice as much of the first. The gas rises from the edges of the plates in
// thousands of threads that make one orderly veil, and is gathered at the hull. When the vessel is let go, what clings to it tears off and stays behind.
// Every bubble has its place for every second.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { sequence } from './sea.mjs';
import { optics, water } from './water-optics.mjs';
import { film } from './light-fineness.mjs';

const drawing = {
  fragmentShader:`
    varying vec4 light; varying float large;
    void main(){
      vec2 p=(gl_PointCoord-.5)*2.; float r=length(p); if(light.a<.002) discard;
      float dot_=1.-smoothstep(.35,1.,r);
      // A bubble is a mirror at its rim, bright above where it sees the surface, and clear in the middle.
      float shell=smoothstep(.55,.92,r)*(1.-smoothstep(.93,1.,r))*(.45+.9*(1.-smoothstep(-.9,.4,p.y)))+.9*exp(-dot(p-vec2(-.25,-.5),p-vec2(-.25,-.5))*26.);
      #ifdef CAPTURE_DROPS
        // Critical angle at a water-to-air interface on a sphere, sin(i)=r.
        float pixel=max(fwidth(r),.007), rim=smoothstep(.752-pixel,.752+pixel,r);
        float top=1.-smoothstep(-.86,.58,p.y);
        float skin=(.17+.82*rim)*(.47+.94*top)*(1.-smoothstep(1.-pixel,1.+pixel,r));
        float glint=exp(-dot(p+vec2(.26,.48),p+vec2(.26,.48))*44.);
        float bottom=exp(-dot(p-vec2(.16,.61),p-vec2(.16,.61))*92.);
        shell=mix(shell,skin+1.1*glint+.32*bottom,1.-smoothstep(.15,.45,pixel));
      #endif
      float a=mix(dot_,shell,large);
      gl_FragColor=vec4(light.rgb*a,a*light.a);
    }`,
  transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
};

const common = `
  ${optics}
  attribute vec4 own;
  uniform float seconds, tall, free, rise, grow; uniform mat4 axis; uniform vec3 lampLight, sunLight;
  varying vec4 light; varying float large;
  // The way of the vessel while it is in the water, as in launch-path.mjs.
  float vesselAt(float t){ float s=max(t-free,0.)/rise; return -90.+45.*s*s*s; }
  void show(vec3 p,float size,float seen){
    vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float z=max(-v.z,.1), wide=size*grow*projectionMatrix[1][1]*tall*.5/z, drawn=clamp(wide,1.7,46.);
    gl_PointSize=drawn; large=smoothstep(3.,7.,drawn);
    float share=min(1.,wide*wide/(drawn*drawn)); vec3 q=(axis*vec4(p,1.)).xyz; float r=length(q.xz), depth=max(water.surface-p.y,0.);
    // Silver: a bubble mirrors the bright water above it.
    vec3 day=vec3(.62,1.,.86)*dot(between(depth,vec3(0.,1.,0.),90.),vec3(.2,.6,.2))*7.;
    // On the side of the sun they are gold.
    float turned=dot(q.xz/max(r,.1),normalize(water.toSun.xz)); day=day*.8+sunLight*sunLeft(p)*.075*(.10+.90*smoothstep(-.5,.8,turned));
    vec3 warm=lampLight*.5/max(r,3.)*smoothstep(-46.,-20.,q.y);
    light=vec4((day*vec3(1.15,1.,1.)+warm)*exp(-water.clear*z)*2.2,.34)*share*seen*step(p.y,-.05)*smoothstep(.6,2.5,z);
  }`;

function cloud(count, seed, vertexShader, uniforms) {
  const random = sequence(seed), shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.BufferAttribute(Float32Array.from({ length:count*3 }, random), 3));
  shape.setAttribute('own', new T.BufferAttribute(Float32Array.from({ length:count*4 }, random), 4));
  const points = new T.Points(shape, new T.ShaderMaterial({ ...drawing, defines:film.ultra ? { CAPTURE_DROPS:1 } : {}, uniforms, vertexShader:common + vertexShader }));
  points.frustumCulled = false;
  points.renderOrder = 5;
  return points;
}

/** COMB comes from the model of the cradle, ANGLES are where the two combs stand, INTAKES how high above the vessel's middle their gas goes in. */
export function createBubbles({ comb, angles, intakes, free, rise, axis, lampLight, sun }) {
  const shared = { water:{ value:water }, seconds:{ value:0 }, tall:{ value:1080 }, grow:{ value:1 }, free:{ value:free }, rise:{ value:rise }, axis, lampLight, sunLight:{ value:new T.Color() } };
  const veil = side => cloud(side ? 75000 : 150000, 41 + side, `
    uniform vec4 intake; // angle of the comb, height of the intake
    void main(){
      float plate=(floor(own.x*${comb.plates}.)+.5)/${comb.plates}.*2.-1., deep=position.y*2.-1., from=${(comb.top).toFixed(1)}-1.4*deep*deep, high=intake.y-from;
      // The gas comes in soft gusts, each thread in its own.
      float pace=5.6+1.6*own.z, u=fract(position.x+seconds*pace/high), gust=.55+.45*sin(u*21.+plate*17.+deep*5.+own.w*2.);
      float in_=smoothstep(.12,.98,u), narrow=1.-.80*in_, spread=(.05+.32*u*(1.-u)*2.)*(own.w-.5);
      float after=max(seconds-free,0.), loose=smoothstep(.0,1.,after);
      narrow=mix(narrow,1.-.45*in_,loose*in_);
      float a=intake.x+${comb.half.toFixed(2)}*plate*narrow+spread*.18, r=mix(${comb.radius.toFixed(1)}+${(comb.deep*.9).toFixed(2)}*deep*(1.-.7*in_),7.6+.5*position.z,in_)+spread*1.6+loose*in_*2.5*own.w;
      float y=from+high*u+loose*in_*6.*after;
      vec3 p=vec3(r*cos(a),y-90.,r*sin(a));
      p+=.16*u*vec3(sin(seconds*1.9+own.y*40.+y*.7),0.,cos(seconds*2.3+own.z*40.+y*.6));
      float size=.026+.055*own.y*own.y+.085*pow(own.y,14.);
      show(p,size*(.8+.7*u),gust*smoothstep(0.,.015,u)*(1.-smoothstep(.97,1.,u))*(1.-smoothstep(.8,2.6,after)));
    }`, { ...shared, intake:{ value:new T.Vector4(angles[side], intakes[side], 0, 0) } });
  const torn = cloud(90000, 77, `
    void main(){
      float born=free+.15+3.1*pow(position.x,.75), age=seconds-born, at=position.y, rel=mix(-44.,40.,at*at*.55+at*.45), v=(vesselAt(born+.01)-vesselAt(born-.01))*50.;
      float u=(rel+45.)/90., wide=7.3*pow(max(sin(3.14159*pow(u,.72)*.93+.18),0.),.55), a=own.x*6.28318+floor(own.w*3.)*.02;
      float drift=(1.-exp(-age*2.6))/2.6; vec3 p=vec3(cos(a),0.,sin(a))*(wide+.2+(.5+2.2*own.z*own.z)*(1.-exp(-age*1.6)));
      p.y=vesselAt(born)+rel+v*.42*own.w*drift+age*(1.+1.4*own.y);
      p.xz+=.5*vec2(sin(age*2.+own.y*30.+p.y*.35),cos(age*1.7+own.z*30.+p.y*.31))*min(age,1.6);
      show(p,.03+.07*own.y*own.y+.16*pow(own.y,12.),smoothstep(0.,.05,age)*(1.-smoothstep(1.6,3.4,age))*smoothstep(1.,9.,v));
    }`, shared);
  const root = new T.Group(), veils = [veil(0), veil(1)], size = new T.Vector2();
  root.add(...veils, torn);
  for (const one of root.children) one.onBeforeRender = renderer => {
    shared.tall.value = renderer.getRenderTarget()?.height ?? renderer.getDrawingBufferSize(size).y;
    one.material.uniformsNeedUpdate = true;
  };
  const counts = root.children.map(one => one.geometry.attributes.position.count);
  return { root, update(seconds, fineness) {
    root.children.forEach((one, i) => one.geometry.setDrawRange(0, counts[i]*[.16, .45, 1][fineness]));
    // Fewer of them are larger, so that the veils stay as bright.
    shared.grow.value = [2, 1.35, 1][fineness];
    shared.seconds.value = seconds; shared.sunLight.value.copy(sun.color).multiplyScalar(sun.intensity); torn.visible = seconds > free; for (const one of veils) one.visible = seconds < free + 2.6; } };
}
