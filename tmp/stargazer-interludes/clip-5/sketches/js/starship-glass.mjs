// The glass of the Listeners' ship. Inside stands water, outside is nothing, so light bends here twice: a little on its way from the water into the glass, much on its way out.
//   lenses   every round lens in the window and in the nave shows the whole outside, small and turned round: the star in its shell stands in each of them
//   pane     the clear pane is flat and shows the star as it is; its bevelled edge bends the way of sight inwards, and there the light of the star runs round it as a thin ring with a trace of colours
//   hull     whoever looks along the ship sees no night through the wall: beyond 48 degrees everything is thrown back, as in the wall of a light pipe, and the window appears once more, dim and drawn out
//
// What lies outside comes from the painter of the star: glass.sees(night) takes what js/whirl-night.mjs gave. The star is so far away that only directions count, so one picture of it, painted once, serves every
// lens from every place.
import * as T from '/three/three.module.js';
import { film, formatOf } from '/js/light-fineness.mjs';
import { filmCurve } from '/js/light-curve.mjs';
import { pass } from '/js/light-pass.mjs';

const tau = 2*Math.PI, radians = Math.PI/180;

const outside = /* glsl */`
  uniform sampler2D star; uniform mat4 toPicture; uniform vec3 toStar; uniform float shines, known;
  // The light that comes from the direction D in the axes of the ship. What the picture does not show any more is guessed: the night, the glow of the shell, and the star in it.
  vec3 outside(vec3 d) {
    float c=dot(normalize(d),toStar); vec3 night=vec3(.0024,.0052,.0185);
    vec3 guess=night+shines*(vec3(.115,.034,.009)*smoothstep(.940,.952,c)+vec3(1.35,.62,.17)*smoothstep(.979,.985,c));
    vec4 q=toPicture*vec4(d,0.); if (q.w<=0.||known<.5) return guess;
    vec2 at=.5+.5*q.xy/q.w, over=max(abs(at-.5)-.485,0.);
    return mix(guess,texture2D(star,clamp(at,.012,.988)).rgb*mix(.06,1.,shines),exp(-dot(over,over)*2500.));
  }`;

const lensShape = `varying vec3 vAt; flat varying vec3 vEye, vX, vY, vZ; flat varying float vSize, vOwn; uniform vec3 eye;`;
/** All lenses are flat pieces with eight corners in their holes. How the light goes through them is computed for each point, as if they were round on both sides. */
const lens = uniforms => new T.ShaderMaterial({
  uniforms, defines:film.ultra ? { COLOURS:1 } : {},
  vertexShader:lensShape + `
    void main(){
      mat4 m=instanceMatrix; vSize=length(m[0].xyz); vX=m[0].xyz/vSize; vY=m[1].xyz/vSize; vZ=m[2].xyz/vSize; vOwn=fract(dot(m[3].xyz,vec3(3.17,7.31,5.77)));
      vec3 e=(eye-m[3].xyz)/vSize; vEye=vec3(dot(e,vX),dot(e,vY),dot(e,vZ)); vAt=position;
      gl_Position=projectionMatrix*modelViewMatrix*m*vec4(position,1.);
    }`,
  fragmentShader:lensShape + outside + `
    const float H1=.30, H2=.74, R1=(1.+H1*H1)/(2.*H1), R2=(1.+H2*H2)/(2.*H2);
    vec3 out_(vec3 g,vec3 m,float bend) { return refract(g,-m,bend); }
    void main(){
      vec3 d=normalize(vAt-vEye), q=vEye-vec3(0.,H1-R1,0.); float b=dot(q,d), D=b*b-dot(q,q)+R1*R1;
      vec3 p=vEye+d*(-b-sqrt(max(D,0.))), n=(p-vec3(0.,H1-R1,0.))/R1;
      if (D<=0.||p.y<0.) { p=vAt; n=vec3(0.,1.,0.); }
      // The glass grew in layers. One sees them as faint rings, where they bend the light by a hair.
      float r=length(p.xz), rings=sin(r*(38.+9.*vOwn)+vOwn*20.)+.6*sin(r*91.+p.x*3.); n=normalize(n+vec3(p.xz/max(r,.01),0.).xzy*rings*.0028*(1.-smoothstep(.5,2.,fwidth(r*91.))));
      vec3 g=refract(d,n,1.333/1.5); q=p-vec3(0.,R2-H2,0.); b=dot(q,g);
      vec3 e=p+g*(-b+sqrt(max(b*b-dot(q,q)+R2*R2,0.))), m=(e-vec3(0.,R2-H2,0.))/R2, o=out_(g,m,1.5);
      float rim=max(smoothstep(-.10,.05,e.y),step(dot(o,o),.5)), way=length(e-p)*vSize;
      mat3 turn=mat3(vX,vY,vZ); vec3 seen=vec3(0.);
      if (rim<1.) {
        seen=outside(turn*o);
        #ifdef COLOURS
          vec3 red=out_(g,m,1.497), blue=out_(g,m,1.5055);
          if (dot(red,red)>.5) seen.r=outside(turn*red).r;
          if (dot(blue,blue)>.5) seen.b=outside(turn*blue).b;
        #endif
      }
      // At the rim one looks through the side of the lens at its seat. The star shines into it from outside.
      float face=max(dot(-d,n),0.), side=dot(normalize(turn*vec3(p.x,0.,p.z)+1e-5),normalize(toStar+vec3(0.,1.,0.)+1e-5));
      vec3 seat=vec3(.050,.021,.0065)*(1.+.7*side)*shines+vec3(.0012,.0028,.0075);
      vec3 inner=reflect(g,-m), again=refract(inner,-normalize(vec3(-m.x,.6-m.y,-m.z)),1.5);
      seat+=vec3(1.,.62,.34)*min(outside(turn*normalize(mix(inner,again,.6))*vec3(1.,-1.,1.)),vec3(1.2))*.16*(.6+.4*rings);
      vec3 light=mix(seen,seat,rim)*exp(-vec3(.30,.075,.045)*way);
      light+=vec3(.0016,.0040,.0105)*(.02+.98*pow(1.-face,5.))*2.;
      gl_FragColor=vec4(light,1.);
    }`,
});

