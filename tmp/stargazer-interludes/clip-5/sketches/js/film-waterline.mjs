// A star and a wing follow the same law of reflection. A ripple can move
// the star a long way across the water, but barely moves a touching wing.
import * as T from '/three/three.module.js';
import {patched} from '/js/reef-surface.mjs';
import {reflectCamera} from '/js/voidbound/film-reflection.mjs';
import {seaMotion} from '/js/voidbound/film-swell.mjs';
import {waterIndex} from './film-bay-optics.mjs';

// Invert the horizontal change since the baked pose once. The extra lift
// is local to each animal and uses the same clock as the displaced mesh.
export const waterline = /* glsl */`
  #define MEAN_SEA_LEVEL
  ${seaMotion}
  float aboveSea(vec3 point){
    if(abs(point.y)>.18)return point.y;
    vec2 slope;
    float crest;
    vec3 p=vec3(point.x,0.,point.z);
    vec3 atRest=orbitAt(p,0.,0.,slope,crest);
    vec3 now=orbit(p,0.,slope,crest);
    vec2 base=p.xz+atRest.xz-now.xz;
    float level=orbit(vec3(base.x,0.,base.y),0.,slope,crest).y-dot(base,base)/84000.;
    return point.y-level*(1.-smoothstep(.12,.18,abs(point.y)));
  }
`;

// Project both halves of the actual posed mesh. The apparent depth is
// real depth times tan(thetaWet)/tan(thetaAir), from Snell's law.
// Below water the apparent surface stays continuous at grazing angles.
const project = /* glsl */`
  vec3 skinPoint=(modelMatrix*vec4(transformed,1.)).xyz;
  airHeight=aboveSea(skinPoint);
  if(abs(skinPoint.y)<.18)airHeight-=localLift(skinPoint.xz,tideTime);
  if(waterPass!=0){
    vec3 virtualPoint=skinPoint;
    float level=skinPoint.y-airHeight;
    if(waterPass>0){
      // The reflected eye is already below mean level.
      virtualPoint.y-=2.*level;
    }else{
      float eyeHeight=max(.001,cameraPosition.y-level);
      vec2 range=cameraPosition.xz-skinPoint.xz;
      float c=eyeHeight*inversesqrt(dot(range,range)+eyeHeight*eyeHeight);
      virtualPoint.y=level+airHeight*c/sqrt(${waterIndex**2-1}+c*c);
    }
    gl_Position=projectionMatrix*viewMatrix*vec4(virtualPoint,1.);
  }
`;
const attenuation = /* glsl */`
  if(waterPass<0){
    float depth=max(0.,-airHeight);
    // Premultiply the transmitted colour so even a narrow fin filters
    // cleanly against clear texels. Red disappears first in the blue water.
    vec3 extinction=exp(-depth*vec3(6.8,4.35,3.37));
    gl_FragColor.rgb*=extinction*vec3(.73,.86,.94);
    gl_FragColor.a*=extinction.b;
  }
`;

function attach(material,{ocean,visitor,waterPass}){
  const trains=ocean.defines.TRAINS;
  patched(material,'waterline '+visitor.root.name+' '+trains,{
    uniforms:{...ocean.uniforms,...visitor.uniforms,waterPass},
    declare:'uniform int waterPass; varying float airHeight;\n',
    vertexDeclare:'#define TRAINS '+trains+'\n'+waterline+(visitor.wake.skinLift??visitor.wake.lift)+'\n',
    vertex:{project_vertex:project},
    fragment:{
      clipping_planes_fragment:'if(float(waterPass)*airHeight<0.) discard;',
      opaque_fragment:attenuation
    }
  });
}

// The two lenses see only this set's actors and lights. Leave the normal
// camera, other sets and their materials on their original layers.
const reflected=26, submerged=27, overscan=1.13;
function selectActors(spec){
  const materials=new Set();
  spec.visitor.root.traverse(part=>{
    if(!part.isMesh)return;
    part.layers.enable(reflected);
    if(!spec.visitor.skin(part))return;
    part.layers.enable(submerged);
    materials.add(part.material);
  });
  for(const material of materials)attach(material,spec);
}

