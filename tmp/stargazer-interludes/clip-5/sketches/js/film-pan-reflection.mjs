// One shared reflection for the three co-planar receivers in the pressure lock.
import * as T from '/three/three.module.js';
import {reflectCamera,waterReflection} from '/js/voidbound/film-reflection.mjs';

export function reflectedBay({renderer,capture,fineness},{scene,camera},height){
  const lens=camera.clone(),scale=new T.Vector2();
  const width=capture?1536:[448,640,896][fineness??1];
  const target=new T.WebGLRenderTarget(width,width*9/16,{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  });
  const receivers=[];
  const plane=new T.Plane(new T.Vector3(0,1,0),-height);
  const angle=new T.Plane(),near=new T.Vector4(),far=new T.Vector4();
  // The virtual eye lies under the grating. Set its near plane at the water
  // so the reflection cannot see the underside of the spill pans.
  function projection(){
    reflectCamera(camera,lens,1.13);
    lens.matrixWorld.elements[13]+=height*2;
    lens.matrixWorldInverse.copy(lens.matrixWorld).invert();
    lens.position.setFromMatrixPosition(lens.matrixWorld);
    angle.copy(plane).applyMatrix4(lens.matrixWorldInverse);
    near.set(...angle.normal.toArray(),angle.constant);
    far.set(Math.sign(near.x),Math.sign(near.y),1,1).applyMatrix4(lens.projectionMatrixInverse);
    near.multiplyScalar(2/near.dot(far));
    const p=lens.projectionMatrix.elements;
    scale.set(p[0],p[5]);
    p[2]=near.x;p[6]=near.y;p[10]=near.z+1;p[14]=near.w;
    lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert();
  }
  function draw(){
    projection();
    const before=renderer.getRenderTarget();
    try{
      for(const mesh of receivers)mesh.visible=false;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene,lens);
    }finally{
      renderer.setRenderTarget(before);
      for(const mesh of receivers)mesh.visible=true;
    }
  }
  function shade(shader){
    shader.uniforms.lockView={value:target.texture};
    shader.uniforms.lockScale={value:scale};
    shader.fragmentShader=waterReflection+`
      uniform sampler2D lockView;
      uniform vec2 lockScale;
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 incoming=-normalize(vViewPosition);
      vec3 bounced=reflect(incoming,normal)*mat3(viewMatrix);
      vec2 where=mirrorUV(bounced,lockScale);
      float blurEdge=smoothstep(.46,.50,max(abs(where.x-.5),abs(where.y-.5)));
      float gloss=waterFresnel(-dot(incoming,normal),.0203,5.);
      float blur=mirrorLod(lockView,where,.29+.74*min(1.,length(slope)));
      vec3 image=textureLod(lockView,where,blur).rgb;
      float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
      vec3 bed=outgoingLight*(.61-.19*rim)/sqrt(1.+.16*peak);
      outgoingLight=mix(bed,image,.92*gloss*(1.-blurEdge));
      #include <opaque_fragment>`);
  }
  return {draw,shade,receivers,dispose:()=>target.dispose()};
}
