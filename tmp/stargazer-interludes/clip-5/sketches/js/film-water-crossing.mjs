// Both sides of a crossing are live lenses. A bank of cloud and the moving
// waterline determine which parts of each lens can be seen during the overlap.
import * as T from '/three/three.module.js';
import {waterGrain} from './film-bay-grain.mjs';
import {transmitted,waterIndex} from './film-bay-optics.mjs';
import {picture} from '/js/assets.mjs';

// Descend through moving cloud, then look through the wave from above.
// Refract the live 3D reef in the camera's direction of travel. Its geometry
// is already present under the reflective film before the lens goes under.
const diveThrough=`
  uniform mat3 direction,intoPort;
  uniform vec3 airSun;
  uniform vec2 station;
  uniform float opening;
  // Air is entrained along the outside of the housing on entry. Each
  // pocket displaces the real reef image behind it, then rises out of frame.
  vec4 airPockets(vec2 q,float density,float stream,float elapsed){
    vec2 u=(q-vec2(.093*elapsed,elapsed*(.39+.029*stream)))*density/(1.+elapsed*1.96);
    vec2 seed=patchOffset(floor(u)+vec2(73.,stream));
    vec2 d=fract(u)-.5-.53*(seed-.5);
    float r=.047+.128*seed.x*seed.x;
    d.y*=1.+.38*seed.y;
    d/=r;
    float span=length(d);
    float fringe=1.-smoothstep(.61,1.21,span);
    float life=smoothstep(.61,.94,seed.y)*smoothstep(.216,.74,abs(q.x)+.5*abs(q.y));
    float densityAt=fringe*life;
    float light=exp(-4.8*dot(d-vec2(-.18,.57),d-vec2(-.18,.57)));
    return vec4(d*densityAt,densityAt,densityAt*light);
  }
  vec4 enterWater(vec2 uv,vec2 q){
    vec3 eye=normalize(direction*vec3(q*opening,-1.));
    float h=.048+11.8*pow(max(.0,.59-phase),2.);
    float depth=max(.096,-eye.y);
    vec2 planePoint=station+(h/depth)*eye.xz;
    vec2 flow=vec2(-.032,.027)*phase;
    vec3 tide=surfaceGrain(waves,planePoint*.054+flow);
    vec3 cap=surfaceGrain(waves,planePoint.yx*.29+.052*tide.yx-flow*.57);
    float pitch=.037*sin(.53*planePoint.y-.72*planePoint.x+phase)
               +.026*sin(1.77*planePoint.x+1.05*planePoint.y-3.9*phase);
    float ripples=1.-.61*smoothstep(.32,.66,phase);
    vec3 normal=normalize(vec3((.236*tide.x+.073*cap.y+pitch)*ripples,
                               1.,(.191*tide.y+.083*cap.x-pitch)*ripples));
    float angle=clamp(dot(normal,-eye),.0,1.);
    vec3 sky=reflect(eye,normal);
    float gleam=clamp(dot(sky,airSun),.0,1.);
    // Unpolarised dielectric reflection and transmission at the same
    // interface, evaluated on each moving wave facet.
    float eta=${waterIndex};
    vec3 transmitted=refract(eye,normal,1./eta);
    float inner=max(.001,dot(-normal,transmitted));
    float s=(angle-eta*inner)/(angle+eta*inner);
    float p=(eta*angle-inner)/(eta*angle+inner);
    float fresnel=.5*(s*s+p*p);
    // One bank tears open. Its last strands have the same forward
    // expansion as the detail in the orbit camera.
    vec2 run=q*(.53-.41*phase)+vec2(.43,.054*phase+.312);
    vec3 bank=surfaceGrain(waves,run);
    vec3 fine=surfaceGrain(waves,1.97*run+.081*bank.rg);
    float fog=.21*bank.b+.12*fine.y;
    float arrival=smoothstep(.0,.425,phase-fog*sin(phase*3.14159265));
    float crossing=phase-.151*q.y+.053*bank.r+.019*fine.x;
    float submerged=smoothstep(.47,.69,crossing);
    float wet=1.-submerged;
    float film=exp(-abs(crossing-.576)*20.)*(1.-smoothstep(.72,.98,phase));
    // The port is focused through the flat interface. Account for its
    // magnification while wet, then release that compensation over the
    // depth of the housing. The fast passing meniscus only bends ripples.
    vec3 ray=intoPort*transmitted;
    vec2 observed=ray.xy/max(.01,-ray.z)/opening/vec2(1.77778,1.);
    float compensation=1.-smoothstep(.291,.705,phase);
    vec2 bent=observed*eta+.5-uv;
    vec2 shift=bent*min(wet,compensation);
    shift+=film*(.014*cap.xy+.019*tide.yx);
    vec2 tap=clamp(uv+shift,.0,1.);
    float airTime=max(.0,phase-.49);
    float uptake=smoothstep(.49,.631,phase)*(1.-smoothstep(.68,.957,phase));
    vec4 bubbles=airPockets(q,9.1,7.,airTime)+airPockets(q,22.7,19.,airTime);
    bubbles*=uptake;
    vec3 bottom=texture2D(last,clamp(tap+.021*bubbles.xy,.0,1.)).rgb;
    bottom*=1.-.31*bubbles.z;
    bottom+=vec3(.41,.69,.75)*(.47*bubbles.w+.14*length(bubbles.xy));
    vec3 reflection=mix(vec3(.073,.31,.415),vec3(.59,.81,.87),max(.0,sky.y));
    // The disc resolves into individual glints on the shorter ripples.
    vec2 rippleUV=planePoint*vec2(2.73,3.14)+.62*cap.xy;
    vec2 rip=surfaceGrain(waves,rippleUV+flow).xy;
    vec3 facet=normalize(normal+vec3(.24*rip.x,0.,.24*rip.y));
    float sparkle=clamp(dot(reflect(eye,facet),airSun),.0,1.);
    reflection+=vec3(1.,.765,.41)*(.67*pow(gleam,44.)+.82*pow(gleam,194.)
                                   +49.*pow(sparkle,3601.));
    vec3 water=mix(bottom*vec3(.71,.91,.954),vec3(.014,.182,.221),.202+.24*(1.-depth));
    water=mix(water,reflection,fresnel);
    vec3 colour=mix(bottom,water,wet);
    colour+=vec3(.094,.168,.19)*film*max(.0,.73+1.88*cap.b);
    // No tint on the final submerged frame.
    return vec4(colour,arrival);
  }
`;

