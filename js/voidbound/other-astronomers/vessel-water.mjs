// What shows that the vessel is full of water: fine specks that hang in it, and bubbles. Under way the bubbles stream towards the nose.
// Without weight they stay where they are, perfectly round and as large as they like, and only drift.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { sequence } from './sea.mjs';
import { engrave } from './surface-detail.mjs';

const large = 46, small = 900;

/** WALL: radius of the hull by height, as the model gives it. HULL: the uniforms of the glass, for the sun and the lamp. */
export function createCabinWater({ wall, bulk }, hull) {
  const random = sequence(127), radiusAt = y => {
    const i = Math.min(wall.length - 2, Math.max(0, Math.floor((y - wall[0][0])/(wall[1][0] - wall[0][0]))));
    return T.MathUtils.lerp(wall[i][1], wall[i + 1][1], (y - wall[i][0])/(wall[1][0] - wall[0][0]));
  };
  const places = [], kinds = [];
  for (let i = 0; i < large + small; i++) {
    const y = bulk + 1 + 31*random(), a = random()*2*Math.PI, r = (radiusAt(y) - .75)*Math.sqrt(random()), big = i < large;
    places.push(r*Math.cos(a), y, r*Math.sin(a));
    kinds.push(big ? .05 + .27*random()**2.6 : .006 + .012*random(), +big, random(), random());
  }
  const shape = new T.InstancedBufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  shape.setAttribute('home', new T.InstancedBufferAttribute(new Float32Array(places), 3));
  shape.setAttribute('kind', new T.InstancedBufferAttribute(new Float32Array(kinds), 4));
  shape.instanceCount = large + small;
  const uniforms = { ...hull, shown:{ value:1 } };
  const mesh = new T.Mesh(shape, new T.ShaderMaterial({
    uniforms, glslVersion:T.GLSL3, transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:`
      in vec3 home; in vec4 kind; uniform float seconds; out vec2 at; out float bubble, thin; out vec3 toLamp, sunIn;
      uniform vec3 toSun;
      void main(){
        vec3 p=home+(.10+.16*kind.w)*vec3(sin(seconds*.31+kind.z*40.),sin(seconds*.23+kind.w*50.),cos(seconds*.27+kind.z*30.));
        vec4 v=modelViewMatrix*vec4(p,1.); float z=max(-v.z,.1), wide=max(kind.x,z*.0008);
        thin=kind.x*kind.x/(wide*wide); bubble=kind.y; at=position.xy;
        toLamp=normalize(mat3(modelViewMatrix)*vec3(-p.x,.35*(12.-p.y),-p.z)); sunIn=normalize(mat3(viewMatrix)*toSun);
        v.xy+=position.xy*wide*(1.+.06*bubble*sin(seconds*1.1+kind.z*20.)*vec2(1.,-1.)); gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      in vec2 at; in float bubble, thin; in vec3 toLamp, sunIn; out vec4 color; uniform vec3 lampLight, sunLight; uniform float shown;
      void main(){
        float r2=dot(at,at); ${engrave('float pixel=max(fwidth(r2),.006);')} if(r2>1.) discard;
        vec3 n=vec3(at,sqrt(1.-r2));
        if(bubble<.5){ float a=(1.-r2)*thin*shown; color=vec4((lampLight*.55+sunLight*.10*(.3+max(sunIn.z*-1.,0.)))*a,a*.2); return; }
        // Air in water throws all light back near its rim, and lets one look through its middle.
        float rim=smoothstep(.55,.98,sqrt(r2))*(1.-smoothstep(.97,1.,sqrt(r2))*.6), lampSide=pow(max(dot(n,toLamp),0.),3.), sunSide=pow(max(dot(n,sunIn),0.),2.);
        vec3 spark=lampLight*7.*pow(max(dot(n,normalize(toLamp+vec3(0.,0.,1.))),0.),420.)+sunLight*3.*pow(max(dot(n,normalize(sunIn+vec3(0.,0.,1.))),0.),500.);
        vec3 light=rim*(lampLight*(.16+.9*lampSide)+sunLight*(.02+.30*sunSide)+vec3(.02,.07,.08))+spark;
        ${engrave(`
          // At the critical angle the sky and lamp appear again inside the bubble.
          float cosine=n.z, passed=1.-1.777*r2;
          vec3 reflected=reflect(vec3(0.,0.,-1.),n);
          float b=.5+.5*dot(reflected,toLamp);
          float rimLight=smoothstep(-pixel,pixel,-passed)*(1.-smoothstep(1.-pixel,1.+pixel,r2));
          vec3 reflection=lampLight*(.025+.65*b*b*b)+sunLight*(.015+.28*sunSide);
          vec3 transmitted=vec3(.08,.16,.20)*(1.-cosine);
          float resolved=1.-smoothstep(.1,.55,pixel);
          light=mix(light,mix(transmitted,reflection,rimLight)+spark,resolved);
          rim=mix(rim,rimLight,resolved);
        `)}
        float a=rim*.45+.03; color=vec4(light*shown,a*shown);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5.5;
  return { mesh, show(share) { uniforms.shown.value = share; mesh.visible = share > .002; } };
}
