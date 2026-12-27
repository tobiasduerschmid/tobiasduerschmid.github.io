// The two balls of glass that hold the universes. Glass is seen by what it mirrors: its rim, the bronze around it, and in the dark one
// the bright one and the astronomer, small and bent, as a round mirror shows them.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createWeb, webSheet } from './cosmos-web.mjs';
import { bronze } from './materials.mjs';
import { copies, tau } from './set.mjs';

const vertexShader = `
  out vec3 at, outward;
  void main(){
    at=(modelMatrix*vec4(position,1.)).xyz;
    outward=normalize(mat3(modelMatrix)*normal);
    gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
  }`;

const fragmentShader = `
  in vec3 at, outward;
  out vec4 color;
  uniform samplerCube around;
  uniform sampler2D twin, reader;
  uniform mat4 toTwin, toReader;
  uniform vec3 twinAt, readerAt, middle;
  uniform float shows, wall;
  vec4 seenIn(sampler2D picture,mat4 to,vec3 there,vec3 from,vec3 way){
    // The place on the ray that is as far away as the thing itself.
    vec4 q=to*vec4(from+way*dot(there-from,there-from)/max(.2,dot(there-from,way)),1.);
    vec2 p=q.xy/q.w;
    if(q.w<=0.||dot(way,there-from)<=0.||max(abs(p.x),abs(p.y))>1.) return vec4(0.);
    vec2 edge=smoothstep(vec2(1.),vec2(.9),abs(p));
    return texture(picture,p*.5+.5)*edge.x*edge.y;
  }
  vec3 mirrored(vec3 from,vec3 way){
    vec3 c=textureLod(around,way*vec3(-1.,1.,1.),2.5).rgb;
    if(shows>0.){
      vec4 one=seenIn(twin,toTwin,twinAt,from,way), two=seenIn(reader,toReader,readerAt,from,way);
      c=mix(c+one.rgb*shows*.75,two.rgb*9.,two.a);
    }
    return c;
  }
  float shine(float level){return .04+.96*pow(1.-level,5.);}
  void main(){
    vec3 way=normalize(at-cameraPosition), n=normalize(outward);
    float level=clamp(-dot(way,n),0.,1.);
    float f=shine(level);
    vec3 light=mirrored(at,reflect(way,n))*f;
    // The far wall is a hollow mirror. What it shows is weaker and stands on its head.
    vec3 in_=way, far=at+in_*2.*level*length(at-middle), m=normalize(middle-far);
    light+=mirrored(far,reflect(in_,m))*f*.16*(1.-f);
    // Towards the rim one looks through more and more glass. It is a little green, and dims what lies behind.
    float through=smoothstep(.40,.0,level), body=wall*(1.-level);
    light+=vec3(.0025,.0085,.0150)*pow(1.-level,2.5);
    color=vec4(light,clamp(.55*through*through+f*.8+.03*body,0.,.96));
  }`;

/** A bronze hand of twelve fingers above and below each ball, and the stems that hold them. */
function holders(scene, radius, places) {
  const metal = bronze(), finger = new T.CatmullRomCurve3([.10, .22, .36, .50].map((a, i) => new T.Vector3(Math.sin(a)*(radius+.045-.01*i), -Math.cos(a)*(radius+.045-.01*i), 0)));
  const claw = new T.TubeGeometry(finger, 20, .021, 8), pad = new T.SphereGeometry(.042, 16, 10).translate(Math.sin(.50)*(radius+.020), -Math.cos(.50)*(radius+.020), 0);
  const dish = new T.LatheGeometry([[.0,.02],[.20,.02],[.30,.045],[.34,.075],[.33,.105],[.24,.10],[.17,.13],[.10,.20],[.055,.34],[.05,.9],[.075,.93],[.075,.98],[.045,1.01],[.045,2.1]].map(([r, y]) => new T.Vector2(r, -(radius+y))), 64);
  const band = new T.TorusGeometry(Math.sin(.36)*(radius+.06), .016, 8, 96).rotateX(Math.PI/2).translate(0, -Math.cos(.36)*(radius+.06), 0);
  const upside = [0, Math.PI], count = places.length*2;
  const stand = (pose, i) => { pose.position.copy(places[i >> 1]); pose.rotation.set(upside[i&1], 0, 0); };
  copies(scene, dish, metal, count, stand);
  copies(scene, band, metal, count, stand);
  for (const part of [claw, pad]) copies(scene, part, metal, count*12, (pose, i) => { stand(pose, Math.floor(i/12)); pose.rotation.order = 'XYZ'; pose.rotateY(tau*(i%12)/12); });
}

