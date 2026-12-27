import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { optics, water } from './water-optics.mjs';

export const ease = (lo,hi,t) => T.MathUtils.smoothstep(t,lo,hi);
export function sequence(seed) {
  let n = seed;
  return () => (n = Math.imul(n,1664525)+1013904223 >>> 0)/4294967296;
}

/**
 * What drifts in the water: mostly dust that one hardly sees, a few flakes, now and then one close to the lens and out of focus. The sun and the
 * lamps light it. It fills a box that travels with the camera, and every grain has its place for every second, so that seeking changes nothing.
 */
export function marineSnow(scene,{extent=40,count=3200}={}) {
  const random = sequence(3023);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(Array.from({length:count*3},random),3));
  geometry.setAttribute('kind',new T.Float32BufferAttribute(Array.from({length:count*4},random),4));
  const lamps = Array.from({length:8},()=>new T.Vector4()), lampLight = Array.from({length:8},()=>new T.Color(0));
  const uniforms = {water:{value:water},seconds:{value:0},extent:{value:Math.min(extent,26)},lens:{value:new T.Vector2(1,0)},height:{value:1080},sun:{value:new T.Color(0)},lamps:{value:lamps},lampLight:{value:lampLight}};
  const material = new T.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      ${optics}
      attribute vec4 kind;
      uniform float seconds,extent,height;
      uniform vec2 lens;
      uniform vec3 sun,lampLight[8]; uniform vec4 lamps[8];
      varying vec3 light; varying vec4 form;
      void main(){
        // The whole water drifts along. Within it every grain sinks and turns at its own pace.
        vec3 p=position*extent;
        p+=vec3(.045,-.004-.018*kind.x,.02)*seconds;
        p+=.11*vec3(sin(seconds*.21+kind.y*40.),.5*sin(seconds*.16+kind.z*40.),cos(seconds*.18+kind.w*40.));
        p=mod(p-cameraPosition+extent*.5,extent)-extent*.5;
        float metres=length(p);
        p+=cameraPosition;
        vec4 v=viewMatrix*vec4(p,1.);
        float z=max(-v.z,.02);
        gl_Position=projectionMatrix*v;
        float size=.0011+.0021*kind.x*kind.x+.010*pow(kind.y,24.);
        float seen=size*projectionMatrix[1][1]*height*.5/z;
        // Out of focus the same light fills a larger disc.
        float disc=2.*height*min(lens.y*abs(1.-lens.x/z),.036), wide=sqrt(seen*seen+disc*disc), drawn=max(wide,1.6);
        gl_PointSize=min(drawn*1.15,140.);
        vec3 way=normalize(p-cameraPosition);
        float ahead=dot(way,water.toSun);
        light=water.here>.5?sun*sunInWater(p)*(.12+.5*pow(.5+.5*ahead,5.)):vec3(0.);
        for (int i=0;i<8;i++) {
          vec3 d=lamps[i].xyz-p; float d2=dot(d,d)+.05;
          light+=lampLight[i]*(1./d2)*exp(-lampTakes()*sqrt(d2))*(.25+.75*pow(.5+.5*dot(way,d)/sqrt(d2),4.));
        }
        light+=water.here>.5?between(water.surface-p.y,vec3(0.,1.,0.),60.)*.8:vec3(.02);
        light*=exp(-water.clear*metres)*(seen*seen)/(drawn*drawn)*(.35+.9*kind.z)*smoothstep(.12,.5,z)*(1.-smoothstep(.38,.5,metres/extent));
        form=vec4(kind.zw*6.28318,disc/wide,0.);
      }`,
    fragmentShader:`
      varying vec3 light; varying vec4 form;
      void main(){
        vec2 p=(gl_PointCoord-.5)*2.3; float c=cos(form.x), s=sin(form.x);
        vec2 q=mat2(c,s,-s,c)*p; q.y*=1.+1.1*fract(form.y*7.)*(1.-form.z);
        float r=mix(length(q),length(p),form.z);
        // A grain in focus is a soft speck, one out of focus an even disc.
        float a=mix(1.-smoothstep(.1,1.05,r),(1.-smoothstep(.86,1.02,r))*(.75+.25*r*r),form.z);
        gl_FragColor=vec4(light*a*1.7,1.);
      }`,
  });
  const snow = new T.Points(geometry,material);
  snow.frustumCulled=false;
  snow.renderOrder=5;
  const lit=[], at=new T.Vector3();
  snow.onBeforeRender=(renderer,inScene,camera)=>{
    const {focus=1,aperture=0}=camera.userData, key=inScene.userData.sun;
    uniforms.lens.value.set(focus,aperture*.0375/focus**.75);
    uniforms.height.value=renderer.getRenderTarget()?.height??1080;
    uniforms.sun.value.set(0);
    if(key) uniforms.sun.value.copy(key.color).multiplyScalar(key.intensity);
    lit.length=0;
    inScene.traverseVisible(light=>{ if(light.isPointLight&&light.intensity>0) lit.push([light.intensity/(1+light.getWorldPosition(at).distanceToSquared(camera.position)),light]); });
    lit.sort((a,b)=>b[0]-a[0]);
    for(let i=0;i<8;i++){
      const light=lit[i]?.[1];
      lampLight[i].set(0);
      if(!light) continue;
      light.getWorldPosition(at); lamps[i].set(at.x,at.y,at.z,0);
      lampLight[i].copy(light.color).multiplyScalar(light.intensity*.35);
    }
    material.uniformsNeedUpdate=true;
  };
  scene.add(snow);
  return seconds=>{uniforms.seconds.value=seconds};
}

/** Soft falloff around a small practical lamp. */
export function halo(color,size,strength=1) {
  const glow = new T.Sprite(new T.SpriteMaterial({
    color:new T.Color(color).multiplyScalar(strength), map:lamp(), blending:T.AdditiveBlending, depthWrite:false, transparent:true,
  }));
  glow.scale.setScalar(size);
  return glow;
}
let falloff;
function lamp(){
  if (falloff) return falloff;
  const width=128, pixels=new Uint8Array(width*width*4);
  for(let i=0; i<width*width; i++){
    const d=Math.hypot(i%width-63.5,Math.floor(i/width)-63.5)/64;
    pixels.set([255,255,255,Math.round(255*Math.max(0,1-d)**3/(1+35*d*d))],i*4);
  }
  falloff=new T.DataTexture(pixels,width,width);
  falloff.magFilter=T.LinearFilter;
  falloff.needsUpdate=true;
  return falloff;
}
