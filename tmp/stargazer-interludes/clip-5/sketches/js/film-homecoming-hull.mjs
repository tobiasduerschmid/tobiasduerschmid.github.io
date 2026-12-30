// Original Clip 4 plating, boundary rolls and shutter materials on the
// actual high-detail flight model. Only a single lounge port is powered.
import * as T from '/three/three.module.js';
import {masterTexture,picture} from '/js/assets.mjs';
import {painted,shipLight} from '/js/ship.mjs';
import {shipGrain,relief} from './film-ship-finish.mjs';
import {vec} from './film-forms.mjs';

function shadow(renderer,hull,sun,fine){
  const center=vec(818,54,0);
  const lamp=new T.OrthographicCamera();
  lamp.position.copy(center).addScaledVector(sun,1570);
  lamp.lookAt(center);
  lamp.updateMatrixWorld();
  const gate=new T.Box3();
  for(const x of [-24,1663])for(const y of [-99,208])for(const z of [-143,142]){
    gate.expandByPoint(vec(x,y,z).applyMatrix4(lamp.matrixWorldInverse));
  }
  Object.assign(lamp,{left:gate.min.x,right:gate.max.x,bottom:gate.min.y,top:gate.max.y,
    near:-gate.max.z-1,far:-gate.min.z+1});
  lamp.updateProjectionMatrix();
  const width=Math.min(renderer.capabilities.maxTextureSize,fine?4096:2048);
  const height=Math.ceil(width*(gate.max.y-gate.min.y)/(gate.max.x-gate.min.x));
  const target=new T.WebGLRenderTarget(width,height,{format:T.RedFormat});
  const depth=target.depthTexture=new T.DepthTexture(width,height,T.FloatType);
  depth.compareFunction=T.LessEqualCompare;
  depth.minFilter=depth.magFilter=T.LinearFilter;
  const mask=new T.MeshBasicMaterial({side:T.DoubleSide,colorWrite:false});
  const old=renderer.getRenderTarget();
  const rig=new T.Scene();
  for(const {geometry} of hull)rig.add(new T.Mesh(geometry,mask));
  try{
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(rig,lamp);
  }finally{
    renderer.setRenderTarget(old);
    mask.dispose();
  }
  const matrix=new T.Matrix4().makeTranslation(.5,.5,.5).scale(vec(.5,.5,.5))
    .multiply(lamp.projectionMatrix).multiply(lamp.matrixWorldInverse);
  return {matrix,target,depth};
}

const vertex=`
  attribute vec2 work;
  varying vec3 place;
  varying vec2 flatPlace;
  centroid varying vec4 mark;
  ${painted('centroid varying float visibleSky;')}
  void main(){
    place=(modelMatrix*vec4(position,1.)).xyz;
    flatPlace=uv;
    mark=vec4(work.y,0.,0.,work.x);
    ${painted('visibleSky=work.x;')}
    gl_Position=projectionMatrix*viewMatrix*vec4(place,1.);
  }
`;

