// What floats in the deep and what the lamps do to the water: soft halos, and the slow snow of particles.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { sequence } from './sea.mjs';
import { deepLight, workLamps } from './detector-light.mjs';

/** The glow that hangs in the water round each lamp. LAMPS are { at, size, strength } with an optional hour UNTIL when the lamp goes out. It falls off as light does that is scattered once: with the distance, not with its square. */
export function halos(lamps, { colour = [1, .50, .130], evening = { value:0 } } = {}) {
  const square = new T.PlaneGeometry(2, 2), shape = new T.InstancedBufferGeometry();
  shape.index = square.index;
  shape.setAttribute('position', square.attributes.position);
  shape.setAttribute('lamp', new T.InstancedBufferAttribute(new Float32Array(lamps.flatMap(({ at, size }) => [...at, size])), 4));
  shape.setAttribute('burn', new T.InstancedBufferAttribute(new Float32Array(lamps.flatMap(({ strength = 1, until = 1 }) => [strength, until])), 2));
  shape.instanceCount = lamps.length;
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending, uniforms:{ colour:{ value:new T.Color(...colour) }, evening },
    vertexShader:`
      uniform float evening; attribute vec4 lamp; attribute vec2 burn; varying vec2 q; varying float d, power;
      void main() {
        q = position.xy; vec4 v = modelViewMatrix*vec4(lamp.xyz,1.); d = length(v.xyz); power = burn.x*smoothstep(.3,2.5,d)*(1.-smoothstep(burn.y,burn.y+.05,evening));
        v.xy += q*lamp.w; gl_Position = projectionMatrix*v;
      }`,
    fragmentShader:`
      uniform vec3 colour; varying vec2 q; varying float d, power;
      ${deepLight}
      void main() {
        float r = length(q), edge = max(0.,1.-r); 
        // Concentrate the gold at the source. Leave the gaps between the
        // hanging lamps dark, especially where several halos overlap.
        float glow = (.017/(r+.035)+.00195/(r*r+.0016))*edge*edge;
        // Water takes the gold out of the light within a few metres. What is left further out is blue.
        gl_FragColor = vec4(mix(colour,vec3(.06,.36,.62),smoothstep(.05,.55,r)*.75)*glow*power*exp(-deepLoss*d-vec3(1.6,.6,.5)*r),1.);
      }`,
  });
  const mesh = new T.Mesh(shape, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** Snow of the sea. It is seen only where a lamp shines on it. While the camera falls, each flake leaves the trace that a shutter of a fiftieth of a second would record. */
export function snowfall({ count = 5200, extent = 26 } = {}) {
  const random = sequence(77), square = new T.PlaneGeometry(2, 2), shape = new T.InstancedBufferGeometry();
  shape.index = square.index;
  shape.setAttribute('position', square.attributes.position);
  shape.setAttribute('seed', new T.InstancedBufferAttribute(Float32Array.from({ length:count*4 }, random), 4));
  shape.instanceCount = count;
  const uniforms = { seconds:{ value:0 }, extent:{ value:extent }, motion:{ value:new T.Vector3() }, screen:{ value:1080 }, strength:{ value:1 }, ...workLamps };
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending, uniforms,
    vertexShader:`
      attribute vec4 seed; uniform float seconds, extent, screen, strength; uniform vec3 motion;
      varying vec2 q; varying vec3 light; varying float long_;
      ${deepLight}
      void main() {
        vec3 p = seed.xyz*extent;
        p += vec3(.05*seconds+.2*sin(seconds*.23+seed.w*40.),-seconds*(.03+.05*seed.w),.14*cos(seconds*.19+seed.x*50.));
        p = cameraPosition+mod(p-cameraPosition,extent)-extent*.5;
        vec4 a = viewMatrix*vec4(p,1.), b = viewMatrix*vec4(p-motion*.011,1.);
        float d = -a.z, size = .0018+.0065*pow(seed.w,6.); 
        float least = 1.1*d/(projectionMatrix[1][1]*screen), wide = max(size,least), blur = .0035*abs(1.-d/7.);
        wide += blur*d*.35;
        vec2 trace = a.xy/max(.2,-a.z)-b.xy/max(.2,-b.z);
        // A flake passing right by the lens is also far out of focus.
        // Spread its light according to the fraction of the frame crossed
        // during the exposure, independently of the size of the image.
        float crossing = smoothstep(.018,.098,.5*projectionMatrix[1][1]*length(trace));
        wide *= 1.+1.25*crossing;
        long_ = length(trace)*d/wide*.5;
        vec2 along = long_ > .01 ? normalize(trace) : vec2(1.,0.);
        q = position.xy*vec2(1.+long_,1.);
        a.xy += (along*q.x+vec2(-along.y,along.x)*q.y)*wide; gl_Position = projectionMatrix*a;
        vec3 way; light = vec3(0.);
        if (p.y > ${(-322).toFixed(1)}) { float k = floor((-18.-p.y)/20.); way = deepChainWay(p,k); light += deepChainShine(way,k); way = deepChainWay(p,k+1.); light += deepChainShine(way,k+1.); way = deepTopWay(p); light += deepTopShine(way); }
        else { way = deepSpokeWay(p,0.); light += deepSpokeShine(way); way = deepSpokeWay(p,1.); light += deepSpokeShine(way); way = deepKnotWay(p); light += deepKnotShine(way); }
        light = (light+deepDay(p.y)*4.)*exp(-deepLoss*d)*(size*size)/(wide*wide)/(1.+long_*.6)*smoothstep(.35,1.6,d)*(1.-smoothstep(extent*.36,extent*.5,length(p-cameraPosition)))*.16*strength;
        light /= 1.+3.2*crossing*max(light.r,max(light.g,light.b));
      }`,
    fragmentShader:`
      varying vec2 q; varying vec3 light; varying float long_;
      void main() { float x = max(0.,abs(q.x)-long_), r = x*x+q.y*q.y; gl_FragColor = vec4(light*pow(max(0.,1.-r),1.5),1.); }`,
  });
  const mesh = new T.Mesh(shape, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.onBeforeRender = renderer => { uniforms.screen.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height; };
  return {
    mesh,
    share(part) { shape.instanceCount = Math.round(count*part); },
    fall(seconds, motion, strength = 1) {
      uniforms.seconds.value = seconds;
      uniforms.motion.value.copy(motion);
      uniforms.strength.value = strength;
    },
  };
}

