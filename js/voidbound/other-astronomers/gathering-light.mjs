// The light of the lantern in the water at the blue hour. It leaves between the ribs of the lantern and between everybody who hangs around it,
// so that every body throws a long shadow through the haze. All bodies are drawn once, small, into a map of what the lamp sees in each direction.
import { opticsSize } from './light-fineness.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import {optics,water} from './water.mjs';

const mapWidth=768, mapHeight=256, highest=1.0;       // the map ends one radian above and below the lamp

export function balconyLights(){
  const banks=new T.Group();
  for(const [x,y,z,hue,power] of [
    [-25,13,2,[.065,.63,1],3190],
    [27,9,4,[1,.29,.084],2810],
  ]){
    const light=new T.PointLight(new T.Color(...hue),power,40);
    light.position.set(x,y,z);
    light.userData.noHaze=light.userData.noMirror=true;
    banks.add(light);
  }
  banks.visible=false;
  return banks;
}

const shadeVertex=`
  attribute vec3 at; attribute vec3 wing; attribute float size;
  varying vec2 on; varying float metres,spread;
  void main(){
    metres=length(at);
    vec3 way=at/metres;
    float around=atan(way.x,way.z), up=asin(way.y);
    // The wings are twice as wide as the body is long; their direction as the lamp sees it.
    vec3 right=normalize(vec3(way.z,0.,-way.x)), above=cross(way,right);
    vec2 span=vec2(dot(wing,right),dot(wing,above));
    float open=length(span);
    spread=smoothstep(.02,.16,open);
    span=open>.001?span/open:vec2(1.,0.);
    // Edge-on the cast shadow is round, so its direction may turn
    // through the line of sight without flipping the silhouette.
    vec2 extent=mix(vec2(.69),vec2(.45+1.05*open,.95),spread)*size;
    vec2 p=span*position.x*extent.x+vec2(-span.y,span.x)*position.y*extent.y;
    on=position.xy;
    gl_Position=vec4((around+p.x/metres/max(.4,cos(up)))/3.14159265,(up+p.y/metres)/${highest.toFixed(1)},0.,1.);
  }`;
const shadeFragment=`
  varying vec2 on; varying float metres,spread;
  void main(){
    float r=abs(on.x)*(.72+.28*abs(on.x))+on.y*on.y*(1.+1.6*abs(on.x));
    r=mix(dot(on,on),r,spread);
    // Towards the edge of a body its shadow begins later, which makes it soft.
    gl_FragColor=vec4(metres+1.3*smoothstep(.55,1.,r)+(r>1.?90.:0.),0.,0.,1.);
  }`;

const marchShader=`
  ${optics}
  varying vec2 at;
  uniform sampler2D shade;
  uniform vec3 eye, gold;
  uniform vec3 east,west,cool,copper;
  uniform mat4 toWorld;
  uniform vec4 lensOf;
  float leaves(vec3 way){
    // Out of the panes, not through the caps; twelve ribs cut it into twelve sheets.
    float up=abs(way.y), ribs=abs(sin(atan(way.x,way.z)*6.));
    return (1.-smoothstep(.40,.62,up))*(.08+.92*smoothstep(.16,.50,ribs));
  }
  // Integrate a fan of rays through the slits of each balcony. Closest
  // approach to its axis gives both the spread and the falloff in water.
  float curtain(vec3 source,vec3 direction,vec3 ray){
    vec3 beam=normalize(direction);
    vec3 across=normalize(cross(beam,ray));
    vec3 rel=eye-source;
    float along=dot(cross(rel,ray),across)/max(.01,length(cross(beam,ray)));
    float width=1.96+.32*max(along,0.);
    float side=dot(rel,across)/width;
    float ribs=.55+.25*cos(9.*side)+.14*cos(23.*side-1.1)+.06*cos(59.*side);
    return exp(-side*side*1.15)*exp(-.092*max(0.,along))*smoothstep(-3.,2.,along)
      *(.47+.76*ribs)*(1.-smoothstep(12.,30.,along));
  }
  // A few metres from the lamp the water has taken the red out of its light, and what still hangs there is teal.
  void main(){
    vec3 way=normalize(mat3(toWorld)*vec3((at*2.-1.)*lensOf.xy+lensOf.zw,-1.));
    float closest=max(0.,-dot(eye,way)), sum=0., jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec3 light=vec3(0.);
    // Steps crowd together where the way passes the lantern.
    float before=2.;
    for(int i=0;i<STEPS;i++){
      float x=(float(i)+1.)/float(STEPS)*2.-1., next=max(2.,closest+sign(x)*x*x*(x<0.?closest:34.));
      float t=mix(before,next,jitter);
      vec3 p=eye+way*t;
      float r=length(p);
      vec3 d=p/r;
      if(r>7.6&&abs(d.y)<.8){
        float body=texture2D(shade,vec2(atan(d.x,d.z)/6.2831853+.5,.5+.5*asin(d.y)/${highest.toFixed(1)})).r;
        float free=1.-smoothstep(-.3,.5,r-body);
        float forward=.45+.9*pow(max(dot(d,-way),0.),3.);
        light+=(next-before)*leaves(d)*free*forward/(r*r+9.)
          *exp(-max(r-8.,0.)*vec3(.185,.085,.035))*mix(vec3(1.),vec3(.35,1.15,2.6),smoothstep(9.,24.,r))*exp(-water.clear.g*t*.6);
      }
      before=next;
    }
    vec3 sideLight=.22*cool*curtain(west,vec3(16.,-9.6,4.),way)
      +.155*copper*curtain(east,vec3(-17.,-5.1,2.),way);
    gl_FragColor=vec4(light*gold+sideLight,1.);
  }`;