/** The bevelled rim of the clear pane. */
const bevel = uniforms => new T.ShaderMaterial({
  uniforms, transparent:true, depthWrite:false,
  vertexShader:'varying vec3 vPlace; void main(){ vPlace=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader:'varying vec3 vPlace; uniform vec3 eye; uniform vec2 rim;\n' + outside + `
    void main(){
      float r=length(vPlace.xz), a=atan(vPlace.z,vPlace.x), t=smoothstep(rim.x,rim.x+.045,r+.0012*sin(a*61.)+.0009*sin(a*143.+1.)); vec3 u=vec3(vPlace.x,0.,vPlace.z)/r, d=normalize(vPlace-eye);
      float in_=.20*t+.004*sin(a*97.), out_=.40*t+.012*sin(a*37.+r*40.)*t;
      vec3 g=refract(d,normalize(vec3(0.,1.,0.)*cos(in_)+u*sin(in_)),1.333/1.5), m=normalize(u*sin(out_)-vec3(0.,cos(out_),0.)), light;
      light.r=outside(refract(g,-m,1.497)).r; light.g=outside(refract(g,-m,1.500)).g; light.b=outside(refract(g,-m,1.505)).b;
      float all=smoothstep(rim.x-.004,rim.x+.004,r);
      gl_FragColor=vec4(light*all*vec3(.90,.95,.93),all);
    }`,
  premultipliedAlpha:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
});

/** The wall between the ribs, seen from inside. */
const wall = uniforms => new T.ShaderMaterial({
  uniforms, transparent:true, depthWrite:false, side:T.BackSide,
  vertexShader:'varying vec3 vPlace, vFace; void main(){ vPlace=position; vFace=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader:'varying vec3 vPlace, vFace; uniform vec3 eye; uniform vec4 sizes;\n' + outside + `
    // What one sees of the window in the mirror of the wall: the ring of light round the pane, and its lenses as gold points in their rows.
    float row(float r,float a,float at,float size,float many,float soft_) { float u=(fract(a*many/6.2831853+.5)-.5)*6.2831853/many*at; float w=size*size*.012+soft_*soft_; return exp(-(u*u+(r-at)*(r-at))/w)*size*size*.03/w; }
    vec3 window_(vec3 p,vec3 d) {
      float r=length(p.xz), a=atan(p.z,p.x), soft_=.45*fwidth(r)+.008; vec3 c=vec3(.0020,.0030,.0070);
      if (r<sizes.x) c=outside(vec3(d.x,-abs(d.y),d.z));
      float ring=exp(-pow((r-sizes.x-.02)/(.022+soft_),2.))*.10;
      float eyes=row(r,a,5.69,.36,24.,soft_)+row(r,a,6.46,.28,24.,soft_)+row(r,a+.1309,6.51,.18,24.,soft_)+row(r,a,7.02,.15,48.,soft_)+.6*row(r,a+.0654,7.07,.11,48.,soft_)+.10*exp(-pow((r-7.55)/(.18+soft_),2.));
      return c+vec3(1.,.52,.17)*(ring+.10*eyes)*shines;
    }
    void main(){
      vec3 n=-normalize(vFace), d=normalize(vPlace-eye); float in_=max(dot(-d,n),0.), s2=1.333*1.333*(1.-in_*in_), back=1.;
      if (s2<1.) { float c=sqrt(1.-s2), x=(1.333*in_-c)/(1.333*in_+c), y=(in_-1.333*c)/(in_+1.333*c); back=.5*(x*x+y*y); }
      float a=atan(vPlace.z,vPlace.x); vec3 o=reflect(d,normalize(n+.0009*vec3(sin(vPlace.y*2.1+a*17.),sin(vPlace.y*5.3),sin(vPlace.y*3.7+a*29.)))), p=vPlace; vec3 light=vec3(.0016,.0040,.0118); float way=0.;
      if (o.y<-.02) {
        // Along the pipe, once more thrown back if it has to be.
        vec3 w=p+o*(-p.y/o.y);
        if (length(w.xz)>sizes.y) { float A=dot(o.xz,o.xz), B=dot(p.xz,o.xz), t=-2.*B/A; if (t>0.&&p.y+o.y*t>0.) { p+=o*t; vec3 m=-vec3(p.x,0.,p.z)/length(p.xz); o=reflect(o,m); way+=t; w=p+o*(-p.y/o.y); } }
        way+=length(w-p); if (length(w.xz)<sizes.y+.6) light=window_(w,o);
      }
      // The water on the long way takes the warm colours and lays blue over it.
      vec3 left=exp(-vec3(.030,.013,.008)*way); light=light*left+vec3(.0010,.0034,.0115)*(1.-exp(-.035*way));
      gl_FragColor=vec4(light*back*vec3(.55,.60,.75),back);
    }`,
  premultipliedAlpha:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
});

const decode = `in vec2 at; out vec4 light; uniform sampler2D picture; uniform vec3 tint; ${filmCurve} void main(){ light=vec4(undeveloped(pow(texture(picture,at).rgb,vec3(2.2)))*tint,1.); }`;

/** ABOUT: the measures of the ship; ABOUT.lenses are x, y, z and size for one slice, ABOUT.eyes the same for the lenses in the wall of one bay. WALL gives the radius of the glass at a height. */
export function createGlass({ renderer, about, wall:radius }) {
  const small = new T.WebGLRenderTarget(film.ultra ? 2048 : 1024, film.ultra ? 1152 : 576, { type:T.HalfFloatType, depthBuffer:false, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter });
  const uniforms = { star:{ value:small.texture }, toPicture:{ value:new T.Matrix4() }, toStar:{ value:new T.Vector3(0, -1, .035).normalize() }, shines:{ value:1 }, known:{ value:0 }, eye:{ value:new T.Vector3() } };
  const copy = pass(decode, { picture:null, tint:new T.Vector3(1, 1, 1) }), root = new T.Group();
  // Eight corners, a little wider than the hole.
  const piece = new T.CircleGeometry(1.10, 8, tau/16).rotateX(-Math.PI/2), places = [];
  const put = (x, y, z, size, up) => { const m = new T.Matrix4(), side = new T.Vector3(.31, .2, 1).cross(up).normalize(); return places.push(m.makeBasis(side, up, side.clone().cross(up)).scale(new T.Vector3(size, size, size)).setPosition(x, y, z)); };
  for (let k = 0; k < 12; k++) {
    const c = Math.cos(k*tau/12), s = Math.sin(k*tau/12), turned = (x, z) => [x*c - z*s, x*s + z*c];
    for (const [x, y, z, size] of about.lenses) { const [u, w] = turned(x, z); put(u, y, w, size, new T.Vector3(0, 1, 0)); }
    for (let bay = 0; bay < about.bays; bay++) for (const [x, y, z, size] of about.eyes) { const [u, w] = turned(x, z); put(u, y + bay*about.bay, w, size, new T.Vector3(-u, 0, -w).normalize()); }
  }
  const lenses = new T.InstancedMesh(piece, lens(uniforms), places.length);
  places.forEach((place, i) => lenses.setMatrixAt(i, place));
  const rim = new T.Vector2(about.pane - .095, about.pane + .05), pane = new T.Mesh(new T.RingGeometry(rim.x - .01, rim.y, 256, 1).rotateX(-Math.PI/2).translate(0, .092, 0), bevel({ ...uniforms, rim:{ value:rim } }));
  const heights = Array.from({ length:74 }, (_, i) => i < 22 ? .35 + i*.33 : i < 40 ? 7.3 + (i - 21)*3.55 : 71 + 58.9*Math.sin((i - 39)/34*Math.PI/2));
  const hull = new T.Mesh(new T.LatheGeometry(heights.map(y => new T.Vector2(Math.max(radius(y), .01) + .02, y)), 144), wall({ ...uniforms, sizes:{ value:new T.Vector4(about.pane, about.rim, about.nave, 0) } }));
  lenses.renderOrder = -20; pane.renderOrder = 2; hull.renderOrder = -30;
  for (const mesh of [lenses, pane, hull]) {
    mesh.frustumCulled = false;
    mesh.userData.solid = true;
    root.add(mesh);
  }
  // Only the bevel is drawn. The child rests on the clear centre at
  // y = 0 in ship space. Supply that surface without adding a draw call.
  root.userData.contactSurface = () => {
    const glass = new T.Mesh(new T.CircleGeometry(about.pane,256).rotateX(-Math.PI/2));
    glass.name = 'Window under the child’s palm';
    return glass;
  };
  let night, painted;
  /** The star straight ahead, with the whole of its shell in the picture. */
  const ahead = new T.PerspectiveCamera(46, 16/9, .1, 10);
  function paint(ship) {
    const size = renderer.getDrawingBufferSize(new T.Vector2()), key = size.toArray().join();
    if (!night || painted === key) return;
    painted = key;
    ahead.position.set(0, 0, 0);
    ahead.up.set(0, 0, 1);
    ahead.lookAt(uniforms.toStar.value.clone().transformDirection(ship.matrixWorld));
    ahead.updateMatrixWorld();
    // The recorder would paint the star only when it takes its samples. This one picture is needed at once.
    const format = formatOf(renderer), { capture } = format;
    format.capture = undefined;
    try { night.paint(1, ahead); } finally { format.capture = capture; }
    copy.draw(renderer, small, { picture:night.shell.picture, tint:night.shell.sheet.material.uniforms.tint?.value ?? new T.Vector3(1, 1, 1) });
    renderer.setRenderTarget(null);
    uniforms.toPicture.value.multiplyMatrices(ahead.projectionMatrix, new T.Matrix4().multiplyMatrices(ahead.matrixWorldInverse, ship.matrixWorld).setPosition(0, 0, 0));
  }
  return {
    root, uniforms, parts:{ lenses, pane, hull },
    /** NIGHT: what createNight() of js/whirl-night.mjs gave. Call it before the first picture; the star is painted once for the glass, before the night paints it for the picture. */
    sees(one) { night = one; painted = undefined; },
    paint,
    /** SHINES: how much of its light the star sends now. */
    update({ camera, ship, shines = 1 }) {
      uniforms.shines.value = shines;
      uniforms.known.value = night ? 1 : 0;
      uniforms.eye.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(new T.Matrix4().copy(ship.matrixWorld).invert());
    },
    dispose() { small.dispose(); copy.dispose(); },
  };
}