// The top of the port clears first. All samples at a given horizontal
// position see the same wavy edge. Only the film of water close to it
// magnifies the reef. The last glint follows the actual sun in the sky.
const meniscus=`
  uniform vec2 solarImage;
  uniform sampler2D clearSide;

  // A thin residual film gathers on the outside of the port. Gravity
  // overcomes the pinned contact line at a different time for each bead.
  // The value is a surface slope and coverage, never a painted highlight.
  vec3 drain(vec2 q,float density,float layer){
    float u=(q.x+1.)*density+layer;
    vec2 seed=patchOffset(vec2(floor(u),layer));
    float release=.149+.60*seed.x;
    float elapsed=max(.0,phase-release);
    float r=(.081+.126*seed.y*seed.y)/density;
    float x=(fract(u)-.5-.261*(seed.y-.5))/density;
    float y=(.5-release)/.792-elapsed*(.066+2.74*elapsed);
    vec2 d=vec2(x+.27*r*sin(29.*elapsed+seed.x*11.),q.y-y)/r;
    d.y*=1.-smoothstep(.0,1.,d.y)*.38;
    float dist=length(d);
    float gather=smoothstep(.0,.078,elapsed)*(1.-smoothstep(.161,.354,elapsed));
    float coat=(1.-smoothstep(.27,1.27,dist))*gather;
    return vec3(d*coat,coat);
  }
  vec4 leaveWater(vec2 uv,vec2 q,float amount){
    vec2 run=vec2(.261*q.x+.068*phase,.41-.092*phase);
    vec3 surge=surfaceGrain(waves,run);
    vec3 ridge=surfaceGrain(waves,run*vec2(2.21,1.72)+.025*surge.rg);
    float roll=.041*sin(5.6*q.x+3.14*phase)+.018*sin(10.73*q.x-.92-2.7*phase);
    float waterline=.5+(.5-phase)/.792+amount*(roll+.033*surge.r+.009*ridge.g);
    float d=waterline-uv.y;
    float depth=.0103+.006*surge.b+.004*ridge.r;
    float film=amount*exp(-abs(d)/depth);
    float edge=smoothstep(-1.21*depth,1.23*depth,d);
    // The far bank bends down where a ridge lifts above the horizon.
    vec2 bend=vec2(.023*surge.x+.018*ridge.x,-.037+.052*ridge.y);
    vec2 tap=uv+bend*film;
    vec3 lagoon=texture2D(last,clamp(tap,0.,1.)).rgb;
    vec3 below=texture2D(last,clamp(uv+vec2(.007*surge.y,-.064)*film,0.,1.)).rgb;
    float foot=exp(-abs(d-.014)*89.)*amount;
    float gold=exp(-10.2*abs(solarImage.x-uv.x+.085*ridge.r));
    float sun=gold*exp(-1.95*abs(solarImage.y-waterline));
    float lip=exp(-abs(d+.002)*207.)*amount;
    vec3 water=mix(lagoon,below,.49*film);
    water*=vec3(1.)-vec3(.78,.69,.54)*foot;
    float lower=exp(-abs(d-.029+.009*ridge.r)*123.)*amount;
    water+=vec3(.017,.097,.143)*lower*(1.+.66*ridge.b);
    water+=vec3(.236,.572,.65)*film*(.13+.091*surge.b);
    water+=vec3(1.,.592,.215)*(.19+2.19*sun)*lip*(1.+.77*ridge.b);
    float spill=exp(-5.9*max(.0,d))*amount;
    water+=vec3(.61,.225,.03)*spill*(.06+.62*sun);
    // Tight reflections and the enlarged, inverted sky inside a bead use
    // this very frame of the dry lens. Colour rides with the setting sun.
    vec3 wet=drain(q,9.37,5.)+.77*drain(q,17.71,12.);
    float trail=smoothstep(.019,.042,-d)*(1.-smoothstep(.72,.999,phase));
    float opacity=clamp(wet.z*trail,.0,1.);
    if(opacity>.0){
      vec2 move=wet.xy*vec2(-.113,-.214);
      vec2 sampleAt=clamp(uv+move,vec2(.002),vec2(.998));
      vec3 bent=texture2D(clearSide,sampleAt).rgb;
      float caustic=exp(-94.*dot(sampleAt-solarImage,sampleAt-solarImage));
      float rim=clamp(length(wet.xy)*2.16,.0,1.);
      bent*=.88-.28*rim;
      bent+=vec3(1.,.72,.42)*(.057+.72*caustic)*rim;
      water=bent;
      edge=.52*opacity;
    }
    return vec4(water,edge);
  }
`;