function image(width){
  return new T.WebGLRenderTarget(width,Math.round(width*9/16),{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  });
}

export function waterViews({renderer,scene,camera},spec,width){
  const waterPass={value:0}, inFrame={value:false}, nearFocal={value:new T.Vector2()};
  selectActors({...spec,waterPass});
  const silver=image(width), blue=image(Math.round(width*.8));
  const mirror=camera.clone(), through=camera.clone(), clear=new T.Color();
  function draw(target,lens,pass){
    waterPass.value=pass;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene,lens);
  }
  function update(){
    inFrame.value=spec.visitor.root.visible;
    if(!inFrame.value)return;
    scene.traverse(part=>{
      if(!part.isLight)return;
      part.layers.enable(reflected);
      part.layers.enable(submerged);
    });
    const matrix=camera.projectionMatrix.elements;
    nearFocal.value.set(matrix[0],matrix[5]).divideScalar(overscan);
    reflectCamera(camera,mirror,overscan);
    mirror.layers.set(reflected);
    through.copy(camera,false);
    through.projectionMatrix.copy(mirror.projectionMatrix);
    through.projectionMatrixInverse.copy(mirror.projectionMatrixInverse);
    through.layers.set(submerged);
    const before=renderer.getRenderTarget(),background=scene.background;
    const alpha=renderer.getClearAlpha();
    renderer.getClearColor(clear);
    try{
      scene.background=null;
      renderer.setClearColor(0,0);
      draw(silver,mirror,1);
      draw(blue,through,-1);
    }finally{
      waterPass.value=0;
      scene.background=background;
      renderer.setClearColor(clear,alpha);
      renderer.setRenderTarget(before);
    }
  }
  return {
    uniforms:{inFrame,nearFocal,reflectionView:{value:silver.texture},wetView:{value:blue.texture}},
    update,dispose(){silver.dispose();blue.dispose();}
  };
}

export const nearLight = /* glsl */`
  uniform bool inFrame;
  uniform sampler2D reflectionView,wetView;
  uniform vec2 nearFocal;
  vec2 projected(vec3 ray){
    vec3 sight=mat3(viewMatrix)*ray;
    return .5+.5*nearFocal*sight.xy/max(.001,-sight.z);
  }
  vec4 filteredView(sampler2D source,vec2 uv){
    vec2 inside=min(uv,1.-uv);
    float edge=smoothstep(.0,.008,min(inside.x,inside.y));
    float lod=mirrorLod(source,uv,0.);
    return textureLod(source,uv,lod)*edge;
  }
  void contactLight(inout vec3 medium,inout vec3 sky,vec3 point,vec3 v,vec3 n,float fresnel){
    if(!inFrame)return;
    vec3 eyeRay=point-cameraPosition;
    vec2 center=projected(eyeRay);
    // Alpha records the remaining blue light. Near the meniscus it
    // approaches one, so parallax vanishes right at the contact line.
    vec4 surface=textureLod(wetView,center,.63);
    float contact=smoothstep(.55,.98,surface.a);
    vec3 flatRay=refract(v,vec3(0.,1.,0.),1./${waterIndex});
    vec3 wet=refract(v,n,1./${waterIndex});
    vec2 bent=projected(eyeRay+.32*(wet-flatRay));
    vec4 body=filteredView(wetView,mix(bent,center,contact));
    float path=.34/max(.22,-v.y);
    vec3 reflected=reflect(v,n);
    vec2 uv=projected(eyeRay+vec3(reflected.x,-reflected.y,reflected.z)*path);
    uv=mix(uv,center,.91*contact);
    vec4 wing=filteredView(reflectionView,vec2(uv.x,1.-uv.y));
    float facing=smoothstep(-.05,.06,reflected.y);
    sky+=facing*(wing.rgb-sky*wing.a);
    float transmission=.69*(1.-fresnel);
    medium+=transmission*(body.rgb-medium*body.a);
    // A narrow curved film catches the cold sky along the wet edge.
    float rim=smoothstep(.84,.985,surface.a);
    medium+=vec3(.047,.153,.186)*rim*(.31+.69*smoothstep(-.03,.14,n.z));
  }
`;
