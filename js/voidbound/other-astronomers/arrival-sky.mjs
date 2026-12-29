// The crater of the library far below, drawn by the painter of clip 3 on a sheet of its own, and laid behind everything that flies.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { nextPicture as breath } from './light-prepare.mjs';
import { createValley } from './library/library-valley.mjs';
import { preloadPass } from '../shader-program.mjs';
import { filmCurve } from './light-curve.mjs';
import { place } from './set.mjs';
import { ease } from './sea.mjs';

/** The painter covers its sheet completely. Here it leaves the sky open, so that our Milky Way stands behind the rim. */
const openSky = (gl, source, ...more) => preloadPass(gl, source.replace('*shown+grain/255.,1.);','*shown+grain/255.,texture(scene,uv).a);'), ...more);

/** HEADING is the way of the ship's bow in the crater's own compass, in degrees, and ABOVE the place of our origin over its floor, in kilometres. SMALL halves its maps. */
export async function createCrater(parent, { heading, above, small }) {
  const film = document.createElement('canvas');
  film.width = 1920;
  film.height = 1080;
  // The foreground pass already has the full ship. Only bake the landscape here.
  const gl = film.getContext('webgl2',{ alpha:true, antialias:false, preserveDrawingBuffer:true }), library = createValley(gl,openSky,{ small, shipInSky:false });
  for (let start = performance.now(); !library.advance();) {
    if (performance.now()-start < 6) continue;
    await breath();
    start = performance.now();
  }
  const image = new T.CanvasTexture(film);
  image.colorSpace = T.SRGBColorSpace;
  image.generateMipmaps = false;
  image.minFilter = T.LinearFilter;
  const uniforms = { valley:{ value:image }, after:{ value:image }, toValley:{ value:new T.Matrix3() }, toAfter:{ value:new T.Matrix3() }, passed:{ value:0 }, kept:{ value:false }, opening:{ value:new T.Vector2() },
    crest:{ value:0 }, up:{ value:new T.Vector2() }, facing:{ value:0 } };
  const behind = new T.ShaderMaterial({
    uniforms, depthWrite:false, transparent:true, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:'varying vec2 at; void main(){ at=uv; gl_Position=vec4(position.xy,1.,1.); }',
    // The library is already developed. This takes it back into light, so that it leaves our lens as it was approved.
    fragmentShader:`uniform sampler2D valley, after; uniform mat3 toValley, toAfter; uniform float crest, passed, facing; uniform bool kept; uniform vec2 up, opening; varying vec2 at; ${filmCurve}
      float rock(float x){ float i=floor(x), f=x-i; f*=f*(3.-2.*f); return mix(fract(sin(i*91.7)*4371.3),fract(sin((i+1.)*91.7)*4371.3),f); }
      vec4 seen(vec2 p){
        if(!kept) return texture2D(valley,p);
        vec3 way=vec3((p*2.-1.)*opening,-1.), a=toValley*way, b=toAfter*way;
        vec4 c=mix(texture2D(valley,.5-.5*a.xy/a.z),texture2D(after,.5-.5*b.xy/b.z),passed);
        return vec4(c.rgb*c.rgb,c.a);
      }
      void main(){
        vec4 c=seen(at); vec3 light=undeveloped(c.rgb);
        // The star stands behind the far rim. Its light comes over the crest where the rock lies low or turns towards it, and runs a little way down the slope.
        if(crest > 0. && c.a > 0.){
          float around=facing+atan((at.x*2.-1.)*opening.x), lies=rock(around*17.)*.6+rock(around*46.+9.)*.4, reached=smoothstep(.46,.86,lies);
          float edge=1.-seen(at+up*1.3).a, slope=1.-seen(at+up*mix(5.,16.,rock(around*90.))).a, stone=dot(c.rgb,vec3(.4,.4,.2));
          light+=crest*vec3(1.,.46,.13)*reached*(1.15*edge*(.35+.65*rock(around*230.))+slope*(.05+7.*stone));
        }
        gl_FragColor=vec4(light*c.a,c.a);
      }`,
  });
  const backdrop = place(parent,new T.PlaneGeometry(2,2),behind), turn = heading*Math.PI/180, c = Math.cos(turn), s = Math.sin(turn);
  backdrop.renderOrder = -50;
  backdrop.frustumCulled = false;
  const toCrater = ([x,y,z]) => [x*c-z*s,y,x*s+z*c];

  /** Draws on the film what CAMERA sees of the crater. The light spreads over the stones while REACHED goes from 0 to 1. */
  function expose(camera, seconds, reached) {
    const m = camera.matrixWorld.elements, at = camera.position, eye = toCrater([at.x/1000,at.y/1000,at.z/1000]).map((v,i) => v+above[i]);
    const look = [0,4,8].flatMap(i => toCrater([m[i],m[i+1],m[i+2]])), open = gl.clearColor;
    // The valley consumes three basis vectors, not a projection matrix.
    // Fold the off-centre lens into the two projected dot products.
    const p = camera.projectionMatrix.elements;
    for (let i = 0; i < 3; i++) {
      look[i] += look[i+6]*p[8]/p[0];
      look[i+3] += look[i+6]*p[9]/p[5];
    }
    gl.clearColor = (r,g,b) => open.call(gl,r,g,b,0);
    library.draw(seconds,{},{
      camera:{ eye, look, focal:450*camera.projectionMatrix.elements[5] },
      plates:[0,.338,1], dawn:[.62,-.785,-5+14*ease(-.18,1.13,reached),5.5], returned:.17+.09*reached, rake:[.42,.48,-.77], deep:2.3, golden:.8,
      night:.86, star:.22, stars:0, shines:.16, falls:0,
    });
    delete gl.clearColor;
    image.needsUpdate = true;
  }

  // It is dear to draw 2,584 stones for every picture. The crater is ten kilometres away and we move two hundred metres, so we take
  // pictures beforehand, each a little wider than needed, and later only turn them and fade from one to the next.
  const album = [];
  /** Takes a picture for each of the MOMENTS, { camera, seconds, reached }. */
  async function remember(renderer, moments) {
    const stage = new T.Scene(), eye = new T.OrthographicCamera(-1,1,1,-1,0,1);
    const copy = new T.ShaderMaterial({ uniforms:{ image:{ value:image } }, depthTest:false, depthWrite:false, blending:T.NoBlending, toneMapped:false,
      vertexShader:'varying vec2 at; void main(){ at=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader:'uniform sampler2D image; varying vec2 at; void main(){ vec4 c=texture2D(image,at); gl_FragColor=vec4(sqrt(c.rgb),c.a); }' });
    const sheet = place(stage,new T.PlaneGeometry(2,2),copy);
    for (const moment of moments) {
      const target = new T.WebGLRenderTarget(film.width,film.height,{ depthBuffer:false }), before = renderer.getRenderTarget();
      expose(moment.camera,moment.seconds,moment.reached);
      renderer.setRenderTarget(target);
      renderer.render(stage,eye);
      renderer.setRenderTarget(before);
      album.push({ ...moment, target });
      await breath();
    }
    sheet.geometry.dispose(); copy.dispose();
  }
  const turned = new T.Matrix4(), lens = new T.Matrix3();
  /** From the ways of CAMERA to the places on a kept picture. */
  function onPicture(matrix, camera, kept) {
    const { elements:p } = kept.camera.projectionMatrix;
    matrix.setFromMatrix4(turned.copy(kept.camera.matrixWorld).setPosition(0,0,0).transpose().multiply(new T.Matrix4().extractRotation(camera.matrixWorld)));
    matrix.premultiply(lens.set(p[0],0,0, 0,p[5],0, 0,0,1));
  }

  /** The crater behind everything that CAMERA sees, with the light on its far CREST. */
  function draw(camera, seconds, reached, crest) {
    const m = camera.matrixWorld.elements, { elements:p } = camera.projectionMatrix, roll = Math.atan2(m[1],m[5]);
    uniforms.kept.value = album.length > 1 && seconds >= album[0].seconds;
    if (uniforms.kept.value) {
      const i = Math.min(album.length-2,Math.max(0,album.findLastIndex(kept => kept.seconds <= seconds))), [a,b] = [album[i],album[i+1]];
      onPicture(uniforms.toValley.value,camera,a);
      onPicture(uniforms.toAfter.value,camera,b);
      uniforms.valley.value = a.target.texture;
      uniforms.after.value = b.target.texture;
      uniforms.passed.value = Math.min(1,Math.max(0,(seconds-a.seconds)/(b.seconds-a.seconds)));
    } else {
      expose(camera,seconds,reached);
      uniforms.valley.value = image;
    }
    uniforms.opening.value.set(1/p[0],1/p[5]);
    uniforms.crest.value = crest;
    uniforms.facing.value = Math.atan2(-m[10],-m[8]);
    // One pixel of a picture 1920 wide upwards, however the camera is rolled.
    uniforms.up.value.set(Math.sin(roll)/1920,Math.cos(roll)/1080);
  }
  /** The film becomes so many pixels WIDE. */
  function measure(width) {
    if (film.width === width) return;
    film.width = width; film.height = width*9/16;
    image.dispose();
  }
  return { backdrop, draw, measure, remember, dispose() { album.forEach(kept => kept.target.dispose()); library.release(); image.dispose(); gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
}