export function lanternShafts(scene,many,banks){
  const map=new T.WebGLRenderTarget(opticsSize(mapWidth,mapWidth*2),opticsSize(mapHeight,mapHeight*2),{type:T.HalfFloatType,depthBuffer:false,wrapS:T.RepeatWrapping});
  const target=new T.WebGLRenderTarget(opticsSize(640,1280),opticsSize(360,720),{type:T.HalfFloatType,depthBuffer:false});
  const plane=new T.PlaneGeometry(2,2), camera=new T.OrthographicCamera(-1,1,1,-1,0,1), stage=new T.Scene();
  const bodies=new T.InstancedBufferGeometry();
  bodies.setIndex(plane.index);
  bodies.setAttribute('position',plane.attributes.position);
  const at=new T.InstancedBufferAttribute(new Float32Array(3*many),3), wing=new T.InstancedBufferAttribute(new Float32Array(3*many),3), size=new T.InstancedBufferAttribute(new Float32Array(many),1);
  bodies.setAttribute('at',at);bodies.setAttribute('wing',wing);bodies.setAttribute('size',size);
  const shades=new T.Mesh(bodies,new T.ShaderMaterial({vertexShader:shadeVertex,fragmentShader:shadeFragment,depthTest:false,depthWrite:false,side:T.DoubleSide,
    blending:T.CustomBlending,blendEquation:T.MinEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor}));
  shades.frustumCulled=false;
  stage.add(shades);
  const whole='varying vec2 at; void main(){at=uv; gl_Position=vec4(position.xy,0.,1.);}';
  const uniforms={water:{value:water},shade:{value:map.texture},eye:{value:new T.Vector3()},gold:{value:new T.Color(1.12,.48,.085).multiplyScalar(3.1)},toWorld:{value:new T.Matrix4()},lensOf:{value:new T.Vector4()}};
  const [west,east]=banks.children;
  Object.assign(uniforms,{west:{value:west.position},east:{value:east.position},cool:{value:west.color},copper:{value:east.color}});
  const march=new T.Mesh(plane,new T.ShaderMaterial({defines:{STEPS:36},uniforms,vertexShader:whole,fragmentShader:marchShader,depthTest:false,depthWrite:false}));
  march.frustumCulled=false;
  // Drawn over the water and the lantern but under the bodies: whoever hangs before the light stays dark.
  const mesh=new T.Mesh(plane,new T.ShaderMaterial({uniforms:{light:{value:target.texture}},vertexShader:whole,blending:T.AdditiveBlending,depthTest:false,depthWrite:false,
    fragmentShader:`varying vec2 at; uniform sampler2D light;
      void main(){
        // Four neighbours smooth out the grain of the march, whatever the size of the small picture is.
        vec2 o=1.25/vec2(textureSize(light,0));
        gl_FragColor=vec4((texture2D(light,at+o*vec2(.5,1.)).rgb+texture2D(light,at+o*vec2(-1.,.5)).rgb+texture2D(light,at+o*vec2(-.5,-1.)).rgb+texture2D(light,at+o*vec2(1.,-.5)).rgb)*.25,1.);
      }`}));
  mesh.frustumCulled=false;
  mesh.renderOrder=901;
  const clear=new T.Color(), far=new T.Color(200,0,0);
  mesh.onBeforeRender=(renderer,_,view)=>{
    const before=renderer.getRenderTarget(), alpha=renderer.getClearAlpha(), lens=view.projectionMatrix.elements;
    renderer.getClearColor(clear);
    uniforms.lensOf.value.set(1/lens[0],1/lens[5],lens[8]/lens[0],lens[9]/lens[5]);
    uniforms.toWorld.value.copy(view.matrixWorld);
    uniforms.eye.value.setFromMatrixPosition(view.matrixWorld);
    renderer.setRenderTarget(map);
    renderer.setClearColor(far,1);
    renderer.clear();
    renderer.render(stage,camera);
    renderer.setRenderTarget(target);
    renderer.render(march,camera);
    renderer.setClearColor(clear,alpha);
    renderer.setRenderTarget(before);
  };
  scene.add(mesh);
  const side=new T.Vector3();
  return {mesh,
    refine(fineness){
      const steps=[14,22,36][fineness];
      if(march.material.defines.STEPS===steps) return;
      march.material.defines.STEPS=steps;march.material.needsUpdate=true;
      target.setSize([320,480,opticsSize(640,1280)][fineness],[180,270,opticsSize(360,720)][fineness]);
    },
    place(k,where,turn,large){
      at.setXYZ(k,where.x,where.y,where.z);
      side.set(1,0,0).applyQuaternion(turn);
      wing.setXYZ(k,side.x,side.y,side.z);
      size.setX(k,large);
    },
    placed(count){
      bodies.instanceCount=count;
      at.needsUpdate=wing.needsUpdate=size.needsUpdate=true;
    }};
}
