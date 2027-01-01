// Both sides of a crossing are live lenses. A bank of cloud and the moving
// waterline determine which parts of each lens can be seen during the overlap.
import * as T from '/three/three.module.js';
import {waterGrain} from './film-bay-grain.mjs';
import {transmitted,waterIndex} from './film-bay-optics.mjs';
import {reefLevel} from './film-paradise-path.mjs';
import {picture} from '/js/assets.mjs';

// Descend through moving cloud, then look through the wave from above.
// Refract the live 3D reef in the camera's direction of travel. Its geometry
// is already present under the reflective film before the lens goes under.
const diveThrough=`
  uniform mat3 direction,intoPort;
  uniform vec3 airSun;
  uniform vec3 station;
  uniform float opening;
  // Air is entrained along the outside of the housing on entry. Each
  // pocket displaces the real reef image behind it, then rises out of frame.
  vec4 airPockets(vec2 q,float density,float stream,float elapsed){
    vec2 u=(q-vec2(.093*elapsed,elapsed*(.39+.029*stream)))*density/(1.+elapsed*1.96);
    vec2 seed=patchOffset(floor(u)+vec2(73.,stream));
    // Keep placement independent of survival, so a sparse stream of
    // bubbles cannot reveal the cell rows or clip at their boundaries.
    vec2 jitter=patchOffset(floor(u)+vec2(stream,29.));
    float r=.047+.128*seed.x*seed.x;
    vec2 d=fract(u)-.5-(1.-2.44*r)*(jitter-.5);
    d.y*=1.+.38*seed.y;
    d/=r;
    float span=length(d);
    float fringe=1.-smoothstep(.61,1.21,span);
    float life=smoothstep(.61,.94,seed.y)*smoothstep(.216,.74,abs(q.x)+.5*abs(q.y));
    float densityAt=fringe*life;
    float rim=smoothstep(.48,.91,span);
    float light=exp(-4.8*dot(d-vec2(-.18,.57),d-vec2(-.18,.57)))+.58*rim;
    return vec4(d*densityAt,densityAt,densityAt*light);
  }
  // Resolve the coarse colour of the coral before individual ridges in
  // the sand. The footprint of the refracting wavelets shrinks on approach.
  vec3 seaBed(vec2 tap,float column){
    vec3 centre=texture2D(last,tap).rgb;
    float blur=1.-smoothstep(.24,.86,column);
    if(blur==0.)return centre;
    vec2 radius=vec2(.5625,1.)*.023*blur;
    vec3 light=centre;
    for(int i=0;i<8;i++){
      float a=float(i)*2.39996;
      vec2 offset=radius*sqrt((float(i)+.5)/8.)*vec2(cos(a),sin(a));
      light+=texture2D(last,tap+offset).rgb;
    }
    return mix(centre,light/9.,blur);
  }
  vec4 enterWater(vec2 uv,vec2 q){
    vec3 eye=normalize(direction*vec3(q*opening,-1.));
    float h=.5*(station.y+length(vec2(station.y,.064)));
    float depth=max(.065,-eye.y);
    vec2 planePoint=station.xz+(h/depth)*eye.xz;
    vec2 flow=vec2(-.032,.027)*phase;
    vec3 tide=surfaceGrain(waves,planePoint*.054+flow);
    vec3 cap=surfaceGrain(waves,planePoint.yx*.29+.052*tide.yx-flow*.57);
    float pitch=.037*sin(.53*planePoint.y-.72*planePoint.x+phase)
               +.026*sin(1.77*planePoint.x+1.05*planePoint.y-3.9*phase);
    float ripples=1.-.55*smoothstep(.51,.75,phase);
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
    // At contact the projected patch of sea collapses to a point.
    // Keep the finite width of the glass for the film rolling over it.
    vec3 sheet=surfaceGrain(waves,station.xz*.18+q*vec2(.19,.036)+flow);
    float crossing=-station.y-.93*q.y+.21*tide.r+.12*sheet.x+.033*sin(8.1*q.x+phase);
    float submerged=smoothstep(-.54,.58,crossing);
    float wet=1.-submerged;
    float film=exp(-abs(crossing)*5.5)*(1.-smoothstep(.76,.98,phase));
    // The port is focused through the flat interface. Account for its
    // magnification while wet, then release that compensation over the
    // depth of the housing. The fast passing meniscus only bends ripples.
    vec3 ray=intoPort*transmitted;
    vec2 observed=ray.xy/max(.01,-ray.z)/opening/vec2(1.77778,1.);
    float column=${reefLevel}/(${reefLevel}+h*eta);
    float compensation=column*(1.-smoothstep(.46,.79,phase));
    vec2 bent=observed*eta+.5-uv;
    vec2 shift=bent*compensation*wet;
    shift+=film*(.021*sheet.xy+.019*tide.yx+vec2(.0,-.012));
    vec2 tap=clamp(uv+shift,.0,1.);
    float airTime=max(.0,phase-.59);
    float uptake=submerged*smoothstep(.59,.701,phase)*(1.-smoothstep(.742,.966,phase));
    vec4 bubbles=airPockets(q,9.1,7.,airTime)+airPockets(q,22.7,19.,airTime);
    bubbles*=uptake;
    vec3 bottom=seaBed(tap+.021*bubbles.xy,column);
    bottom*=1.-.31*bubbles.z;
    bottom+=vec3(.41,.69,.75)*(.63*bubbles.w+.14*length(bubbles.xy));
    // A patch of bright sky behind the last cloud breaks up into
    // little mirrors well before the solar disc reaches the frame.
    float overhead=max(.0,sky.y);
    vec3 reflection=mix(vec3(.073,.31,.415),vec3(.59,.81,.87),overhead);
    vec3 highLight=normalize(airSun+vec3(.0,.91,.0));
    float veil=pow(max(.0,dot(sky,highLight)),17.);
    reflection+=vec3(2.4,3.1,3.3)*veil*(1.-smoothstep(.45,.63,phase));
    // The disc resolves into individual glints on the shorter ripples.
    vec2 rippleUV=planePoint*vec2(2.73,3.14)+.62*cap.xy;
    vec2 rip=surfaceGrain(waves,rippleUV+flow).xy;
    vec3 facet=normalize(normal+vec3(.24*rip.x,0.,.24*rip.y));
    float sparkle=clamp(dot(reflect(eye,facet),airSun),.0,1.);
    // The short waves fall out of focus at the glass. Spread their
    // glints over a wider cone before a single facet can fill the lens.
    float glints=mix(.56*pow(gleam,54.),49.*pow(sparkle,3601.),smoothstep(.04,.56,h));
    reflection+=vec3(1.,.765,.41)*(.67*pow(gleam,44.)+.82*pow(gleam,194.)+glints);
    // Reflections resolve before the sand. Let the same projected
    // coral banks shade the distant turquoise shallows.
    float clear=smoothstep(.27,.92,column);
    vec3 sea=vec3(.013,.162,.232)*(.94+.57*tide.b+min(.96,3.*column)*.72*bottom.g);
    float sheen=pow(gleam,5.)*(.81+.84*tide.y+.52*cap.x);
    sea+=vec3(.182,.248,.215)*sheen;
    vec3 water=mix(bottom*vec3(.71,.91,.954),vec3(.014,.182,.221),.202+.24*(1.-depth));
    water=mix(sea,water,clear);
    water=mix(water,reflection,fresnel);
    vec3 colour=mix(bottom,water,wet);
    colour+=vec3(.024,.045,.061)*film*max(.0,.46+1.88*sheet.b);
    colour+=vec3(.068,.115,.127)*pow(film,6.)*(.62+sheet.y);
    // No tint on the final submerged frame.
    return vec4(colour,1.);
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
  const direction={value:new T.Matrix3()},station={value:new T.Vector3()},opening={value:1};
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
        if(phase<=0.){
          gl_FragColor=vec4(texture2D(last,uv).rgb,1.);
          return;
        }
        // One advancing, rippling lip carries the light and the distortion.
        // Keeping them on the same front prevents a separate advance ring.
        vec2 curl=texture2D(waves,q*.31+vec2(.15,.67)+vec2(.022,-.038)*phase).rg-.5;
        // Project onto the plane of the actual ring. As the lip sweeps
        // over the lens it rolls out of perspective at the near edge.
        vec3 ray=direction*vec3(q*opening,-1.);
        vec2 point=station.xz+ray.xz*station.y/max(.05,-ray.y);
        float over=smoothstep(.32,.96,phase);
        float radius=mix(min(1.48,length(point)*.22),length(q),over);
        float front=1.12*phase-radius+passing*(.17*curl.x+.12*curl.y);
        float width=mix(.013,.052,passing);
        float incoming=smoothstep(-width,width,front);
        float lip=(1.-smoothstep(.73,1.,phase))*exp(-abs(front+.36*width)/width);
        vec2 tap=clamp(uv+(.022*curl-.026*q)*lip,0.,1.);
        vec3 hall=texture2D(last,tap).rgb;
        hall+=vec3(.081,.30,.39)*lip*(.69+curl.y);
        gl_FragColor=vec4(hall,1.-incoming);
      }`
  }));
  front.name='Crossing the surface';
  front.frustumCulled=false;
  const clear=()=>front.removeFromParent();
  function project(view,buffer){
    const before=renderer.getRenderTarget();
    try{
      renderer.setRenderTarget(buffer);
      renderer.clear();
      renderer.render(view.scene,view.camera);
    }finally{renderer.setRenderTarget(before);}
  }
  function blend(left,right,factor,sunRay,threshold){
    project(left,target);
    phase.value=factor;
    rising.value=sunRay?1:0;
    if(sunRay){
      project(right,glass);
      projection.copy(sunRay).multiplyScalar(1000).add(right.camera.position).project(right.camera);
      solarImage.value.set(.5+.5*projection.x,.5+.5*projection.y);
    }else{
      const {camera}=left;
      direction.value.setFromMatrix4(camera.matrixWorld);
      opening.value=2/camera.projectionMatrix.elements[5];
      station.value.fromArray(threshold).negate().add(camera.position);
    }
    front.renderOrder=9999;
    right.scene.add(front);
  }
  function dive(space,reef,factor){
    project(reef,target);
    phase.value=factor;
    space.belowClouds(front,factor);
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
    station.value.copy(camera.position);
    station.value.y-=reefLevel;
    opening.value=2/camera.projectionMatrix.elements[5];
  }
  // On the departure set the small refraction buffer is free for the
  // actual view through the gate before the main camera crosses it.
  function through(view){
    project(view,glass);
    return glass.texture;
  }
  return {blend,dive,through,clear,dispose(){
    clear();
    glass.dispose();target.dispose();front.geometry.dispose();front.material.dispose();
  }};
}
