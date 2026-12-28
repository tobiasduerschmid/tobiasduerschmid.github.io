// The moment in which the lens itself comes out of the sea: foam rushes past it, for a few pictures there is nothing else, and then the water runs off the glass.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { wholeScreen } from './cosmos-fog.mjs';
import { cameraAt, heightAt } from './launch-path.mjs';
import { engrave } from './surface-detail.mjs';

/** The second in which the lens passes the surface. */
export const crossing = (() => {
  let low = 5, high = 8;
  for (let i = 0; i < 40; i++) { const t = (low + high)/2; if (heightAt(t) + cameraAt(t).eye[1] < 0) low = t; else high = t; }
  return high;
})();

export function createCrossing(ripples) {
  const uniforms = { since:{ value:0 }, ripples:{ value:ripples } };
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    glslVersion:T.GLSL3, uniforms, vertexShader:wholeScreen, depthTest:false, depthWrite:false, transparent:true,
    blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    fragmentShader:`
      in vec2 at; out vec4 color; uniform float since; uniform sampler2D ripples;
      void main(){
        vec2 p=(at-.5)*vec2(1.7778,1.); float s=since;
        // Everything streams down past a lens that rises. The nearer it is, the more it is drawn out.
        vec2 q=p*vec2(1.,.34)+vec2(0.,s*2.6); vec3 a=texture(ripples,q*.42).xyz, b=texture(ripples,q*1.15+.37).xyz, c=texture(ripples,q*vec2(3.1,2.2)+.71).xyz;
        float foam=a.z*.5+b.z*.32+c.z*.22, amount=s<0.?smoothstep(-.12,-.012,s):1.-smoothstep(.0,.15,s);
        // Afterwards the glass gets clear from above, and threads of water run down behind.
        float run=texture(ripples,vec2(p.x*1.3,p.y*.10+s*.34)).z*.6+texture(ripples,vec2(p.x*4.1,p.y*.16+s*.5)).z*.4;
        float left_=s>0.?(1.-smoothstep(.10,.62,s))*smoothstep(.50,.80,run+.25*(1.-at.y)-s*.35):0.;
        float a_=max(smoothstep(1.02-1.05*amount,1.22-1.05*amount,foam+.25*amount),left_*.30);
        float bright=.35+.75*foam+.25*(c.x-.5), side=smoothstep(.6,-.6,p.x);
        vec3 light=mix(vec3(.01,.05,.09),mix(vec3(.20,.34,.40),vec3(1.15,.66,.24),side),bright*bright*1.2);
        light=mix(light,vec3(.16,.26,.27)+vec3(.75,.48,.22)*side*smoothstep(.55,.9,run),step(amount,.001));
        ${engrave(`
          // Droplets cling to the drawing-out water. Larger ones slip first.
          for(int i=0;i<2;i++){
            float scale=24.+float(i)*47.;
            vec2 q=p*scale;
            q.y+=max(s,0.)*max(s,0.)*scale*(.94-.41*float(i));
            vec2 k=floor(q);
            vec3 seed=fract(k.xyx*vec3(.1031,.1030,.0973));
            seed+=dot(seed,seed.yzx+33.33);
            vec3 roll=fract((seed.xxy+seed.yzz)*seed.zyx);
            vec2 bead=fract(q)-.5-(roll.xy-.5)*.66;
            bead.y/=1.+s*roll.z;
            float r=length(bead)/(.045+.105*fract(roll.z*113.)), pixel=max(fwidth(r),.07);
            float mask=smoothstep(.67,.92,roll.z)*smoothstep(.02,.085,s)*(1.-smoothstep(.23,.65,s));
            mask*=smoothstep(.29,.69,run)*(1.-smoothstep(.65,1.6,pixel));
            mask*=1.-smoothstep(1.-pixel,1.+pixel,r);
            float edge=smoothstep(.56,.96,r)*smoothstep(-.13,.16,bead.y-bead.x);
            light=mix(light,mix(vec3(.13,.25,.29),vec3(1.,.68,.33),edge),mask);
            a_=max(a_,mask*(.17+.29*edge));
          }
        `)}
        color=vec4(light*a_*.72,a_);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 50;
  return { mesh, update(seconds) { uniforms.since.value = seconds - crossing; mesh.visible = Math.abs(uniforms.since.value - .25) < .45; } };
}