export async function waterCrossing({renderer,capture,fineness=2}) {
  const width=capture?.width??[768,1280,1920][fineness];
  const texture=await picture('listeners-ripples');
  const target=new T.WebGLRenderTarget(width,width*9/16,{type:T.HalfFloatType});
  // Refraction by the film on the port is deliberately out of focus.
  // A smaller target is enough. It is only filled while leaving the bay.
  const glassWidth=Math.min(768,width);
  const glass=new T.WebGLRenderTarget(glassWidth,glassWidth*9/16,{type:T.HalfFloatType});
  const phase={value:0},rising={value:0},solarImage={value:new T.Vector2()};
  const projection=new T.Vector3();
  const intoPort={value:new T.Matrix3()},airSun={value:new T.Vector3()};
  const optic=new T.Vector3(),chief=new T.Vector3();
  const align=new T.Quaternion(),port=new T.Matrix4();
  const direction={value:new T.Matrix3()},station={value:new T.Vector2()},opening={value:1};
  const front=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{last:{value:target.texture},clearSide:{value:glass.texture},waves:{value:texture},phase,rising,solarImage,direction,station,opening,intoPort,airSun},
    transparent:true,depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec2 fromLens;
      void main(){fromLens=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 fromLens;
      uniform sampler2D last,waves;
      uniform float phase,rising;
      ${waterGrain}
      ${meniscus}
      ${diveThrough}
      void main(){
        vec2 uv=fromLens;
        vec2 q=(uv-.5)*vec2(1.77778,1.);
        float passing=sin(3.14159265*phase);
        if(rising<-.5){
          gl_FragColor=enterWater(uv,q);
          return;
        }
        if(rising>.5){
          gl_FragColor=leaveWater(uv,q,passing);
          return;
        }
        vec3 curl=texture2D(waves,q*.16+vec2(.15,.67)+vec2(.028,-.14)*phase).rgb-.5;
        vec3 veil=texture2D(waves,q*.36+.051*curl.xy+vec2(.72,.17)-.014*phase).rgb-.5;
        float y=uv.y-.5+passing*(.107*curl.x+.081*veil.r+.037*sin(12.4*q.x));
        float altitude=phase-.5-.234*y;
        float incoming=smoothstep(-.51,.51,altitude);
        vec2 bend=(curl.xy+.21*veil.xy)*.052*passing;
        vec3 c=texture2D(last,clamp(uv+bend,0.,1.)).rgb;
        float film=exp(-abs(altitude)*5.)*passing;
        vec3 frost=vec3(.39,.71,.763);
        c=mix(c,frost,.63*film*(.77+.21*curl.b));
        gl_FragColor=vec4(c,1.-incoming);
      }`
  }));
  front.name='Crossing the surface';
  front.renderOrder=9999;
  front.frustumCulled=false;
  const clear=()=>front.removeFromParent();
  function blend(left,right,factor,sunRay){
    const before=renderer.getRenderTarget();
    try{
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(left.scene,left.camera);
      if(sunRay){
        renderer.setRenderTarget(glass);
        renderer.clear();
        renderer.render(right.scene,right.camera);
      }
    }finally{renderer.setRenderTarget(before);}
    phase.value=factor;
    rising.value=sunRay?1:0;
    if(sunRay){
      projection.copy(sunRay).multiplyScalar(1000).add(right.camera.position).project(right.camera);
      solarImage.value.set(.5+.5*projection.x,.5+.5*projection.y);
    }
    right.scene.add(front);
  }
  function dive(space,reef,factor){
    blend(reef,space,factor,false);
    rising.value=-1;
    const camera=reef.camera;
    direction.value.setFromMatrix4(camera.matrixWorld);
    airSun.value.copy(reef.light.air);
    // The channel camera is aimed down the refracted chief ray. Remove
    // its mean bend once, keeping the differential bending across the lens.
    camera.getWorldDirection(optic);
    transmitted(optic,chief);
    port.makeRotationFromQuaternion(align.setFromUnitVectors(chief,optic));
    intoPort.value.setFromMatrix4(port.premultiply(camera.matrixWorldInverse));
    station.value.set(camera.position.x,camera.position.z);
    opening.value=2/camera.projectionMatrix.elements[5];
  }
  return {blend,dive,clear,dispose(){
    clear();
    glass.dispose();target.dispose();front.geometry.dispose();front.material.dispose();
  }};
}
