// The hall, the mirror and the view into the heavy layer all use the
// same skinned vertices and the same local height of the boundary.
import * as T from '/three/three.module.js';
import {patched} from '/js/reef-surface.mjs';
import {currents} from './film-halocline.mjs';
import {currentMap,pressureField} from './film-brine-current.mjs';
import {surface} from './film-shore.mjs';
import {ring,threshold} from './film-ring-flight.mjs';
import {fade} from './film-architect-camera.mjs';

const signedHeight=`
  ${currents}
  ${pressureField}
  float relativeHeight(vec3 p){
    float h=p.y-${surface};
    if(abs(h)>.55)return h;
    return h-(crossingWave(p.xz).x+liftAt(fieldAt(p.xz)))*(1.-smoothstep(.32,.55,abs(h)));
  }`;

// The reflected camera already accounts for mean level. A point actually
// touching the surface must project to the same pixel in all three passes.
const atSkin=`
  vec4 brinePoint=vec4(transformed,1.);
  #ifdef USE_INSTANCING
    brinePoint=instanceMatrix*brinePoint;
  #endif
  vec3 wetPoint=(modelMatrix*brinePoint).xyz;
  // After the lens breaks through, the body still straddles the sheet.
  // Measure the same moving surface in hall coordinates down to the tail.
  if(brinePass==3 && trailingLight>0.)wetPoint=(toHall*vec4(wetPoint,1.)).xyz;
  brineHeight=brinePass==3 && trailingLight==0.?2.:relativeHeight(wetPoint);
  // A common projection through the water keeps the pattern anchored
  // across the body, wings, instanced swimmers and their reflections.
  causticAt=wetPoint.xz+wetPoint.y*vec2(.46,-.32);
  if(brinePass==1 || brinePass==2){
    float level=wetPoint.y-brineHeight;
    if(brinePass==1){
      wetPoint.y-=2.*(level-${surface});
    }else{
      vec3 toEye=cameraPosition-wetPoint;
      toEye.y=max(.001,cameraPosition.y-level);
      float c=normalize(toEye).y;
      float index=1.394/1.337;
      wetPoint.y=level+brineHeight*mix(c/sqrt(index*index-1.+c*c),1.,follow);
    }
    gl_Position=projectionMatrix*viewMatrix*vec4(wetPoint,1.);
  }`;

// Mirror alpha measures clearance. The wet image stores premultiplied
// transmission, so filtering a thin hand against the background stays clean.
const immersed=`
  float nearLayer=1.-smoothstep(.05,1.52,abs(brineHeight));
  if(brinePass==3)nearLayer*=trailingLight;
  vec2 striae=texture2D(brineVeil,causticAt*.17+brineTime*vec2(.013,-.019)).rg-.5;
  if(nearLayer>0.){
    float bend=striae.r+.57*striae.g;
    float line=exp(-198.*bend*bend);
    float seam=1.-smoothstep(.005,.12,abs(brineHeight));
    if(brinePass==3)seam*=trailingLight*(1.42+.62*line);
    float graze=.26;
    #ifdef STANDARD
      graze+=.74*pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),2.);
    #endif
    gl_FragColor.rgb*=1.+nearLayer*(.58*line-.064);
    gl_FragColor.rgb+=vec3(.094,.33,.48)*graze*(nearLayer*(.14+.49*line)+seam*(.51+.54*line));
  }
  if(brinePass==1){
    gl_FragColor.a=smoothstep(0.,1.8,brineHeight);
  }else if(brinePass==2){
    float depth=max(0.,-brineHeight)*(1.-.92*follow);
    vec3 transmittance=exp(-depth*vec3(2.92,1.96,1.52));
    float suspended=1.-transmittance.r;
    vec3 fill=vec3(.026,.117,.19)*suspended;
    gl_FragColor=vec4(gl_FragColor.rgb*transmittance+fill*transmittance.b,transmittance.b);
  }`;

function dressSkin(material,uniforms){
  patched(material,'Architects through brine',{
    uniforms,declare:'uniform int brinePass; uniform float follow,trailingLight; varying float brineHeight; varying vec2 causticAt;\n',
    fragmentDeclare:'uniform sampler2D brineVeil; uniform float brineTime;\n',
    vertexDeclare:'uniform mat4 toHall;\n'+signedHeight+'\n',
    vertex:{project_vertex:atSkin},
    fragment:{
      clipping_planes_fragment:`
        if(brinePass==1 && brineHeight<0.)discard;
        if(brinePass==2 && brineHeight>.045)discard;`,
      fog_fragment:immersed
    }
  });
  material.needsUpdate=true;
}

function dimOrgans(material,uniforms){
  // These little transparent meshes have their own shader. A glint must
  // never shine back from a tail which is already below the interface.
  Object.assign(material.uniforms,uniforms);
  material.vertexShader='uniform int brinePass;\n'+signedHeight+material.vertexShader.replace(
    'gl_Position = projectionMatrix*seen;',
    `gl_Position = projectionMatrix*seen;
     if(brinePass!=3)glow *= smoothstep(-.02,.12,relativeHeight((at*vec4(seat.at,1.)).xyz));`);
  material.needsUpdate=true;
}