export async function createGlass(scene, { radius, bright, dark, astronomer, web, galaxy }) {
  holders(scene, radius, [bright, dark]);
  const around = new T.WebGLCubeRenderTarget(512, { type:T.HalfFloatType, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter });
  const all = new T.CubeCamera(.1, 40, around), twin = new T.WebGLRenderTarget(640, 640, { type:T.HalfFloatType, samples:4 }), reader = new T.WebGLRenderTarget(512, 512, { type:T.HalfFloatType, samples:4 });
  const toTwin = new T.PerspectiveCamera(50, 1, .1, 20), toReader = new T.PerspectiveCamera(44, 1, .1, 20);
  toTwin.position.copy(dark); toTwin.lookAt(bright);
  toReader.position.copy(dark);
  toTwin.updateMatrixWorld();
  const matrixOf = eye => new T.Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
  const shared = { around:{value:around.texture}, twin:{value:twin.texture}, reader:{value:reader.texture}, toTwin:{value:matrixOf(toTwin)}, toReader:{value:matrixOf(toReader)}, twinAt:{value:bright}, readerAt:{value:astronomer.position} };
  const shape = new T.SphereGeometry(radius, 128, 80);
  const balls = [bright, dark].map((at, i) => {
    const ball = new T.Mesh(shape, new T.ShaderMaterial({
      glslVersion:T.GLSL3, vertexShader, fragmentShader, transparent:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
      uniforms:{ ...shared, middle:{value:at}, shows:{value:i}, wall:{value:1} },
    }));
    ball.position.copy(at);
    ball.renderOrder = 10;
    // Inside is the dark of space. Of the room behind the ball one sees only a little.
    const inside = new T.Mesh(shape, new T.MeshBasicMaterial({ color:0x000102, transparent:true, opacity:.965, side:T.BackSide, depthWrite:false }));
    inside.position.copy(at);
    inside.renderOrder = 4;
    scene.add(ball, inside);
    ball.userData.inside = inside.material;
    return ball;
  });

  // The bright universe as the dark ball sees it.
  const other = new T.Scene(), own = await createWeb();
  other.add(webSheet(own, { additive:false }));
  let surrounded = false, often = 60, painted;

  /** Paints what the glass mirrors at this moment. */
  function mirror(renderer, time) {
    const target = renderer.getRenderTarget(), hidden = balls;
    for (const ball of hidden) ball.visible = false;
    if (!surrounded) {
      surrounded = true;
      const lights = scene.children.filter(it => it.isPointLight), before = lights.map(it => it.intensity);
      lights.forEach((it, i) => { it.intensity = i ? 1 : 10; });
      const universes = scene.children.filter(it => it.renderOrder >= 5 && !hidden.includes(it) && it.visible);
      for (const it of [...universes, astronomer]) it.visible = false;
      all.position.set(0, 0, -2.4);
      all.update(renderer, scene);
      for (const it of [...universes, astronomer]) it.visible = true;
      lights.forEach((it, i) => { it.intensity = before[i]; });
    }
    // What stands in the mirror is small and slow. Smaller computers paint it anew only so many times in a second.
    if (time > 10 && Math.floor(time*often) !== painted) {
      painted = Math.floor(time*often);
      const [from] = web.uniforms, [to] = own.uniforms;
      for (const name of ['growth','ignite','hollow']) to[name].value = from[name].value;
      to.slice.value.set(dark.distanceTo(bright), radius*.5);
      own.clouds[0].position.copy(web.clouds[0].position); own.clouds[0].quaternion.copy(web.clouds[0].quaternion); own.clouds[0].scale.copy(web.clouds[0].scale);
      renderer.setRenderTarget(twin);
      own.gather(renderer, toTwin);
      const home = galaxy.parent;
      other.add(galaxy);
      renderer.setRenderTarget(twin);
      renderer.clear();
      // Its light has to be seen beside that of the whole web in a mirror that shows it so small.
      const usual = galaxy.brightness.value;
      galaxy.brightness.value = usual*2.5;
      renderer.render(other, toTwin);
      galaxy.brightness.value = usual;
      home.add(galaxy);
      // The astronomer alone, lit as in the room.
      toReader.lookAt(astronomer.position);
      toReader.updateMatrixWorld();
      shared.toReader.value.copy(matrixOf(toReader));
      const others = scene.children.filter(it => it.visible && !it.isLight && it !== astronomer), ground = scene.background;
      for (const it of others) it.visible = false;
      scene.background = null;
      renderer.setRenderTarget(reader);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, toReader);
      scene.background = ground;
      for (const it of others) it.visible = true;
    }
    for (const ball of hidden) ball.visible = true;
    renderer.setRenderTarget(target);
  }
  return {
    mirror,
    /** SHUT 1: of the room nothing at all is seen through the bright one any more. */
    close(shut) { balls[0].userData.inside.opacity = .965+.035*shut; },
    setFineness(fineness) {
      own.setFineness(Math.max(0, fineness-1));
      often = [10, 20, 60][fineness];
      painted = undefined;
      twin.setSize(...Array(2).fill([256, 420, 640][fineness]));
      reader.setSize(...Array(2).fill([192, 320, 512][fineness]));
    },
    dispose() { for (const it of [around, twin, reader]) it.dispose(); own.dispose(); },
  };
}