/** Shafts of light: soft strips that turn to the camera. BEAMS are { at, to, wide, strength, colour }. LOSS is what each metre of the way takes. */
export function shafts(beams, { uniforms = {}, loss = [.02, .02, .02] } = {}) {
  const shape = new T.InstancedBufferGeometry(), strip = new T.PlaneGeometry(1, 1, 1, 16).translate(0, .5, 0), seconds = { value:0 }, power = { value:1 };
  shape.index = strip.index;
  shape.setAttribute('position', strip.attributes.position);
  for (const [name, size, read] of [['from', 4, b => [...b.at, b.wide]], ['to', 4, b => [...b.to, b.strength ?? 1]], ['tone', 3, b => b.colour]]) shape.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(beams.flatMap(read)), size));
  shape.instanceCount = beams.length;
  const mesh = new T.Mesh(shape, new T.ShaderMaterial({
    transparent:true, depthWrite:false, side:T.DoubleSide, blending:T.AdditiveBlending, uniforms:{ seconds, power, loss:{ value:new T.Vector3(...loss) }, ...uniforms },
    vertexShader:`
      attribute vec4 from, to; attribute vec3 tone; varying vec2 q; varying vec3 light; varying float d; uniform float power;
      void main() {
        vec3 a = (modelMatrix*vec4(from.xyz,1.)).xyz, way = (modelMatrix*vec4(to.xyz,1.)).xyz-a, at = a+way*position.y; q = vec2(position.x*2.,position.y); light = tone*to.w*power;
        at += normalize(cross(way,at-cameraPosition))*position.x*from.w*(1.+.45*q.y); d = distance(at,cameraPosition); gl_Position = projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
    fragmentShader:`
      uniform float seconds; uniform vec3 loss; varying vec2 q; varying vec3 light; varying float d;
      void main() {
        // No edge anywhere: the strip has faded out long before it ends.
        float e = exp(-q.x*q.x*4.5)*(1.-q.x*q.x), own = light.r*37., streak = .80+.12*sin(q.x*6.+seconds*.13+own)+.08*sin(q.x*15.-seconds*.09+own*2.);
        streak *= .72+.28*sin(q.y*7.+own*3.+seconds*.10)*sin(q.y*16.-own+q.x*2.);
        gl_FragColor = vec4(light*e*streak*exp(-q.y*1.5)*smoothstep(0.,.05,q.y)*(1.-smoothstep(.55,1.,q.y))*smoothstep(1.,6.,d)*exp(-loss*d),1.);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return { mesh, seconds, power };
}
