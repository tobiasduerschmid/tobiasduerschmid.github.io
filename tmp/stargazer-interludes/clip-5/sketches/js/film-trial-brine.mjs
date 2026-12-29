// The brine is a denser liquid, half a metre below the eye of the nearest
// worker. Keep interfaces low, with a slight meniscus where they meet bronze.
import * as T from '/three/three.module.js';

export const brine=/* glsl */`
  uniform float brineTime;
  vec3 currents(vec2 p) {
    vec3 phi=vec3(dot(p,vec2(2.1,1.6)),dot(p,vec2(-.84,3.1)),dot(p,vec2(5.2,-2.2)))
             +brineTime*vec3(-.48,.37,.54);
    vec3 c=cos(phi)*vec3(.0051,.0032,.0013);
    return vec3(dot(sin(phi),vec3(.0051,.0032,.0013)),
      dot(c,vec3(2.1,-.84,5.2)),dot(c,vec3(1.6,3.1,-2.2)));
  }
  // Follow the light back from the eye through the contact between the two
  // liquids. The thin layer covers the star field but the hands remain above.
  vec3 apparentPosition(vec3 p) {
    vec3 ray=normalize(p-cameraPosition);
    if(p.y>.018 || cameraPosition.y<.02 || ray.y>-.13) return p;
    vec3 hit=cameraPosition+ray*((.018-cameraPosition.y)/ray.y);
    vec3 wave=currents(hit.xz);
    vec3 n=normalize(vec3(-wave.y,1.,-wave.z));
    vec3 inside=refract(ray,n,1.333/1.354);
    float depth=clamp(.018+wave.x-p.y,.0,.48);
    vec3 correction=depth*(inside/inside.y-ray/ray.y);
    return p+correction*smoothstep(.13,.44,-ray.y);
  }
`;

export function bendStarlight(galaxy,clock) {
  // Gas is sampled along the reciprocal ray. Correct its midpoint by the
  // inverse of the point-source deflection to keep gas and stars together.
  const [cloud,stars]=galaxy.children.map(body=>body.material);
  stars.uniforms.brineTime=cloud.uniforms.brineTime=clock;
  // Apply the optical correction only while drawing, so a transfer into
  // Blender sees the true star positions behind the refractive surface.
  stars.customProgramCacheKey=()=>'brine-starlight';
  stars.onBeforeCompile=shader=>{
    shader.vertexShader=brine+shader.vertexShader.replace('vec4 v=modelViewMatrix*vec4(p,1.);',
      'vec4 v=viewMatrix*vec4(apparentPosition((modelMatrix*vec4(p,1.)).xyz),1.);');
  };
  cloud.vertexShader=cloud.vertexShader.replace('out vec3 to,from;',
    'out vec3 to,from; flat out mat4 viewOfCloud,worldOfCloud;')
    .replace('to=position-from;',
      'to=position-from; viewOfCloud=projectionMatrix*modelViewMatrix; worldOfCloud=modelMatrix;');
  cloud.fragmentShader=brine+cloud.fragmentShader.replace('in vec3 to,from;',
    'in vec3 to,from; flat in mat4 viewOfCloud,worldOfCloud;')
    .replace('vec3 d=normalize(to);',`
      vec3 d=normalize(to);
      vec3 midPlane=from+d*max(.15,dot(-from,d));
      vec3 world=(worldOfCloud*vec4(midPlane,1.)).xyz;
      vec3 shift=mat3(inverse(worldOfCloud))*(world-apparentPosition(world));
      d=normalize(midPlane+shift-from);`)
    .replace('float pivot=',`
      vec4 midClip=viewOfCloud*vec4(from+mid*d,1.);
      gl_FragDepth=.5+.5*midClip.z/midClip.w;
      float pivot=`);
}

export function wetEdge() {
  // Subdivisions are shared by all the ponds. Resolve the steepest five
  // centimetres where the brine curls up against the foot of the rim.
  const disc=new T.RingGeometry(0,1,144,10);
  const {position,uv}=disc.attributes;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),r=Math.hypot(x,y);
    const at=1-Math.max(0,1-r)**1.87, k=r ? at/r : 0;
    position.setXYZ(i,x*k,y*k,.020*at**26);
    uv.setXY(i,.5+.5*x*k,.5+.5*y*k);
  }
  disc.computeVertexNormals();
  return disc;
}
