// Exercise the film's WebGL optics with a flat field and a small moving lamp.
// Measure light instead of pinning a particular composition or noise pattern.
const { test, expect } = require('@playwright/test');
const { graphicsLaunchOptions } = require('../scripts/chromium-launch-options');

test.use({ launchOptions: graphicsLaunchOptions() });

async function photograph(page, experiment, macro = false) {
  const errors = [];
  page.on('console', entry => { if (entry.type() === 'error') errors.push(entry.text()); });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/games/stargazer/');
  const frames = await page.evaluate(async ({ experiment, macro }) => {
    const T = await import('/js/vendor/three/0.185.1/three.module.min.js');
    const { blur } = await import('/js/voidbound/other-astronomers/light-blur.mjs');
    const { pass } = await import('/js/voidbound/other-astronomers/light-pass.mjs');
    const renderer = new T.WebGLRenderer();
    const width = 640, height = 360;
    const field = new Float32Array(width*height*4);
    const picture = new T.DataTexture(field,width,height,T.RGBAFormat,T.FloatType);
    function distantField() {
      const lens = blur(true);
      lens.resize(width,height);
      // The whole target is behind the focus, so all of the disc is in the far image.
      const distances = new T.DataTexture(new Uint8Array(width*height).fill(255),width/2,height/2);
      distances.needsUpdate = true;
      const print = pass('in vec2 at; uniform sampler2D image; out vec4 pixel; void main(){ pixel=texture(image,at); }',{ image:lens.far });
      const target = new T.WebGLRenderTarget(width/2,height/2,{ depthBuffer:false });
      return { target, resources:[distances,print,lens], draw() {
        lens.halve(renderer,{ picture,distances,lens:new T.Vector3(.05,.036,.036) });
        lens.draw(renderer,2);
        print.draw(renderer,target);
      }};
    }
    async function behindGlass() {
      const { macroLens } = await import('/js/voidbound/other-astronomers/glass-lens.mjs');
      const camera=new T.PerspectiveCamera(55,16/9,.01,50);
      camera.userData.focus=.18;
      const world=new T.Scene(), panes=new T.Scene(), sparks=new T.Scene();
      const plane=new T.PlaneGeometry(2,2);
      const source=new T.ShaderMaterial({
        uniforms:{ field:{ value:picture } },
        vertexShader:'void main(){gl_Position=vec4(position.xy,.99,1.);}',
        fragmentShader:'uniform sampler2D field; void main(){gl_FragColor=texelFetch(field,ivec2(gl_FragCoord.xy),0);}',
      });
      const light=new T.Mesh(plane,source);
      light.frustumCulled=false;
      world.add(light);
      const lens=macroLens({ world, panes, sparks, camera });
      const target=new T.WebGLRenderTarget(width,height);
      return { target, resources:[plane,source,lens], draw() {
        renderer.setRenderTarget(target);
        renderer.render(lens.scene,camera);
      }};
    }
    const { target, resources, draw }=macro ? await behindGlass() : distantField();
    const pixels = new Uint8Array(target.width*target.height*4);
    function read(x) {
      field.fill(18/255);
      if (x === 'bad') {
        field.set([NaN,Infinity,-Infinity],4*(height/2*width+width/2));
      } else if (x === 'negative') {
        // A subpixel edge used to return negative irradiance in the reef.
        field.set([-29,-4,-4],4*(height/2*width+width/2));
      } else if (typeof x === 'number') {
        for (let y=height/2-3;y<height/2+3;y++) {
          for (let i=Math.max(0,x-3);i<x+3;i++) field.set([1,1,1],4*(y*width+i));
        }
      }
      picture.needsUpdate = true;
      draw();
      renderer.readRenderTargetPixels(target,0,0,target.width,target.height,pixels);
      let low=255, high=0;
      for (let i=0;i<pixels.length;i++) if (i%4!==3) {
        low=Math.min(low,pixels[i]);
        high=Math.max(high,pixels[i]);
      }
      return { low, high };
    }
    const result=experiment.map(read);
    if (renderer.getContext().getError()) throw Error('Could not read the test exposure');
    for (const item of [picture,...resources,target,renderer]) item.dispose();
    return result;
  }, { experiment, macro });
  expect(errors).toEqual([]);
  return frames;
}

for (const macro of [false,true]) {
  test(`one invalid sample cannot spoil an even field ${macro ? 'behind the glass' : 'in the far image'}`, async ({ page }) => {
    const [plain,...damaged]=await photograph(page,['flat','bad','negative'],macro);
    expect(plain.low).toBeGreaterThanOrEqual(17);
    expect(plain.high).toBeLessThanOrEqual(19);
    for (const frame of damaged) {
      expect(frame.low).toBeGreaterThanOrEqual(plain.low-1);
      expect(frame.high).toBeLessThanOrEqual(plain.high+1);
    }
  });
}

test('a blurred lamp crossing the frame edge fades without a flash', async ({ page }) => {
  const [plain,centre,...exit]=await photograph(page,['flat',320,7,6,5,4,3,2,1,0,-1,-2,-3]);
  const contrast=centre.high-plain.high;
  expect(contrast).toBeGreaterThan(5);
  expect(exit[0].high).toBeGreaterThan(plain.high+contrast/2);
  expect(exit.at(-1).high).toBeLessThanOrEqual(plain.high+1);
  // A shift of one pixel across a six-pixel source must not abruptly add
  // half the entire contrast of a fully visible lamp in a single frame.
  for (let i=1;i<exit.length;i++) {
    expect(exit[i].high-exit[i-1].high,'brightness jump at '+(7-i)+'px').toBeLessThan(contrast/2);
  }
});
