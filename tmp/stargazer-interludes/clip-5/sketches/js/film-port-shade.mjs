// Orthographic depth of the assembled shutter. One pass at load gives the
// recessed controls, the seals and every bolt their actual contact shadows.
import * as T from '/three/three.module.js';

// Two orthographic views share a depth texture and a single setup pass.
// The lower 768 rows face the glazing. The other 512 look onto the sloped
// walk from starboard.py. No vertices cross the gap between the two skins.
const atlas=`
  vec3 projectFitting(vec3 p) {
    if(p.y< -1.55){
      float relief=p.y+(.0039592*p.x-.2043835*p.z+1.94895372)/.9788829;
      return vec3(.5+p.x/16.8,.8+(p.z+1.3)/10.5,relief);
    }
    return vec3(.5+p.x*.125,.3+p.y*.2,-p.z);
  }
`;
const relief=atlas+`
  varying vec3 atPort;
  uniform sampler2D depthOfMetal;
  float edgeAt(vec2 p,vec2 offset,float height,float width){
    float neighbour=texture2D(depthOfMetal,p+offset).r*.25;
    return smoothstep(.0025,width,neighbour-height);
  }
  float cover(vec2 p,float height,float span,vec2 scale){
    vec2 x=vec2(span*scale.x,0.),y=vec2(0.,span*scale.y);
    float w=span*.83+.003;
    return .27*edgeAt(p, x,height,w)+.21*edgeAt(p,-x,height,w)
          +.4*edgeAt(p, y,height,w)+.12*edgeAt(p,-y,height,w);
  }
`;
const shadows=`
  vec3 sampleAt=projectFitting(atPort);
  bool walk=atPort.y< -1.55;
  vec2 scale=walk?vec2(1./16.8,1./10.5):vec2(.125,.2);
  float reach=length(fwidth(atPort));
  float shade=cover(sampleAt.xy,sampleAt.z,.009,scale)*.54+
              cover(sampleAt.xy,sampleAt.z,.024,scale)*.77+
              cover(sampleAt.xy,sampleAt.z,.077,scale)*.48;
  vec2 halfSpan=abs(sampleAt.xy-vec2(.5,walk?.8:.3));
  float inside=1.-smoothstep(.46,.5,max(halfSpan.x,halfSpan.y/(walk?.4:.6)));
  float nearby=inside*(1.-smoothstep(.012,.084,reach));
  // Soft return on the metal facing the lip of the conical lamp reflector.
  vec3 warm=vec3(1.,.479,.147);
  vec3 offset=vec3(-.3,-.384,.185)-atPort;
  vec3 worldNormal=normal*mat3(viewMatrix);
  float lampFacing=dot(hullToPort*worldNormal,normalize(offset));
  float falloff=exp2(-length(offset)*2.61);
  float amber=.019+.62*max(0.,lampFacing);
  outgoingLight+=nearby*warm*falloff*amber*(.26+diffuseColor.rgb);
  outgoingLight*=1.-nearby*min(.76,shade);
  // Drop into the shadow of the overhanging pressure cell.
  if(walk){
    float direct=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
    float open=.39+.52*smoothstep(-.49,1.34,-atPort.z);
    outgoingLight*=open/(1.+1.92*direct);
  }
`;

function expose(material,depth,port){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  const rotation=new T.Matrix3().setFromMatrix4(port.frame).transpose();
  material.customProgramCacheKey=()=>key+' • contact';
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    shader.uniforms.depthOfMetal={value:depth};
    shader.uniforms.centreOfPort={value:port.anchor};
    shader.uniforms.hullToPort={value:rotation};
    const uniform='uniform mat3 hullToPort;\n';
    shader.vertexShader=uniform+'uniform vec3 centreOfPort; varying vec3 atPort;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        atPort=hullToPort*((modelMatrix*vec4(position,1.)).xyz-centreOfPort);`);
    shader.fragmentShader=uniform+relief+shader.fragmentShader.replace(
      '#include <opaque_fragment>',shadows+'\n#include <opaque_fragment>');
  };
}

export function contact(renderer,assembly,port){
  const target=new T.WebGLRenderTarget(2048,1280,{format:T.RedFormat,
    minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true});
  const mask=new T.ShaderMaterial({
    side:T.DoubleSide,
    vertexShader:atlas+`
      varying float height;
      void main(){
        vec3 p=(modelMatrix*vec4(position,1.)).xyz;
        vec3 depth=projectFitting(p);
        height=clamp(depth.z*4.,0.,1.);
        gl_Position=vec4(depth.xy*2.-1.,-depth.z,1.);
      }`,
    fragmentShader:'varying float height;void main(){gl_FragColor=vec4(height,0.,0.,1.);}'
  });
  const room=new T.Scene();
  room.background=new T.Color(0);
  room.add(assembly);
  room.overrideMaterial=mask;
  const camera=new T.OrthographicCamera(-4,4,1.5,-1.5,.01,3);
  camera.position.z=1.5;
  const previous=renderer.getRenderTarget();
  try{
    renderer.setRenderTarget(target);
    renderer.render(room,camera);
  }finally{
    renderer.setRenderTarget(previous);
    room.remove(assembly);
    mask.dispose();
  }
  const surfaces=new Set();
  assembly.traverse(mesh=>{if(mesh.material)surfaces.add(mesh.material);});
  for(const material of surfaces)expose(material,target.texture,port);
  return target;
}
