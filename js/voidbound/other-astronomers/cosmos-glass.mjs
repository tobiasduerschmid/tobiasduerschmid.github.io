// The two balls of glass that hold the universes. Glass is seen by what it mirrors: its rim, the bronze around it, and in the dark one
// the bright one and the astronomer, small and bent, as a round mirror shows them.
import { film, opticsSize } from './light-fineness.mjs';
import { transparentPass } from './light-pass.mjs';
import { engrave } from './surface-detail.mjs';
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { createWeb, webSheet } from './cosmos-web.mjs';
import { bronze } from './materials.mjs';
import { copies, tau } from './set.mjs';
import { recordingMirror, inGlass } from './recording-mirror.mjs';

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
  uniform float shows, wall, ember, skylight;
  ${inGlass}
  vec4 seenIn(sampler2D picture,mat4 to,vec3 there,vec3 from,vec3 way){
    // The place on the ray that is as far away as the thing itself.
    vec4 q=to*vec4(from+way*dot(there-from,there-from)/max(.2,dot(there-from,way)),1.);
    vec2 p=q.xy/q.w;
    if(q.w<=0.||dot(way,there-from)<=0.||max(abs(p.x),abs(p.y))>1.) return vec4(0.);
    vec2 edge=1.-smoothstep(vec2(.9),vec2(1.),abs(p));
    return texture(picture,p*.5+.5)*edge.x*edge.y;
  }
  // Resolve the narrow roof lights along the reflection ray. A cubemap
  // reduces these slits to a few texels and stair-steps their long edges.
  const float roofRadius=5.65;
  vec3 slit(vec2 hit,float footprint,vec4 opening,vec3 tint){
    float along=roofRadius*max(0.,abs(hit.x-opening.x)-opening.y);
    float across=hit.y-opening.z;
    float width=opening.w;
    float variance=width*width+footprint*footprint;
    float d=(along*along+across*across)/variance;
    return tint*width*inversesqrt(variance)*(.76*exp(-1.35*d)+.115*exp(-.17*d));
  }
  vec3 roof(vec3 from,vec3 ray){
    float a=max(.0001,dot(ray.xz,ray.xz)), b=dot(from.xz,ray.xz);
    float t=(sqrt(b*b+a*(roofRadius*roofRadius-dot(from.xz,from.xz)))-b)/a;
    vec3 p=from+ray*t;
    float footprint=min(.32,.55*length(fwidth(p)));
    float angle=atan(p.z,-p.x);
    vec2 hit=vec2(angle<0.?angle+6.2831853:angle,p.y);
    return slit(hit,footprint,vec4(.69,.41,3.3,.082),vec3(.14,1.65,4.25))
          +slit(hit,footprint,vec4(2.075,.355,3.4,.058),vec3(4.1,1.88,.34))
          +slit(hit,footprint,vec4(2.615,.125,3.4,.048),vec3(2.7,1.16,.18))
          +slit(hit,footprint,vec4(3.95,.59,-2.7,.046),vec3(.055,.55,2.25));
  }
  vec3 mirrored(vec3 from,vec3 way,vec4 operatorLight){
    vec3 ray=way*vec3(-1.,1.,1.);
    vec3 c=textureLod(around,ray,1.5).rgb+roof(from,way);
    // Only the front skin of the glass catches the camera. The reader is
    // nearer to the sphere and can obscure the camera in its reflection.
    // Both globes illuminate the wings until their first light fades.
    // Roll off the little red tally lamp without clipping its colour.
    vec3 reflected=operatorLight.rgb*vec3(1.16,1.42,1.68)*(2.2+3.*ember);
    float peak=max(max(reflected.r,reflected.g),reflected.b);
    c=c*(1.-operatorLight.a)+reflected/(1.+.23*peak);
    if(shows>0.){
      vec4 one=seenIn(twin,toTwin,twinAt,from,way), two=seenIn(reader,toReader,readerAt,from,way);
      c=(c+one.rgb*shows*.72)*(1.-two.a)+two.rgb*12.;
    }
    return c;
  }
  void main(){
    vec3 way=normalize(at-cameraPosition), n=normalize(outward);
    float level=clamp(-dot(way,n),0.,1.);
    float f=wetReflection(level,1.76,.012);
    vec3 light=mirrored(at,reflect(way,n),reflectionOfOperator(at,n,.006))*f;
    ${engrave(`
    // Trace the return from the inner polish of the near wall through
    // sapphire. The thin glass picks up the room but not another operator.
    float radius=length(at-middle), inside=radius-.013;
    vec3 ray=refract(way,n,1.333/1.76);
    float chord=-radius*dot(n,ray);
    vec3 hit=at-middle+ray*(chord-sqrt(max(0.,chord*chord+inside*inside-radius*radius)));
    vec3 bounce=reflect(ray,normalize(hit));
    float outwards=dot(hit,bounce);
    vec3 face=hit+bounce*(sqrt(outwards*outwards+radius*radius-inside*inside)-outwards);
    vec3 back=refract(bounce,-normalize(face),1.76/1.333);
    vec3 safeRay=dot(back,back)>.1 ? back : reflect(way,n);
    light+=mirrored(middle+face,safeRay,vec4(0.))*vec3(.08,.109,.12)*f*(1.-f);
    `)}
    // The far wall is a hollow mirror. What it shows is weaker and stands on its head.
    vec3 in_=way, far=at+in_*2.*level*length(at-middle), m=normalize(middle-far);
    light+=mirrored(far,reflect(in_,m),vec4(0.))*f*.16*(1.-f);
    // Towards the rim one looks through more and more glass. It is a little green, and dims what lies behind.
    float through=1.-smoothstep(.0,.40,level), body=wall*(1.-level);
    light+=vec3(.003,.0145,.033)*pow(1.-level,2.5);
    // The skylight catches only the near left arc of the dark sphere.
    float arc=smoothstep(.48,.86,-n.x)*(1.-smoothstep(.08,.56,abs(n.y-.06)));
    light+=vec3(.006,.052,.132)*skylight*arc*pow(1.-level,3.);
    color=vec4(light,clamp(.55*through*through+f*.8+.03*body,0.,.96));
  }`;

/** A bronze hand of twelve fingers above and below each ball, and the stems that hold them. */
function holders(scene, radius, places) {
  const metal = bronze(), finger = new T.CatmullRomCurve3([.10, .22, .36, .50].map((a, i) => new T.Vector3(Math.sin(a)*(radius+.045-.01*i), -Math.cos(a)*(radius+.045-.01*i), 0)));
  const claw = new T.TubeGeometry(finger, opticsSize(20,84), .021, opticsSize(8,32)), pad = new T.SphereGeometry(.042, opticsSize(16,64), opticsSize(10,40)).translate(Math.sin(.50)*(radius+.020), -Math.cos(.50)*(radius+.020), 0);
  const dish = new T.LatheGeometry([[.0,.02],[.20,.02],[.30,.045],[.34,.075],[.33,.105],[.24,.10],[.17,.13],[.10,.20],[.055,.34],[.05,.9],[.075,.93],[.075,.98],[.045,1.01],[.045,2.1]].map(([r, y]) => new T.Vector2(r, -(radius+y))), 64);
  const band = new T.TorusGeometry(Math.sin(.36)*(radius+.06), .016, 8, 96).rotateX(Math.PI/2).translate(0, -Math.cos(.36)*(radius+.06), 0);
  const upside = [0, Math.PI], count = places.length*2;
  const stand = (pose, i) => { pose.position.copy(places[i >> 1]); pose.rotation.set(upside[i&1], 0, 0); };
  copies(scene, dish, metal, count, stand);
  copies(scene, band, metal, count, stand);
  for (const part of [claw, pad]) copies(scene, part, metal, count*12, (pose, i) => { stand(pose, Math.floor(i/12)); pose.rotation.order = 'XYZ'; pose.rotateY(tau*(i%12)/12); });
}

export async function createGlass(scene, { renderer, radius, bright, dark, astronomer, web, galaxy }) {
  const operator = await recordingMirror(renderer);
  holders(scene, radius, [bright, dark]);
  const around = new T.WebGLCubeRenderTarget(opticsSize(512,1024), { type:T.HalfFloatType, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter });
  const all = new T.CubeCamera(.1, 40, around);
  const reflected = size => new T.WebGLRenderTarget(size,size,{
    type:T.HalfFloatType, samples:4, generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter,
  });
  const twin = reflected(640), reader = reflected(512);
  const toTwin = new T.PerspectiveCamera(50, 1, .1, 20), toReader = new T.PerspectiveCamera(44, 1, .1, 20);
  toTwin.position.copy(dark); toTwin.lookAt(bright);
  toReader.position.copy(dark);
  toTwin.updateMatrixWorld();
  const matrixOf = eye => new T.Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
  const shared = { around:{value:around.texture}, twin:{value:twin.texture}, reader:{value:reader.texture}, toTwin:{value:matrixOf(toTwin)}, toReader:{value:matrixOf(toReader)}, twinAt:{value:bright}, readerAt:{value:astronomer.position} };
  const shape = new T.SphereGeometry(radius, opticsSize(128,384), opticsSize(80,240));
  const sheet = webSheet(web, { wall:shape });
  sheet.renderOrder = 5;
  sheet.onBeforeRender = (card, _, seenBy) => web.gather(card, seenBy);
  scene.add(sheet);
  const balls = [bright, dark].map((at, i) => {
    const ball = new T.Mesh(shape, new T.ShaderMaterial({
      glslVersion:T.GLSL3, vertexShader, fragmentShader, transparent:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
      uniforms:{ ...shared, ...operator.uniforms, ember:sheet.material.uniforms.ember, middle:{value:at}, shows:{value:i}, skylight:{value:0}, wall:{value:1} },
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

  // The first frame requested may be anywhere in the take. Bake only
  // the static room, illuminated by the same pair of lamps on every seek.
  function paintRoom() {
    const lights = scene.children.filter(it => it.isPointLight);
    const before = lights.map(light => ({ intensity:light.intensity, color:light.color.clone() }));
    const moving = [sheet, galaxy, astronomer].filter(item => item.visible);
    try {
      lights.forEach((light, i) => {
        light.intensity = i ? 1 : 10;
        light.color.set(i ? 0x348eff : 0xffcf88);
      });
      for (const it of moving) it.visible = false;
      all.position.set(0, 0, -2.4);
      all.update(renderer, scene);
      surrounded = true;
    } finally {
      for (const it of moving) it.visible = true;
      lights.forEach((light, i) => {
        light.intensity = before[i].intensity;
        light.color.copy(before[i].color);
      });
    }
  }

  function paintReflections() {
    const [from] = web.uniforms, [to] = own.uniforms;
    for (const name of ['growth','ignite','hollow']) to[name].value = from[name].value;
    to.slice.value.set(dark.distanceTo(bright), radius*.5);
    for (const name of ['position','quaternion','scale']) own.clouds[0][name].copy(web.clouds[0][name]);
    renderer.setRenderTarget(twin);
    own.gather(renderer, toTwin);
    const home = galaxy.parent, usual = galaxy.brightness.value;
    try {
      other.add(galaxy);
      renderer.clear();
      // Its light has to be seen beside that of the whole web in a mirror that shows it so small.
      galaxy.brightness.value = usual*2.5;
      renderer.render(other, toTwin);
    } finally {
      galaxy.brightness.value = usual;
      home.add(galaxy);
    }
    // The astronomer alone, lit as in the room.
    toReader.lookAt(astronomer.position);
    toReader.updateMatrixWorld();
    shared.toReader.value.copy(matrixOf(toReader));
    const others = scene.children.filter(it => it.visible && !it.isLight && it !== astronomer), ground = scene.background;
    try {
      for (const it of others) it.visible = false;
      scene.background = null;
      renderer.setRenderTarget(reader);
      renderer.clear();
      renderer.render(scene, toReader);
    } finally {
      scene.background = ground;
      for (const it of others) it.visible = true;
    }
  }

  /** Paints what the glass mirrors at this moment. */
  function mirror(camera, time) {
    const distance = Math.min(camera.position.distanceTo(bright), camera.position.distanceTo(dark))-radius;
    // Taper the faint reflection before the lens enters the model.
    operator.update(camera, time, T.MathUtils.smoothstep(distance, .55, 1.85), distance);
    // Seeking back to the unlit globes must not retain the later reflections.
    balls[1].material.uniforms.skylight.value = T.MathUtils.smoothstep(time,12.6,14.3);
    balls[1].material.uniforms.shows.value = time > 10 ? 1 : 0;
    const moment = film.ultra ? time : Math.floor(time*often);
    if (surrounded && (time <= 10 || moment === painted)) return;
    const hidden = balls.filter(ball => ball.visible);
    try {
      for (const ball of hidden) ball.visible = false;
      if (!surrounded) paintRoom();
      if (time > 10) {
        transparentPass(renderer, paintReflections);
        painted = moment;
      }
    } finally {
      for (const ball of hidden) ball.visible = true;
    }
  }
  return {
    mirror, light:sheet.material.uniforms,
    /** SHUT 1: of the room nothing at all is seen through the bright one any more. */
    close(shut) { balls[0].userData.inside.opacity = .965+.035*shut; },
    setFineness(fineness) {
      own.setFineness(film.ultra ? 2 : Math.max(0, fineness-1));
      often = [10, 20, 60][fineness];
      painted = undefined;
      twin.setSize(...Array(2).fill([256, 420, opticsSize(640,1536)][fineness]));
      reader.setSize(...Array(2).fill([192, 320, opticsSize(512,1280)][fineness]));
    },
    dispose() { for (const it of [around, twin, reader]) it.dispose(); own.dispose(); operator.dispose(); },
  };
}
