import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { optics, water } from './water-optics.mjs';
import { opticsSize } from './light-fineness.mjs';
import { engrave } from './surface-detail.mjs';

export const ease = (lo,hi,t) => T.MathUtils.smoothstep(t,lo,hi);
export function sequence(seed) {
  let n = seed;
  return () => (n = Math.imul(n,1664525)+1013904223 >>> 0)/4294967296;
}

// A sparse, cold light beyond the lit snow. The same plankton drifts past
// the houses and the detector. Only the far water glows, behind the action.
export function plankton(parent) {
  const random = sequence(853), count = 15800, volume = new T.BufferGeometry();
  const positions = new Float32Array(count*3), kinds = new Float32Array(count*2);
  for (let i=0; i<count; i++) {
    for (let j=0; j<3; j++) positions[3*i+j] = 216*random();
    kinds[2*i] = random();
    kinds[2*i+1] = random()**5;
  }
  volume.setAttribute('position',new T.BufferAttribute(positions,3));
  volume.setAttribute('kind',new T.BufferAttribute(kinds,2));
  const seconds = {value:0}, power = {value:0}, screen = {value:1080};
  const material = new T.ShaderMaterial({
    uniforms:{seconds,power,screen}, transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      uniform float seconds,power,screen;
      attribute vec2 kind;
      varying vec3 glow;
      ${engrave('varying float spin;')}
      void main() {
        float phase=kind.x*77.+seconds*(.51+kind.y*.17);
        ${engrave('spin=6.28*kind.x+seconds*.12*kind.y;')}
        vec3 p=position+vec3(.09*seconds+.46*sin(phase*.43),.22*cos(phase*.66)-seconds*.038,.43*sin(phase*.38));
        vec3 way=mod(p-cameraPosition+108.,216.)-108.;
        float d=length(way);
        float fade=smoothstep(29.,54.,d)*(1.-smoothstep(84.,108.,d));
        vec4 eye=viewMatrix*vec4(cameraPosition+way,1.);
        gl_Position=projectionMatrix*eye;
        // Most are just visible. A few larger colonies breathe slowly in the current.
        float size=(4.7+8.4*kind.y)*screen/1080.;
        gl_PointSize=max(3.,size);
        float current=.55+.45*sin(p.y*.20+.066*p.x+2.*sin(.042*p.z));
        float energy=(.29+2.05*kind.y)*(.22+.78*current)*(.75+.25*cos(phase));
        vec3 colour=kind.x>.83 ? vec3(1.,.55,.15) : mix(vec3(.10,.48,1.),vec3(.37,.94,1.),kind.x);
        glow=colour*energy*power*fade*min(1.,size*size/9.);
      }`,
    fragmentShader:`
      varying vec3 glow;
      ${engrave('varying float spin;')}
      void main() {
        vec2 q=gl_PointCoord-.5;
        float r=dot(q,q);
        float light=exp(-84.*r)+.066*exp(-17.*r);
        ${engrave(`
        // A pair of light organs in larger colonies, inside a common halo.
        vec2 offset=.062*vec2(cos(spin),sin(spin));
        float pair=exp(-151.*dot(q-offset,q-offset))+exp(-151.*dot(q+offset,q+offset));
        light=mix(light,.86*pair+.074*exp(-17.*r),1.-smoothstep(.072,.19,fwidth(q.x)));
        `)}
        gl_FragColor=vec4(glow*light,1.);
      }`
  });
  const field = new T.Points(volume,material);
  field.frustumCulled = false;
  field.userData.throwsShadow = false;
  field.onBeforeRender = renderer => { screen.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height; };
  parent.add(field);
  return (time, light) => {
    field.visible = light > .001;
    seconds.value = time;
    power.value = light;
  };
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
        light=water.here>.5?sun*sunInWater(p)*(.12+.5*pow(clamp(.5+.5*ahead,0.,1.),5.)):vec3(0.);
        for (int i=0;i<8;i++) {
          vec3 d=lamps[i].xyz-p; float d2=dot(d,d)+.05;
          light+=lampLight[i]*(1./d2)*exp(-lampTakes()*sqrt(d2))*(.25+.75*pow(clamp(.5+.5*dot(way,d)/sqrt(d2),0.,1.),4.));
        }
        light+=water.here>.5?between(water.surface-p.y,vec3(0.,1.,0.),60.)*.8:vec3(.02);
        light*=exp(-water.clear*metres)*(seen*seen)/(drawn*drawn)*(.35+.9*kind.z)*smoothstep(.12,.5,z)*(1.-smoothstep(.38,.5,metres/extent));
        // A point sprite disappears as soon as its centre leaves the frame.
        // A large, defocused flake can cross a corner in a single frame.
        // Ease it out over its own footprint, in the pixel units of this lens.
        vec2 gap=1.-abs(gl_Position.xy)/z;
        float aspect=projectionMatrix[1][1]/projectionMatrix[0][0];
        float edge=.5*height*min(gap.x*aspect,gap.y);
        light*=smoothstep(.5*gl_PointSize,2.*gl_PointSize,edge);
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
        ${engrave(`
        float sharp=(1.-form.z)*(1.-smoothstep(.15,.56,fwidth(r)));
        float husk=exp(-abs(r-.54)*13.);
        float ribs=cos(18.*q.y+form.y+5.*q.x*q.x);
        a*=1.+sharp*(.31*husk+.17*ribs-.065);
        `)}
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
  const width=opticsSize(128,512), pixels=new Uint8Array(width*width*4);
  for(let i=0; i<width*width; i++){
    const d=Math.hypot(i%width+.5-width/2,Math.floor(i/width)+.5-width/2)/(width/2);
    pixels.set([255,255,255,Math.round(255*Math.max(0,1-d)**3/(1+35*d*d))],i*4);
  }
  falloff=new T.DataTexture(pixels,width,width);
  falloff.magFilter=T.LinearFilter;
  falloff.needsUpdate=true;
  return falloff;
}