function exposure(archive){
  const coating='coat(s,uv*4.8,place,.89);';
  const body=archive.shader.replace(coating,painted(coating))
    .replace('vec3 eye=normalize(cameraPosition-place);',`
      vec3 eye=normalize(cameraPosition-place);
      vec3 port=viewFromCabin*(place-portCentre);
      // The cabin liner lies almost a metre behind the pane. Its return
      // flares to clear both camera paths and the table beyond the sill.
      vec2 reveal=port.z>.5?vec2(2.,.84):vec2(.947,.411);
      vec2 corner=max(abs(port.xy)-reveal,0.);
      if(abs(port.z)<1.03&&dot(corner,corner)<.205*.205)discard;
      // From the oblique approach the same line of sight reaches deeper
      // plating. Clear the cabin behind the rounded aperture along that ray.
      if(port.z>.5 && port.z<8.){
        vec3 lens=viewFromCabin*(cameraPosition-portCentre);
        if(lens.z<0.){
          vec2 pane=mix(lens.xy,port.xy,lens.z/(lens.z-port.z));
          vec2 rim=max(abs(pane)-vec2(.947,.411),0.);
          if(dot(rim,rim)<.205*.205)discard;
        }
      }
    `)
    .replace('lamps+=vec3(.11,.071,.038)', 'lamps+=vec3(.003,.002,.001)')
    .replace('gl_FragColor=vec4(lit(s,place,eye,sun)*reflectance+glow*lampPower,1.);',`
      float stepOut=length(port*vec3(.69,1.,1.));
      float sizeOnHull=max(length(dx),length(dy));
      float macro=(1.-smoothstep(.045,.21,sizeOnHull))*(1.-smoothstep(16.,74.,stepOut));
      vec3 oxide=texture2D(witness,p*.463).rgb;
      vec3 toolingMap=texture2D(witness,p*.126+.611).rgb;
      float track=dot(p,vec2(3.2,747.))+toolingMap.r*2.;
      float brush=striation(track);
      float heat=(oxide.r-.5)*.69+(toolingMap.r-.5)*.43;
      float scratch=toolingMap.b*1.2+oxide.b;
      float depth=.00132*(oxide.g-.5)+.002*heat-.002*scratch+.00036*brush;
      s.normal=tooling(s.normal,place,macro*depth);
      s.rough=clamp(s.rough+macro*(.37*heat+.18*scratch+.062*brush),.136,.96);
      s.colour*=1.+macro*(.76*heat+.49*scratch+.19*(oxide.g-.5));
      float broad=texture2D(witness,p*.0183).r-.5;
      s.colour*=1.+.463*broad;
      s.rough+=.074*broad;
      float seal=1.-smoothstep(.0,.348,max(.0,max(abs(port.x)-3.47,abs(port.y)-1.083)));
      float below=smoothstep(-.31,.01,port.z);
      s.open*=1.-.63*seal*below;
      float bare=smoothstep(.02,.29,abs(port.y))*(1.-smoothstep(1.71,3.,abs(port.y)));
      float band=exp(-abs(port.x)*.39-abs(port.y)*.83);
      float shutterShade=1.-.81*seal*below;
      s.colour*=shutterShade;
      s.colour*=1.-.54*bare*macro*(1.-band);

      vec3 light=lit(s,place,eye,sun)*reflectance+glow*lampPower;
      float edgeLight=pow(max(0.,dot(s.normal,normalize(vec3(-.28,.86,.18)))),3.);
      light+=edgeLight*s.open*(.49+.47*s.colour)*vec3(.096,.092,.106);
      // A sub-pixel sun glint on an unpowered mast must stay below the
      // lamp's core even when it falls entirely inside one sample.
      float peak=max(light.r,max(light.g,light.b));
      light*=inversesqrt(1.+peak*peak*5.);
      light+=vec3(.61,.21,.036)*max(.16,dot(n,cabinNormal))*exp2(-stepOut*1.54)*shutterShade;
      gl_FragColor=vec4(light,1.);
    `);
  return `
    varying vec3 place;
    varying vec2 flatPlace;
    centroid varying vec4 mark;
    ${shipLight}
    ${relief}
    uniform sampler2D witness;
    uniform float lampPower;
    uniform vec3 portCentre,cabinNormal;
    uniform mat3 viewFromCabin;
    ${body}
  `;
}

export async function hull(tools,ship,sun,lounge){
  const {renderer}=tools,{about,meshes}=ship;
  async function stock(name){
    const tile='ship-'+name+'-';
    return Promise.all([picture(tile+'colour',{color:true}),picture(tile+'form'),picture(tile+'finish')]);
  }
  const [plates,works,brass,coating,witness]=await Promise.all([
    stock('plates'),stock('works'),stock('bronze'),masterTexture('hull-enamel'),shipGrain()
  ]);
  const uniforms={
    witness,colour:plates[0],form:plates[1],finish:plates[2],machinery:works[0],workForm:works[1],
    workFinish:works[2],brasswork:brass[0],brassForm:brass[1],brassFinish:brass[2],coating,
    portCentre:lounge.anchor,cabinNormal:lounge.normal,
    viewFromCabin:new T.Matrix3().setFromMatrix4(lounge.frame).transpose(),
    portal:new T.Vector4(...about.portal),lampPower:0,detail:2,sunWay:sun,
    sunLight:new T.Color(11.3,5.2,1.68),
    skyLight:new T.Color(.083,.139,.258),groundLight:new T.Color(.007,.017,.036)
  };
  const map=shadow(renderer,meshes,sun,tools.capture||tools.fineness===2);
  uniforms.shipShadow=map.depth;
  uniforms.shipFromLight=map.matrix;
  const body=new T.ShaderMaterial({
    side:T.DoubleSide,vertexShader:vertex,fragmentShader:exposure(about),
    uniforms:Object.fromEntries(Object.entries(uniforms).map(([name,value])=>[name,{value}]))
  });
  const surfaces=new Map([['Hull',body]]);
  const stockMap={plates:plates[0],works:works[0],bronze:brass[0],deck:works[0]};
  for(const {finish} of meshes){
    if(surfaces.has(finish))continue;
    const glass=finish==='glass'||finish==='lamp';
    surfaces.set(finish,new T.MeshStandardMaterial({
      map:stockMap[finish]??null,color:glass?0x15213c:0x9fadb9,roughness:glass?.39:.465,
      metalness:glass?.65:.54,side:T.DoubleSide
    }));
  }
  const root=new T.Group();
  root.name='Stargazer';
  for(const {name,finish,geometry} of meshes){
    const part=new T.Mesh(geometry,surfaces.get(finish));
    part.name=name;
    root.add(part);
  }
  return {root,dispose(){map.target.dispose();}};
}
