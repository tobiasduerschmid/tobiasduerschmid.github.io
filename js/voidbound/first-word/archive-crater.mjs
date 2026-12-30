// The crater around the clear floor, far behind the two people: rows of monoliths, the rim behind them, and over it the sky with the galaxy and the ship. The painter of the library has painted it all around from the place where they kneel, see
// tools/crater_around.mjs, so every direction in it is the true one, and the cuts to the library fit. The nearest stones stand more than two kilometres away: nothing in it shifts when our camera moves by a few metres.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { soft } from '../cold-plates-cameras.mjs';
import { afterglow } from './glass-scenes.mjs';
import { real, shaft } from './glass-measures.mjs';
import { answer, bitmap } from '../other-astronomers/assets.mjs';

/** The clear floor: half its width up to its frame, and how wide the rim is in which it is ground like a lens. In metres. */
const half = shaft.half-.08, rim = .95;
const film = name => new URL(`../../../assets/voidbound/film/first-word-archive-crater-${name}`, import.meta.url).href, mix = (a, b, share) => a+(b-a)*share;

/**
 * How bright each of them is AFTER so many seconds, beside the night of the landing: the blue light that the stones have STORED, the SKY, and the LAND in the light of the stars.
 */
function lightsAt(after, { scenes, when }) {
  // The flash of the landing has filled the stones. In the dark at the door our eyes find the galaxy.
  if (after < scenes.lock) return { stored:1, sky:2.3, land:1 };
  // While the two are in the hall this light dies away. From there one sees stones and sky through dust and through gas that shines itself, so both have to be strong.
  if (after < when.home) return { stored:mix(1, .68, soft(after, scenes.lock, when.there)), sky:12, land:1 };
  // Beside the bright case we see less of the sky. At the end it is the night in which the last burst begins: the light of the stones is gone, and the land is black.
  const ending = 1-afterglow(after);
  return { stored:mix(.48, .009, ending), sky:mix(.75, .55, ending), land:mix(1, .08, ending) };
}

/** For shaders: inRim(way) says where somebody at cameraPosition, under the clear floor, looks through it: 0 as far as the pane is flat, and 1 where it ends. AT is the place, from the middle of the pane. */
const paneLook = `
float inRim(vec3 way,out vec2 at) {
  at=cameraPosition.xz-way.xz*cameraPosition.y/max(way.y,1e-3);
  vec2 q=max(abs(at)-${real(half-rim)},0.)*${real(1/rim)}; q*=q; return pow(dot(q,q),.25);
}`;

function createPicture(byStars, blue) {
  const material = new T.ShaderMaterial({
    depthWrite:false, uniforms:{ craterByStars:{ value:byStars }, craterBlue:{ value:blue }, stored:{ value:1 }, sky:{ value:1 }, land:{ value:1 } },
    // It lies behind everything else, on the last plane that the camera sees.
    vertexShader:'varying vec3 way; void main(){ vec4 far_=inverse(projectionMatrix)*vec4(position.xy,1.,1.); way=mat3(inverse(viewMatrix))*(far_.xyz/far_.w); gl_Position=vec4(position.xy,1.,1.); }',
    fragmentShader:`varying vec3 way; uniform sampler2D craterByStars, craterBlue; uniform float stored, sky, land; ${paneLook}
      void main() {
        vec3 look=normalize(way), d=look; float open_=1., under=step(cameraPosition.y,0.);
        if (under>0.) {
          // Under the floor one looks out only through its clear pane, and that lets less and less through the flatter one looks along it.
          vec2 at; float r=inRim(d,at); open_=step(0.,d.y)*(1.-smoothstep(.96,1.,r))*(1.-pow(1.-max(d.y,0.),4.)); r=min(r,1.);
          // Towards its rim it is ground like the lens in a door, which bends the look outwards down to the horizon. So whoever is in the hall sees the blue stones of the crater stand all around the window.
          d=normalize(mix(d,vec3(at.x,.02*length(at),at.y)/max(length(at),1e-3),r*sqrt(r)));
        }
        // The picture closes at one side, where the graphics card would take its coarsest copy, so it is told which one: that with one point for each point of the sheet.
        vec2 on=vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5); float coarse=log2(max(1.,float(textureSize(craterByStars,0).x)*.15915494*max(length(dFdx(d)),length(dFdy(d)))));
        // Both pictures keep the third root of the light, and the blue one is black where there is sky. The weaker this light, the paler it is, as the painter of the library has it.
        vec3 c=textureLod(craterByStars,on,coarse).rgb; float kept=textureLod(craterBlue,on,coarse).r, b=max(0.,(kept-.12)/.88)*pow(stored,.3333);
        // In the dark of the hall our eyes find the galaxy, and between its clouds the sky stays black. Where the rim squeezes them hard we show less of sky and land, or the galaxy would run round the window as a bright line.
        c*=c*c; float g=dot(c,vec3(.3,.5,.2)), found=mix(1.,g*g/(g*g+1e-4)/(1.+20.*g),under), squeezed=max(0.,length(fwidth(d))/max(length(fwidth(look)),1e-6)-3.);
        gl_FragColor=vec4((c*mix(sky*found,land,smoothstep(.03,.09,kept))/(1.+.25*squeezed*squeezed)+1.8*b*b*b*mix(vec3(.080,.32,1.),vec3(.008,.125,1.),b))*open_,1.);
      }`,
  });
  return Object.assign(new T.Mesh(new T.PlaneGeometry(2, 2), material), { frustumCulled:false, renderOrder:-100 });
}
/** The brighter stars, as points: in the picture they would be soft spots. NUMBERS has six for each: heading, rise, how much light, and its colour. */
function createStars(numbers) {
  const many = numbers.length/6, places = new Float32Array(3*many), lights = new Float32Array(3*many), shape = new T.BufferGeometry();
  for (let i = 0; i < many; i++) {
    const [heading, rises, much, ...colour] = numbers.subarray(6*i, 6*i+6), a = (heading/65535-.5)*2*Math.PI, b = (rises/65535-.5)*Math.PI;
    places.set([Math.cos(b)*Math.cos(a), Math.sin(b), Math.cos(b)*Math.sin(a)], 3*i);
    lights.set(colour.map(v => 8*(much/65535)**2*v/65535), 3*i);
  }
  shape.setAttribute('position', new T.BufferAttribute(places, 3));
  shape.setAttribute('light', new T.BufferAttribute(lights, 3));
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending, uniforms:{ sheet:{ value:1080 }, sky:{ value:1 } },
    // A star is so far away that it is only a point, whatever the lens. Its light is spread over a few points of the sheet, and in a longer lens there is more of it.
    vertexShader:`attribute vec3 light; uniform float sheet; varying vec3 much; varying float wide; uniform float sky; ${paneLook} void main(){
      float across=.5*projectionMatrix[1][1]*sheet/1000.; vec2 at; wide=.72*max(1.,sheet/1080.);
      // From below one sees those that stand over the flat part of the pane.
      much=light*sky*(cameraPosition.y<0. ? .6*step(0.,position.y)*(1.-smoothstep(0.,.25,inRim(position,at))) : 1.)*across*across/(6.2832*wide*wide); gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww; gl_PointSize=6.*wide+1.; }`,
    fragmentShader:'varying vec3 much; varying float wide; void main(){ vec2 q=(gl_PointCoord-.5)*(6.*wide+1.); gl_FragColor=vec4(much*exp(-.5*dot(q,q)/(wide*wide)),1.); }',
  });
  return Object.assign(new T.Points(shape, material), { frustumCulled:false, renderOrder:-99 });
}

