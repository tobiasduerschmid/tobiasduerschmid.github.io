// What the Listeners' ship is made of, close by: bronze that grew out of sea water, mother-of-pearl, and threads of glass, all in one material, so that a whole slice is one draw call.
// The model carries in every corner a TINT (the root of its colour, and how worn it is there) and a SURFACE (how open it lies, how much of it is metal, how rough it is, how much it glows).
// The rest comes from the pictures of clip 4 (stuff-bronze, stuff-nacre). They are laid on in the round: around the axis of the ship, outwards from it and along it, so that no slice repeats another.
import * as T from '/three/three.module.js';
import { picture } from '/js/assets.mjs';
import { film } from '/js/light-fineness.mjs';

const names = ['bronze', 'nacre'], kinds = ['color', 'normal', 'kind'];

const places = /* glsl */`
  attribute vec4 tint, surface; varying vec4 vTint, vSurface; varying vec3 vPlace, vFace;`;
const place = /* glsl */`
  #include <project_vertex>
  { vec4 p=vec4(position,1.); vec3 n=normal;
    #ifdef USE_INSTANCING
      p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
    #endif
    vPlace=p.xyz; vFace=n; vTint=tint; vSurface=surface; }`;

const read = /* glsl */`
  varying vec4 vTint, vSurface; varying vec3 vPlace, vFace;
  uniform sampler2D bronzeColor, bronzeNormal, bronzeKind, nacreColor, nacreNormal, nacreKind; uniform float relief; uniform vec3 inside;
  vec3 grownTint, grownKind, grownSlope; float grownWide;
  // One side of the pattern: Q its place, U and V where it leads on the ship.
  void side(vec2 q,vec2 qx,vec2 qy,vec3 u,vec3 v,float much,bool metal) {
    vec3 n=(metal?textureGrad(bronzeNormal,q,qx,qy):textureGrad(nacreNormal,q,qx,qy)).xyz*2.-1.;
    grownTint+=much*(metal?textureGrad(bronzeColor,q,qx,qy):textureGrad(nacreColor,q,qx,qy)).rgb;
    grownKind+=much*(metal?textureGrad(bronzeKind,q,qx,qy):textureGrad(nacreKind,q,qx,qy)).rgb;
    grownSlope+=much*(n.x*u+n.y*v)/max(n.z,.3);
  }
  void readGrown(bool metal) {
    float r=max(length(vPlace.xz),.05), scale=metal?.92:.60, R=scale*round(6.2831853*7./scale)/6.2831853;
    vec3 out_=vec3(vPlace.x,0.,vPlace.z)/r, around=vec3(-out_.z,0.,out_.x), up=vec3(0.,1.,0.);
    vec3 dx=dFdx(vPlace), dy=dFdy(vPlace), p=vec3(atan(vPlace.z,vPlace.x)*R,r,vPlace.y)/scale;
    vec3 px=vec3(dot(dx,around)*R/r,dot(dx,out_),dx.y)/scale, py=vec3(dot(dy,around)*R/r,dot(dy,out_),dy.y)/scale;
    vec3 n=normalize(vFace), w=pow(abs(vec3(dot(n,around),dot(n,out_),n.y)),vec3(4.)); w/=w.x+w.y+w.z;
    grownTint=grownKind=grownSlope=vec3(0.);
    if (w.x>.02) side(p.yz,px.yz,py.yz,out_,up,w.x,metal);
    if (w.y>.02) side(p.xz+.37,px.xz,py.xz,around,up,w.y,metal);
    if (w.z>.02) side(p.xy+.71,px.xy,py.xy,around,out_,w.z,metal);
    grownWide=textureGrad(bronzeKind,mat2(.8,.6,-.6,.8)*(p.xy+p.zz)*.13,px.xy*.13,py.xy*.13).b;
  }`;

/** What metal and shell near the window mirror: outside the star behind its plates, inside deep blue water and the whirl of the crew, whose wings glow amber. */
export function surroundings(renderer, toStar) {
  const around = new T.Scene(), painter = new T.PMREMGenerator(renderer), v = new T.Vector3(), ball = new T.SphereGeometry(1, 20, 12), all = [];
  const put = (way, degrees, light, flat = 1) => { const mesh = new T.Mesh(ball, new T.MeshBasicMaterial({ color:new T.Color(...light) })), size = 100*Math.sin(degrees*Math.PI/180); mesh.position.copy(way).normalize().multiplyScalar(100); mesh.lookAt(0, 0, 0); mesh.scale.set(size, size*flat, size*.1); around.add(mesh); all.push(mesh); return mesh; };
  around.background = new T.Color(.0030, .0070, .0235);
  put(toStar, 19.5, [.20, .060, .016]).position.multiplyScalar(1.3);
  put(toStar, 9.5, [19, 11.4, 4.6]);
  for (let i = 0; i < 64; i++) {
    // Two arms, as in the plan of the whirl, seen from the window. Of every wing one sees the bright rim and the dark body.
    const t = (i >> 1)/32, a = 1.45*2*Math.PI*t + (i & 1)*Math.PI, y = 2.6 + 17*t, glow = .9 + .5*Math.sin(i*2.4);
    const wing = put(v.set(4.9*Math.cos(a), y, 4.9*Math.sin(a)), 620/Math.hypot(4.9, y)/10, [.62*glow, .235*glow, .050*glow], .55);
    wing.rotateZ(i*1.7);
    put(v.set(4.9*Math.cos(a + .04), y*.985, 4.9*Math.sin(a + .04)), 380/Math.hypot(4.9, y)/10, [.012, .016, .030], .6).rotateZ(i*1.7 + .4);
  }
  const { texture } = painter.fromScene(around, 0, .1, 300, { size:film.ultra ? 1024 : 256 });
  painter.dispose();
  for (const { material } of all) material.dispose();
  ball.dispose();
  return texture;
}