const transmittedLayer=27;

export function passage({scene,camera,bank},renderer){
  const {pool,mirror}=bank;
  const field=currentMap(), pass={value:0}, active={value:false};
  const lens=camera.clone(),clear=new T.Color();
  const width=Math.round(.8*mirror.target.width);
  const wet=new T.WebGLRenderTarget(width,Math.round(width*9/16),{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  });
  const ids=new Set(),bodies=[],glints=new Map();
  const {brineTime,crossings,spring,flux}=pool.material.uniforms;
  const follow={value:0};
  const uniforms={toHall:{value:new T.Matrix4()},trailingLight:{value:0},
    brineTime,crossings,spring,flux,follow,brineVeil:pool.material.uniforms.waves,brineField:{value:field.texture},brinePass:pass};
  scene.traverse(part=>{
    const material=part.material;
    // The mirror stores distance in alpha. Additive light sprites must
    // contribute only RGB, even in the transparent corners of each quad.
    if(material?.blending===T.AdditiveBlending){
      const {blending,blendSrc,blendDst,blendSrcAlpha,blendDstAlpha}=material;
      glints.set(material,{blending,blendSrc,blendDst,blendSrcAlpha,blendDstAlpha});
    }
    if(!part.isMesh)return;
    if(material.userData?.faction==='architects'||part.userData.instrument){
      part.layers.enable(transmittedLayer);
      // The case travels in its wearer's wake, with the same refraction.
      if(!part.userData.instrument)bodies.push(part);
      if(!ids.has(material))dressSkin(material,uniforms);
    }else if(part.name==='lamps' && material.isShaderMaterial){
      if(!ids.has(material))dimOrgans(material,uniforms);
    }else return;
    ids.add(material);
  });
  const film=pool.material;
  film.defines.BRINE_PASSAGE=1;
  film.depthWrite=true;
  Object.assign(film.uniforms,{brineField:uniforms.brineField,wetBody:{value:wet.texture},
    wetProject:{value:new T.Matrix4()},wetActive:active,
    destination:{value:null},immersion:{value:0},
    approach:{value:new T.Vector4(threshold[0],threshold[2],0,0)}});
  film.needsUpdate=true;
  mirror.target.texture.generateMipmaps=true;
  mirror.target.texture.minFilter=T.LinearMipmapLinearFilter;
  // The reflection target was allocated for the initial, stationary probe.
  mirror.target.dispose();

  function through(){
    const target=renderer.getRenderTarget(),background=scene.background;
    const alpha=renderer.getClearAlpha(), shadows=renderer.shadowMap.autoUpdate;
    renderer.getClearColor(clear);
    scene.traverse(o=>{if(o.isLight)o.layers.enable(transmittedLayer);});
    lens.copy(camera,false);
    lens.layers.set(transmittedLayer);
    try{
      // Reuse the shadow maps just rendered for the same pose in the mirror.
      renderer.shadowMap.autoUpdate=false;
      scene.background=null;
      renderer.setClearColor(0,0);
      renderer.setRenderTarget(wet);
      renderer.clear();
      pass.value=2;
      renderer.render(scene,lens);
    }finally{
      scene.background=background;
      renderer.setClearColor(clear,alpha);
      renderer.setRenderTarget(target);
      renderer.shadowMap.autoUpdate=shadows;
    }
  }
  function draw(entering,time){
    follow.value=fade(ring.enter-.56,ring.enter+.68,time);
    film.uniforms.wetProject.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    scene.updateMatrixWorld(true);
    const gate=film.uniforms.approach.value;
    gate.z=bank.cast.figure.root.position.y-surface;
    gate.w=fade(ring.beat-2.94,ring.beat-1.45,time);
    field.update(bodies,scene.userData.sun.position);
    try{
      pass.value=1;
      try{
        for(const material of glints.keys()){
          material.blending=T.CustomBlending;
          material.blendSrc=material.premultipliedAlpha?T.OneFactor:T.SrcAlphaFactor;
          material.blendDst=T.OneFactor;
          material.blendSrcAlpha=T.ZeroFactor;
          material.blendDstAlpha=T.OneFactor;
        }
        mirror.draw(camera,[pool,bank.rim]);
      }finally{
        for(const [material,blend] of glints)Object.assign(material,blend);
      }
      active.value=entering;
      if(active.value)through();
    }finally{pass.value=0;}
  }
  function inSea(time,channel){
    pass.value=3;
    uniforms.trailingLight.value=1-fade(ring.beat+.46,ring.clear,time);
    if(time<ring.clear)uniforms.toHall.value.copy(channel.matrix).invert();
  }
  return {draw,inSea,dispose(){field.texture.dispose();wet.dispose();}};
}