/**
 * What metal and glass on the clear floor mirror, as an `envMap`: the crater all around as it is beside the case, and what is near and lit there: the two white suits, seen from the case, and the ground under her lamp. PICTURE is that of createPicture.
 */
function mirroredFrom(renderer, picture, lights) {
  const scene = new T.Scene(), maker = new T.PMREMGenerator(renderer), spots = [[-.50, .72, -.46, .34, [.30, .33, .38]], [-.44, 1.02, -.44, .15, [.42, .45, .50]], [.42, .78, -.66, .30, [.11, .13, .17]], [.42, 1.10, -.66, .15, [.16, .18, .22]], [.66, .02, .16, .14, [.9, 1., 1.1]]];
  for (const [name, value] of Object.entries(lights)) picture.material.uniforms[name].value = value;
  scene.add(picture, ...spots.map(([x, y, z, wide, colour]) => { const spot = new T.Mesh(new T.SphereGeometry(wide, 20, 14), new T.MeshBasicMaterial({ color:new T.Color(...colour) })); spot.position.set(x, y, z); return spot; }));
  const { texture } = maker.fromScene(scene, 0, .05, 100, { size:256, position:new T.Vector3(0, .12, 0) });
  for (const { geometry, material } of scene.children.slice(1)) { geometry.dispose(); material.dispose(); }
  maker.dispose();
  return texture;
}

let mirrored;
/** The same picture for everybody who has metal on the clear floor, as soon as the crater has been made. */
export const mirroredByMetal = () => mirrored ?? null;

/** KIT is that of archive-set.mjs. */
export async function createCrater({ renderer, rest, times }) {
  const { scenes, when } = times;
  const [byStars, blue, numbers] = await Promise.all([bitmap(film('stars.webp')), bitmap(film('blue.webp')), answer(film('stars.bin')).then(file => file.arrayBuffer())]);
  // Only one of its colours is used, so the graphics card keeps only one.
  blue.format = T.RedFormat;
  for (const map of [byStars, blue]) {
    Object.assign(map, { wrapS:T.RepeatWrapping, minFilter:T.LinearMipmapLinearFilter, magFilter:T.LinearFilter, generateMipmaps:true });
    renderer.initTexture(map);
    await rest();
  }
  const root = new T.Group(), picture = createPicture(byStars, blue), stars = createStars(new Uint16Array(numbers)), size = new T.Vector2();
  mirrored = mirroredFrom(renderer, picture, lightsAt(when.there+1, times));
  root.add(picture, stars);
  return {
    root,
    live(after) {
      // One sees it while they kneel on the clear floor, and out of the hall whenever no star burns in its window: between the two flashes, and after the last one. Before the first one nothing may break the black.
      root.visible = after < scenes.lock || (after > when.moonlit-.5 && after < when.again+.4) || after > when.goes;
      for (const [name, value] of Object.entries(lightsAt(after, times))) for (const { material } of [picture, stars]) if (material.uniforms[name]) material.uniforms[name].value = value;
      stars.material.uniforms.sheet.value = renderer.getDrawingBufferSize(size).y;
    },
    dispose() { for (const map of [byStars, blue, mirrored]) map.dispose(); for (const { geometry, material } of [picture, stars]) { geometry.dispose(); material.dispose(); } },
  };
}