/** OPTIONS go to MeshStandardMaterial. */
export async function grown(options = {}) {
  const pictures = Object.fromEntries((await Promise.all(names.flatMap(name => kinds.map(async kind => [name + kind[0].toUpperCase() + kind.slice(1), { value:await picture('stuff-' + name + '-' + kind, { color:kind === 'color' }) }])))));
  const material = new T.MeshStandardMaterial({ metalness:1, roughness:1, ...options }), uniforms = { ...pictures, relief:{ value:1 }, eyeAt:{ value:new T.Vector3() },
    // INSIDE: the light that comes back from the crew. STARLIGHT: what the star sends; THROUGH: how much of it goes through thin shell.
    inside:{ value:new T.Color(.060, .036, .022) }, starLight:{ value:new T.Color(1, .70, .36).multiplyScalar(3.2) }, through:{ value:.42 } };
  material.customProgramCacheKey = () => 'grown ship';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + places).replace('#include <project_vertex>', place);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + read)
      .replace('#include <map_fragment>', `
        bool metal_=vSurface.y>.5; readGrown(metal_);
        float open_=vSurface.x, worn=vTint.a, patina=0.; vec3 bare=vTint.rgb*vTint.rgb;
        if (metal_) {
          // Old bronze is nearly black and shines like wax. Where it sticks out, water and hands have rubbed it to gold; in the depths lies a breath of verdigris.
          float rub=smoothstep(.10,.55,worn+.34*(grownKind.b-.5)+.12*(grownWide-.5));
          patina=clamp(.55+.55*grownKind.g+.35*(grownWide-.5)+.5*(1.-open_)-1.35*rub,0.,1.);
          vec3 oxide=mix(vec3(.050,.029,.017),vec3(.012,.044,.050),smoothstep(.40,1.05,.55*grownKind.g+.75*(1.-open_)));
          bare*=.78+.44*grownKind.b; bare=mix(bare,vec3(.93,.585,.205),rub); worn=max(worn,rub);
          diffuseColor.rgb=mix(bare,oxide,patina*.92);
        } else diffuseColor.rgb=bare*mix(vec3(1.),grownTint*1.45,vSurface.w>0.?0.:.8);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vSurface.y*(1.-.42*patina);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=metal_?clamp(mix(vSurface.z*(.55+.60*grownKind.r),.30+.34*grownKind.r+.25*(1.-open_),patina)-.12*worn*(1.-grownKind.b),.14,1.):vSurface.z*(.7+.5*grownKind.r);')
      .replace('#include <normal_fragment_maps>', `
        { vec3 m=normalize(vFace), s=grownSlope*relief*(1.-.55*worn); s-=m*dot(m,s); normal=normalize(normal+normalize(mat3(modelViewMatrix_)*(m+s))-normalize(mat3(modelViewMatrix_)*m)); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=vec3(.10,.62,1.)*vSurface.w*2.2;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        // Less light reaches what lies deep; a mirror there shows the metal beside it instead of the open water.
        { vec3 n=normalize(vFace); reflectedLight.indirectDiffuse+=inside*(.5+.5*n.y)*diffuseColor.rgb*(1.-metalnessFactor);
          if (metal_) reflectedLight.indirectSpecular+=inside*(.5+.5*n.y)*.35*mix(vec3(.05),diffuseColor.rgb,metalnessFactor);
          // Shell is thin: the star shines through it from behind, as far as it gets past the rim of the window. The blue of the night stays at its surface.
          else if (vSurface.w<=0.) {
            float reach_=smoothstep(.30,-.30,length(vPlace.xz)-8.15-.087*max(vPlace.y,0.)), thin=(.55+.45*grownKind.g)*(.6+.4*grownWide);
            reflectedLight.indirectDiffuse*=vec3(1.05,.80,.46);
            reflectedLight.indirectDiffuse+=starLight*vec3(1.,.70,.40)*thin*through*(.05+.95*reach_)*diffuseColor.rgb*smoothstep(-.6,.7,n.y);
            float turn_=6.2831853*(1.2*max(dot(normal,normalize(vViewPosition)),0.)+.9*grownKind.g+.5*grownWide); reflectedLight.indirectSpecular*=1.4*(vec3(1.)+.55*cos(vec3(turn_,turn_+2.1,turn_+4.2)));
          } }
        reflectedLight.indirectDiffuse*=open_; reflectedLight.indirectSpecular*=vSurface.w>0.?1.:mix(open_*open_,open_,roughnessFactor);`)
      .replace('#include <common>', '#include <common>\nuniform mat4 modelViewMatrix_; uniform vec3 eyeAt, starLight; uniform float through;');
  };
  // The fragment has to know how the ship lies before the camera.
  const toView = { value:new T.Matrix4() };
  uniforms.modelViewMatrix_ = toView;
  return { material, uniforms, stands(mesh, camera) { toView.value.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld); uniforms.eyeAt.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(new T.Matrix4().copy(mesh.matrixWorld).invert()); } };
}
