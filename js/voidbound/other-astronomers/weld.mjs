// At each contact a few droplets of molten foil coast out along ballistic
// paths. Age is derived from film time so a seek gives the same weld.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

export function welds(count) {
  const pieces = 18, shape = new T.PlaneGeometry(1,1);
  const metal = new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 uvWeld;
      varying float heat;
      void main(){
        float seed = float(gl_InstanceID)+.5;
        float direction = mod(seed,2.) < 1. ? 1. : -1.;
        float age = fract(seed*.61803 + instanceColor.y*(.53+.20*sin(seed*8.3)));
        vec3 velocity = vec3(.67*sin(seed*27.),direction*(.42+.36*sin(seed*2.81)),.62+.33*cos(seed*5.71));
        float side = instanceColor.z;
        velocity.y *= side;
        vec3 at = velocity*age*(.6+.31*cos(seed*3.4));
        mat4 frame = modelViewMatrix * instanceMatrix;
        vec4 p = frame * vec4(at,1.);
        vec3 trail = mat3(frame)*velocity;
        vec2 across = normalize(vec2(-trail.y,trail.x)+1e-10);
        p.xy += position.x*.13*trail.xy + position.y*.022*length(frame[0].xyz)*across;
        uvWeld = position.xy*2.;
        heat = instanceColor.x * (1.-age)*(1.-age);
        gl_Position = projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 uvWeld;
      varying float heat;
      void main(){
        float light = heat * max(0.,1.-dot(uvWeld,uvWeld));
        gl_FragColor = vec4(vec3(7.,2.2,.26)*light,1.);
      }`
  });
  const mesh = new T.InstancedMesh(shape,metal,count*pieces), data = new T.Color();
  mesh.frustumCulled = false;
  function spray(tip, pose, side, heat, phase) {
    data.setRGB(heat,phase,side);
    for(let i=tip*pieces;i<(tip+1)*pieces;i++){
      mesh.setMatrixAt(i,pose);
      mesh.setColorAt(i,data);
    }
  }
  return { mesh, spray };
}
