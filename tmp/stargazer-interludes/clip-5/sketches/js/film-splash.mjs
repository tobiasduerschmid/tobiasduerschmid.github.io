import * as T from '/three/three.module.js';
import {swell,seaMotion} from '/js/voidbound/film-swell.mjs';
import {crest} from './film-glider-wake.mjs';
import {contacts} from './film-glide-path.mjs';
import {droplets} from './film-glider-spray.mjs';
import {sphereGrain} from './film-bay-grain.mjs';

// The lower edge is submerged in the moving sea. Only the top edge
// flies freely. Between them the water thins into stretched filaments.
function foldedWater(geometry,meta,clock){
  const sea=swell({...meta,baked:false});
  const material=new T.ShaderMaterial({
    uniforms:{...sea.uniforms,...clock,tideTime:clock.elapsed,
      leaveSea:{value:new T.Vector3(...contacts[0])},returnSea:{value:new T.Vector3(...contacts[1])}
    },defines:sea.defines,
    side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    vertexShader:`
      ${seaMotion}
      ${crest}
      uniform float gravity;
      attribute vec3 velocity;
      attribute vec2 releaseMark;
      varying vec3 sheet,world;
      varying float film,age;
      void main(){
        age=max(.0,tideTime-releaseMark.x);
        float h=uv.y;
        vec3 lip=position+velocity*age;
        lip.y-=.5*gravity*age*age;
        vec2 foot=position.xz+velocity.xz*age*(.23+.77*h*h);
        vec2 slope;
        float high;
        // Recover the mesh's horizontal reference coordinates. The
        // stored wave heights are absolute, its lateral orbits relative.
        vec3 at=vec3(foot.x,0.,foot.y);
        vec3 shift=orbit(at,0.,slope,high);
        shift-=orbitAt(at,0.,0.,slope,high);
        at.xz-=shift.xz;
        float root=orbit(at,0.,slope,high).y+impact(foot,tideTime).x;
        float rise=max(.0,lip.y-root);
        world=vec3(foot.x,mix(root-.019,root+rise,1.-(1.-h)*(1.-h)),foot.y);
        float ripple=sin(31.*uv.x+5.72*h+releaseMark.y)+.47*sin(52.4*uv.x-7.2*h);
        world.xz+=vec2(.081,-.044)*ripple*rise*h*(1.-h)*4.;
        film=smoothstep(.008,.053,rise)*smoothstep(.0,.064,age)*(1.-smoothstep(.31,.69,age));
        sheet=vec3(uv,releaseMark.y);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:sphereGrain+`
      varying vec3 sheet,world;
      varying float film,age;
      void main(){
        vec3 n=normalize(cross(dFdx(world),dFdy(world)));
        vec3 eye=normalize(cameraPosition-world);
        if(film<=.001)discard;
        float h=sheet.y;
        float thread=seaNoise(sheet*vec3(37.,4.4,.73));
        float air=seaNoise(sheet*vec3(137.,25.,2.6)+thread*.89);
        float holes=smoothstep(.27,.59,age+.43*thread+.48*air+.088*h);
        float edge=1.-abs(dot(n,eye));
        float fresnel=.021+.979*pow(clamp(edge,.0,1.),5.);
        float ridge=smoothstep(.72,.97,h+.18*thread);
        float foam=smoothstep(.041,.36,air+.22*thread+.12*ridge);
        float west=clamp(dot(reflect(-eye,n),normalize(vec3(-.7,.28,-.54))),.0,1.);
        vec3 sky=mix(vec3(.085,.274,.405),vec3(.61,.804,1.27),fresnel);
        vec3 water=mix(vec3(.012,.091,.158),sky,.23+.57*ridge+.26*thread);
        water+=vec3(.27,.57,.76)*foam+vec3(.99,.645,.344)*pow(west,25.);
        water+=vec3(.061,.23,.33)*(.35+.65*foam)*(1.-h);
        float alpha=film*(1.-holes)*(.31+.46*ridge+.22*foam);
        gl_FragColor=vec4(water,alpha);
      }`
  });
  const veil=new T.Mesh(geometry,material);
  veil.name='Water peeling from the flanks';
  veil.frustumCulled=false;
  veil.renderOrder=42;
  return veil;
}

// Project a short exposure along each bead's own camera-space velocity.
// A resolved bead has a dark refracting core, a bright rim and two small
// sky highlights. Subpixel spray conserves coverage as the lens widens.
function beads(geometry,clock){
  const pixels={value:1080};
  const material=new T.ShaderMaterial({
    uniforms:{...clock,pixels},
    transparent:true,depthWrite:false,
    vertexShader:`
      uniform float elapsed,pixels,gravity;
      attribute vec3 emergence,velocity;
      attribute float lumens;
      varying vec2 axis;
      varying vec4 exposure;
      varying vec2 energy;
      void main(){
        float t=elapsed-emergence.x;
        float alive=smoothstep(.0,.035,t)*smoothstep(.0,.041,emergence.z-t);
        if(alive<=0.){gl_Position=vec4(2.,0.,0.,1.);gl_PointSize=1.;return;}
        vec3 drop=position+t*velocity;
        drop.y-=.5*gravity*t*t;
        vec4 v=modelViewMatrix*vec4(drop,1.);
        gl_Position=projectionMatrix*v;
        vec3 speed=mat3(modelViewMatrix)*(velocity-vec3(.0,gravity*t,.0));
        float distanceToEye=max(.07,-v.z);
        float scale=.5*pixels*projectionMatrix[1][1]/distanceToEye;
        vec2 trace=(speed.xy+v.xy*speed.z/distanceToEye)*scale/176.;
        float streak=length(trace);
        axis=streak>.0001?trace/streak:vec2(1.,0.);
        float radius=scale*emergence.y;
        float size=max(.633,radius);
        gl_PointSize=clamp(2.47*size+streak+1.,2.,48.);
        exposure=vec4(gl_PointSize*.5,.5*streak,size,alive*min(1.,radius/size)*
                      size/(size+.30*streak));
        energy=vec2(lumens,smoothstep(-.03,.36,drop.y));
      }`,
    fragmentShader:`
      varying vec2 axis,energy;
      varying vec4 exposure;
      void main(){
        vec2 e=vec2(2.,-2.)*(gl_PointCoord-.5)*exposure.x;
        float a=dot(e,axis);
        vec2 q=(e-axis*clamp(a,-exposure.y,exposure.y))/exposure.z;
        float r=length(q);
        if(r>1.24)discard;
        float rim=smoothstep(.42,1.,r);
        float flash=exp(-11.8*dot(q+vec2(.28,-.43),q+vec2(.28,-.43)));
        float caustic=exp(-13.*dot(q-vec2(.34,-.29),q-vec2(.34,-.29)));
        vec3 tint=mix(vec3(.115,.353,.534),vec3(.387,.516,.747),energy.y);
        vec3 glint=vec3(1.23,1.38,1.74)*flash+vec3(.99,.61,.28)*caustic;
        vec3 colour=tint*(.21+.88*rim)+energy.x*(.23*tint+1.48*glint);
        float mask=1.-smoothstep(.63,1.24,r);
        gl_FragColor=vec4(colour,mask*exposure.w*(.46+.32*rim+.22*flash));
      }`
  });
  const drops=new T.Points(geometry,material);
  const view=new T.Vector4();
  drops.name='Light in the glider’s wake';
  drops.frustumCulled=false;
  drops.renderOrder=43;
  drops.onBeforeRender=r=>{pixels.value=r.getCurrentViewport(view).w;};
  return drops;
}

export function spray(group,meta,root){
  const {geometry,sheets,gravity}=droplets(root,meta);
  const clock={elapsed:{value:0},gravity:{value:gravity}};
  const crown=foldedWater(sheets,meta,clock),drops=beads(geometry,clock);
  group.add(crown,drops);
  const marks=geometry.attributes.emergence;
  let first=Infinity,last=-Infinity;
  for(let i=0;i<marks.count;i++){
    first=Math.min(first,marks.getX(i));
    last=Math.max(last,marks.getX(i)+marks.getZ(i));
  }
  return t=>{
    clock.elapsed.value=t;
    drops.visible=t>=first&&t<=last;
    crown.visible=contacts.some(([,,hit])=>t>hit-.25&&t<hit+1.03);
  };
}
