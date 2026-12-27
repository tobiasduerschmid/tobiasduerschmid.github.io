// The second observatory. It hangs under the ice of the pole, in daylight that has come through metres of ice: white where the ice is thin, green where it is thick, dark under drifts of snow.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { model, picture } from './assets.mjs';
import { ground } from './detector-ground.mjs';
import { laid } from './detector-light.mjs';
import { createSwimmer } from './swimmer.mjs';
import { sequence } from './sea.mjs';
import { shafts } from './detector-water.mjs';
import { standing } from './detector-array.mjs';

/** How strongly the sun comes through. It grows while we look. */
const sunlight = { polarNow:{ value:1 } };

/** Height of the liquid in the bowl, and the size of the bowl, as in tools/models/deep-ice.py. */
const LEVEL = -7.6, BOWL = 1.95;

/** GLSL: what one sees when one looks through this water in a direction, and what it leaves of a colour. */
const polarWater = /* glsl */`
  vec3 polarSea(float up) {
    vec3 level = vec3(.006,.050,.088);
    return up > 0. ? mix(level,vec3(.040,.185,.235),smoothstep(0.,.6,up)) : mix(level,vec3(.0007,.0070,.0190),smoothstep(0.,.75,-up));
  }
  /* The ice as one sees it in a mirror, or as light that falls on something: bright above, with darker drifts, nothing below. */
  vec3 polarSky(vec3 d) {
    float drift = .72+.28*sin(d.x*5.+1.7*sin(d.z*4.))*sin(d.z*6.+1.3);
    return mix(polarSea(d.y)*.9,vec3(.60,.94,.98)*drift,smoothstep(.12,.62,d.y));
  }
  vec3 polarLoss(vec3 colour, vec3 from, vec3 to) {
    vec3 way = to-from; float d = length(way);
    return colour*exp(-d*vec3(.050,.019,.016))+polarSea(way.y/d)*(1.-exp(-d*.030));
  }
  const vec3 polarSun = vec3(-.4196,.7993,-.4296), polarLamp = vec3(1.,.50,.165);
  // The sun stands low. One great shaft of it comes through the seam in the ice and falls across the flower into the bowl.
  uniform float polarNow; const vec3 polarCrack = vec3(-6.4,-.5,2.3), polarFall = vec3(.6640,-.7090,-.2375), polarGold = vec3(1.,.60,.36);
  float polarBeam(vec3 p) {
    vec3 q = p-polarCrack; float t = dot(q,polarFall), d = length(q-polarFall*t)/(1.05+.045*t);
    return polarNow*smoothstep(1.,.25,d)*smoothstep(-.6,.3,t)*exp(-max(0.,t)*.035);
  }
`;

function iceSkin(map, hanging = false) {
  return new T.ShaderMaterial({
    side:T.DoubleSide, uniforms:{ ...sunlight, map:{ value:map } },
    vertexShader:`
      varying vec4 s; varying vec3 at, n;
      ${hanging ? 'attribute float light;' : 'attribute vec4 surface;'}
      void main() {
        ${hanging ? `
        vec4 p = instanceMatrix*vec4(position,1.); at = p.xyz; vec3 k = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); n = normalize(mat3(instanceMatrix)*(normal/(k*k)));
        // Light runs down inside the pillar and is lost on the way.
        float t = -position.y; s = vec4(1.,light*exp(-t*2.6),0.,.10+.16*t);` : `
        s = surface; at = position; n = normal;`}
        gl_Position = projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
    fragmentShader:`
      varying vec4 s; varying vec3 at, n; uniform sampler2D map;
      ${polarWater}
      vec4 iceRelief(float often, vec3 w) {
        vec3 p = at*often, a = texture2D(map,p.zy).rgb, b = texture2D(map,p.xz+.37).rgb, c = texture2D(map,p.xy+.71).rgb; vec2 x = a.rg*2.-1., y = b.rg*2.-1., z = c.rg*2.-1.;
        return vec4(w.x*vec3(0.,x.y,x.x)+w.y*vec3(y.x,0.,-y.y)+w.z*vec3(z.x,z.y,0.),dot(w,vec3(a.b,b.b,c.b)));
      }
      void main() {
        // The relief lies on from three sides, so that nothing is drawn out on steep ice.
        vec3 m = normalize(n), eye = at-cameraPosition, w = m*m; w *= w; w /= w.x+w.y+w.z; float steep = 1.-smoothstep(.45,.75,abs(m.y));
        vec4 a = iceRelief(1./6.,w), b = iceRelief(.62,w), wide = iceRelief(.032,w);
        vec3 rough = normalize(m+a.xyz*1.2+b.xyz*.6);
        // Daylight comes through. Each metre takes more red than green; bubbles and the seams between the crystals scatter what is left.
        float metres = s.a*12., milk = .50*a.a+.25*b.a+.45*wide.a, lean = dot(rough-m,polarSun*vec3(1.,0.,1.));
        vec3 through = exp(-metres*vec3(.40,.130,.095))*vec3(.98,1.08,1.08)*s.g*.8*(1.05+1.5*milk)*(1.+.9*lean);
        through = through*.72+vec3(1.5,1.75,1.5)*s.b*s.b*(.6+.8*milk);
        // Whatever hangs down is lit by the bright ice round it, and looks blue where only the deep looks at it.
        float down = .5-.5*rough.y;
        vec3 fill = mix(vec3(.12,.34,.42),vec3(.004,.028,.070),smoothstep(.25,1.,down))*(.55+.6*milk)*s.r;
        // Thin places at the rim let the light of the bright ice behind them through, and so do whole pillars, most of all at their necks.
        float edge = pow(1.-abs(dot(rough,normalize(eye))),${hanging ? '1.6' : '3.'});
        vec3 colour = through*(.35+.65*s.r)*(1.-steep*.55)*1.35+fill*${hanging ? '1.05' : '.75'}+edge*vec3(.04,.12,.16)*s.r${hanging ? '*2.6*(.5+milk)' : ''};
        // Round the seam the ice itself is full of the low sun, and where the shaft or its reflection meets ice, it turns to rose gold.
        float near = distance(at,polarCrack);
        colour = colour*mix(vec3(.44,.58,.76),vec3(.72,.66,.60),exp(-near*near/60.))+polarNow*polarGold*(2.6*exp(-near*near/3.2)+.80*exp(-near*near/26.)+.16*exp(-near*near/150.))*(.45+1.1*milk+.8*lean)*s.r+polarGold*polarBeam(at)*2.2*(.4+milk);
        gl_FragColor = vec4(polarLoss(colour,cameraPosition,at),1.);
      }`,
  });
}

/** Lets a standard material live under the ice: soft bright light from above, one direction a little stronger, and a warm light in the calyx. FLESH: the skin of a builder of this tribe, paler than that of the people of the reef. */
export function chill(material, { flesh = false, surface = '', declare = '', declareVertex = '', vertex = '', uniforms = {} } = {}) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.fog = false;
  material.customProgramCacheKey = () => key + 'ice' + flesh + surface;
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms, sunlight);
    shader.vertexShader = 'varying vec3 iceAt;\n' + declareVertex + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vertex)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 q = vec4(transformed,1.);
          #ifdef USE_INSTANCING
            q = instanceMatrix*q;
          #endif
          iceAt = (modelMatrix*q).xyz; }`);
    shader.fragmentShader = 'varying vec3 iceAt;\nfloat iceOpen = 1.;\n' + polarWater + declare + shader.fragmentShader
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + surface)
      .replace('#include <lights_physical_fragment>', (flesh ? 'diffuseColor.rgb = mix(diffuseColor.rgb*1.5,vec3(.80,.72,.62)*(.45+1.5*sqrt(dot(diffuseColor.rgb,vec3(.33)))),.72);\n' : '') + '#include <lights_physical_fragment>')
      .replace('#include <lights_fragment_maps>', `
        vec3 iceN = inverseTransformDirection(normal,viewMatrix), iceR = inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
        IncidentLight day; day.visible = true; day.color = vec3(.90,1.40,1.65)*mix(.25,1.,iceOpen); day.direction = normalize((viewMatrix*vec4(polarSun,0.)).xyz);
        RE_Direct(day,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
        day.color = polarGold*polarBeam(iceAt)*22.; day.direction = normalize((viewMatrix*vec4(-polarFall,0.)).xyz);
        RE_Direct(day,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
        ${flesh ? 'reflectedLight.directDiffuse += day.color*skin.through*saturate(.2-dot(normal,day.direction))*1.1;' : ''}
        vec3 warmWay = vec3(0.,-3.9,0.)-iceAt; day.color = polarLamp*2./(dot(warmWay,warmWay)+.5)*iceOpen; day.direction = normalize((viewMatrix*vec4(normalize(warmWay),0.)).xyz);
        RE_Direct(day,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
        float iceB = pow(1.-saturate(dot(normal,geometryViewDir)),5.);
        vec3 iceSoft = mix(polarSky(iceR),polarSky(normalize(iceN+vec3(0.,.15,0.)))*.7,smoothstep(.15,.8,material.roughness));
        reflectedLight.indirectSpecular += (iceSoft+vec3(.27,.34,.36))*(material.specularColor+(1.-material.specularColor)*iceB*(1.-material.roughness))*iceOpen*.8;
        reflectedLight.indirectDiffuse += material.diffuseColor*mix(polarSea(-.5),vec3(.34,.60,.52),smoothstep(-.7,.9,iceN.y))*iceOpen;`)
      .replace('#include <opaque_fragment>', 'outgoingLight = polarLoss(outgoingLight,cameraPosition,iceAt);\n#include <opaque_fragment>');
  };
  return material;
}

/** Frost settles on the metal from above, thickest near the ice, and its needles hold on to every edge. */
const frosted = (metal, ice) => chill(new T.MeshStandardMaterial(), {
  uniforms:{ deepMetal:{ value:metal }, deepIce:{ value:ice } }, declareVertex:laid.declareVertex, vertex:laid.vertex(),
  declare:'uniform sampler2D deepMetal, deepIce;\n' + laid.declare,
  surface:`
    { vec3 w = laidWeight(); vec4 fine = laidRelief(deepMetal,1.1,w), wide = laidRelief(deepMetal,.27,w), needles = laidRelief(deepIce,.55,w), crystals = laidRelief(deepIce,1.9,w);
      vec3 up = inverseTransformDirection(normal,viewMatrix); bool lamp = laidTint.r > .97;
      float rime = lamp ? 0. : smoothstep(.50,.86,up.y*.42+.34*needles.a+.30*wide.a+.22*smoothstep(-7.,-1.,iceAt.y)+.18*laidSurface.y);
      diffuseColor.rgb = mix(laidTint*(.72+.5*wide.a),vec3(.60,.72,.72)*(.7+.5*crystals.a),rime);
      metalnessFactor = laidSurface.z*.82*(1.-rime); roughnessFactor = clamp(mix(laidSurface.w+(fine.a-.4)*.2,.72,rime),.05,1.); iceOpen = mix(1.,laidSurface.x,.62);
      // So much light is thrown about under this ice that even the underside of pale metal is not dark.
      totalEmissiveRadiance = laidTint*vec3(.13,.17,.19)*(1.-rime)*iceOpen;
      normal = laidOn(normal,mix(fine.xyz*.9+wide.xyz*.4,(needles.xyz+crystals.xyz)*.9,rime));
      if (laidSurface.z < .01 && !lamp) { iceOpen = .45+.55*iceOpen; float edge = 1.-abs(dot(normal,normalize(vViewPosition))); totalEmissiveRadiance = vec3(.30,.56,.46)*(.16+.75*edge*edge)*(.55+.45*up.y+.35*abs(up.x)); }
      if (lamp) { totalEmissiveRadiance = polarLamp*(2.+4.*pow(saturate(dot(normal,normalize(vViewPosition))),1.5)); diffuseColor.rgb = vec3(.02); } }`,
});

/** The bowl: thick glass. Under the level of the liquid the look through it ends in the dark. */
function bowlGlass() {
  return new T.ShaderMaterial({
    transparent:true, side:T.DoubleSide, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor, uniforms:{ ...sunlight },
    vertexShader:'varying vec3 at, n; void main() { vec4 p = modelMatrix*vec4(position,1.); at = p.xyz; n = normal; gl_Position = projectionMatrix*viewMatrix*p; }',
    fragmentShader:`
      varying vec3 at, n; ${polarWater}
      void main() {
        vec3 d = normalize(at-cameraPosition), m = normalize(n); m *= -sign(dot(m,d)); float c = max(0.,-dot(m,d)), back = .04+.96*pow(1.-c,4.); bool under = at.y < ${LEVEL.toFixed(2)};
        vec3 h = normalize(polarSun-d), sum = polarSky(reflect(d,m))*back+vec3(1.6,2.2,1.9)*(pow(max(0.,dot(m,h)),700.)*4.+pow(max(0.,dot(m,h)),50.)*.05);
        // The thick wall gathers light at its rim and just above the liquid.
        sum += vec3(.05,.13,.12)*pow(1.-c,2.)+vec3(.10,.20,.18)*smoothstep(.05,0.,abs(at.y-(${LEVEL.toFixed(2)})));
        vec3 g = normalize(-polarFall-d); sum += polarGold*polarBeam(at)*(.10+5.*pow(max(0.,dot(m,g)),220.)+.9*pow(1.-c,3.));
        gl_FragColor = under ? vec4(polarLoss(sum+vec3(.0008,.0035,.0055),cameraPosition,at),1.) : vec4(sum,back*.7+.04);
      }`,
  });
}

/** The liquid. Nothing has moved it for years: it gives back the flower and the ice above it, darker and without a ripple. */
function stillness(root) {
  const exact = { value:1 }, target = new T.WebGLRenderTarget(1280, 720, { type:T.HalfFloatType, samples:2 }), eye = new T.PerspectiveCamera(), to = new T.Matrix4();
  const mesh = new T.Mesh(new T.CircleGeometry(BOWL - .02, 96).rotateX(-Math.PI/2), new T.ShaderMaterial({
    uniforms:{ ...sunlight, exact, image:{ value:target.texture }, to:{ value:to } },
    vertexShader:'uniform mat4 to; varying vec4 seen; varying vec3 at; void main() { vec4 p = modelMatrix*vec4(position,1.); at = p.xyz; seen = to*p; gl_Position = projectionMatrix*viewMatrix*p; }',
    fragmentShader:`
      uniform sampler2D image; uniform float exact; varying vec4 seen; varying vec3 at; ${polarWater}
      void main() {
        vec3 d = normalize(at-cameraPosition); float back = .10+.90*pow(1.-abs(d.y),3.2), r = length(at.xz)/${BOWL.toFixed(2)};
        // A slow computer sees only the ice and the sun in the mirror, not the threads.
        vec3 above = exact > .5 ? texture2D(image,seen.xy/seen.w).rgb : polarSky(vec3(d.x,-d.y,d.z));
        vec3 colour = above*back*.92+vec3(.0008,.0035,.0055)+vec3(.06,.14,.13)*smoothstep(.965,1.,r)+polarGold*polarBeam(at)*.16;
        gl_FragColor = vec4(polarLoss(colour,cameraPosition,at),1.);
      }`,
  }));
  mesh.position.y = LEVEL;
  let busy = false;
  /** Draws the world as it is seen from below the mirror, before the picture itself is drawn. HIDDEN things do not show in it. */
  function draw(renderer, scene, camera, hidden) {
    if (busy || !exact.value) return;
    busy = true;
    eye.copy(camera, false);
    eye.position.y = 2*LEVEL - camera.position.y;
    const ahead = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    eye.up.set(0, 1, 0);
    eye.lookAt(eye.position.x + ahead.x, eye.position.y - ahead.y, eye.position.z + ahead.z);
    eye.updateMatrixWorld();
    to.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    const before = renderer.getRenderTarget(), shown = hidden.map(thing => thing.visible);
    for (const thing of [mesh, ...hidden]) thing.visible = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, eye);
    renderer.setRenderTarget(before);
    mesh.visible = true;
    hidden.forEach((thing, i) => { thing.visible = shown[i]; });
    busy = false;
  }
  root.add(mesh);
  return { draw, be(yes) { exact.value = Number(yes); }, dispose() { target.dispose(); } };
}

/** Harps of glass: clear tubes with bright rims. Along the strings run slow points of light, each the trace of one particle on its way to the edge. */
function harpGlass(seconds) {
  return new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor, uniforms:{ ...sunlight, seconds },
    vertexShader:'attribute vec4 surface; varying vec3 at, n; varying vec2 on; varying float petal; void main() { vec4 p = instanceMatrix*vec4(position,1.); at = p.xyz; n = mat3(instanceMatrix)*normal; on = surface.xy; petal = float(gl_InstanceID); gl_Position = projectionMatrix*viewMatrix*p; }',
    fragmentShader:`
      uniform float seconds; varying vec3 at, n; varying vec2 on; varying float petal; ${polarWater}
      float lot(float x) { return fract(sin(x*127.1)*43758.5453); }
      void main() {
        vec3 d = normalize(at-cameraPosition), m = normalize(n), h = normalize(polarSun-d); float c = max(0.,-dot(m,d)), back = .05+.95*pow(1.-c,3.); bool edge = on.y < .01;
        vec3 sum = polarSky(reflect(d,m))*back*1.1+vec3(1.6,2.2,1.9)*pow(max(0.,dot(m,h)),180.)*1.6;
        // Light that the glass guides: steady and faint in the edges, single points in the strings.
        float number = floor(on.y*37.+.5)+petal*41., pace = .10+.10*lot(number+3.), run = fract(seconds*pace+lot(number))*2.4-.7, awake = step(.45,lot(number+7.));
        float point = awake*exp(-pow((abs(on.x*2.-1.)-run)*9.,2.));
        sum += edge ? vec3(.62,.80,.62)*pow(c,3.)*(.34+.16*sin(on.x*9.-seconds*.7+petal)) : vec3(1.,.93,.74)*(.10+2.6*point)*(.4+.6*c);
        // In the shaft the threads glitter.
        float lit = polarBeam(at); vec3 g = normalize(-polarFall-d); sum += polarGold*lit*(edge ? 1.8*(.25+pow(max(0.,dot(m,g)),30.)*8.) : 2.4+9.*pow(max(0.,dot(m,g)),12.)*(.5+.5*sin(on.x*60.+number*5.)));
        gl_FragColor = vec4(sum*exp(-distance(cameraPosition,at)*vec3(.050,.019,.016)),edge ? .10+back*.45 : .16+back*.4);
      }`,
  });
}

/** Air under the ice: flat pools like quicksilver, bright at the rim where they mirror the ice, dark in the middle where they mirror the deep. */
function airPools(air) {
  const material = new T.ShaderMaterial({
    uniforms:{ ...sunlight },
    vertexShader:'varying vec3 at, n; void main() { vec4 p = modelMatrix*instanceMatrix*vec4(position,1.); at = p.xyz; n = normalize(mat3(instanceMatrix)*(normal/vec3(1.,.09,1.))); gl_Position = projectionMatrix*viewMatrix*p; }',
    fragmentShader:`varying vec3 at, n; ${polarWater} void main() { vec3 d = normalize(at-cameraPosition), m = normalize(n), h = normalize(polarSun-d);
      gl_FragColor = vec4(polarLoss(polarSky(normalize(reflect(d,m)+vec3(0.,1.15,0.)))*.85+pow(max(0.,dot(m,h)),300.)*2.,cameraPosition,at),1.); }`,
  });
  return standing(new T.SphereGeometry(1, 16, 7), material, air.map(([x, y, z, r], i) => pose => {
    pose.position.set(x, y - r*.10, z); pose.scale.set(r*(1 + .3*Math.sin(i*3.1)), r*.30, r*(1 + .3*Math.cos(i*1.7))); pose.rotation.y = i;
  }));
}

/** The sun comes through a crooked seam, so its shaft is a bundle of strands, thin and wide, none quite like the other. BEFORE: those that hang nearer to us than the threads. */
const strands = [[-1.5, .9, .8, .13], [-.95, .5, 1.5, .10], [-.45, .1, .55, .22], [-.1, .2, 1.9, .10], [.25, -.3, .45, .24], [.7, -.2, 1.1, .13], [1.2, -.7, .5, .15], [1.9, -.9, 1.3, .06]];
const strand = ([x, z, wide, strength], i) => ({ at:[-6.75 + x, -.12, 2.42 + z], to:[7.2 + x*1.7 + .5*Math.sin(i*2.3), -15 - .8*(i % 3), -2.6 + z*1.7], wide:wide*1.7, strength:strength*3., colour:[1, .57 + .012*i, .33] });
const sunShafts = before => shafts(before ? strands.filter((_, i) => i % 3 === 1).map(strand) : [
  ...strands.filter((_, i) => i % 3 !== 1).map(strand),
  { at:[-15, -1, -11], to:[-3, -16, -15], wide:5, strength:.10, colour:[.42, .74, .88] }, { at:[8, -1, -18], to:[19, -15, -22], wide:5, strength:.08, colour:[.42, .74, .88] },
], { loss:[.03, .017, .021] });

/** Fine ice that floats in the water. One sees it where the sun strikes it. */
function motes(seconds) {
  const random = sequence(63), many = 2600, place = new Float32Array(3*many), side = new T.Vector3(.7, .55, .45);
  for (let i = 0; i < many; i++) {
    const t = 17*random(), a = 6.283*random(), r = (1.5 + .05*t)*Math.sqrt(random());
    place.set([-6.4 + .664*t + side.x*r*Math.cos(a), -.5 - .709*t + side.y*r*Math.cos(a), 2.3 - .2375*t + r*Math.sin(a)], 3*i);
  }
  const shape = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(place, 3)), size = { value:1080 };
  const cloud = new T.Points(shape, new T.ShaderMaterial({
    transparent:true, depthWrite:false, blending:T.AdditiveBlending, uniforms:{ ...sunlight, seconds, size },
    vertexShader:`
      uniform float seconds, size; varying float light; ${polarWater}
      void main() {
        float own = fract(position.x*91.7+position.z*37.3); vec3 p = position+vec3(.10*sin(seconds*.21+own*40.),-.05*seconds*(.3+own),.08*cos(seconds*.17+own*60.));
        vec4 v = viewMatrix*vec4(p,1.); gl_Position = projectionMatrix*v; float wide = (.007+.016*own*own)*projectionMatrix[1][1]*size/-v.z; gl_PointSize = max(1.6,wide);
        // A flake is a small mirror that turns slowly, so each has its moment.
        light = polarBeam(p)*(.25+1.6*pow(.5+.5*sin(seconds*(.5+own)+own*90.),6.))*min(1.,wide*wide/2.56);
      }`,
    fragmentShader:'varying float light; void main() { float r = length(gl_PointCoord-.5)*2.; gl_FragColor = vec4(vec3(1.,.72,.48)*light*pow(max(0.,1.-r),1.5)*1.5,1.); }',
  }));
  cloud.frustumCulled = false;
  cloud.renderOrder = 5;
  cloud.onBeforeRender = renderer => { size.value = renderer.getDrawingBufferSize(new T.Vector2()).y; };
  return cloud;
}

function openWater() {
  const mesh = new T.Mesh(new T.SphereGeometry(140, 32, 24), new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false, uniforms:{ ...sunlight },
    vertexShader:'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.); }',
    fragmentShader:`varying vec3 d; ${polarWater} void main() { gl_FragColor = vec4(polarSea(normalize(d).y),1.); }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -5;
  return mesh;
}

/** Pillars, and spears of ice that grew round threads of sinking brine: between them the water is so cold that it shimmers. */
function pillars(ice, map) {
  const skin = iceSkin(map, true), group = new T.Group(), kinds = [[], [], [], [], [], []];
  ice.about.pillars.forEach(([x, y, z, r, long_, light], i) => {
    kinds[i % 3].push({ light:light*.8, pose(pose) { pose.position.set(x, y + 1.5, z); pose.scale.set(r, long_*1.15 + 1.2, r); pose.rotation.y = i*2.4; } });
  });
  ice.about.spears.forEach(([x, y, z, long_, light], i) => kinds[3 + i % 3].push({ light:light*1.2, pose(pose) { pose.position.set(x, y + .12, z); pose.scale.set(.75, long_, .75); pose.rotation.y = i*2.4; } }));
  kinds.forEach((those, i) => {
    const mesh = standing((i < 3 ? ice['pillar' + i] : ice['spear' + (i - 3)]).clone(), skin, those.map(({ pose }) => pose));
    mesh.geometry.setAttribute('light', new T.InstancedBufferAttribute(Float32Array.from(those, ({ light }) => light), 1));
    group.add(mesh);
  });
  return group;
}

/** Two of the tribe of the pole: one looks at the flower with open wings, one is on its way far behind. */
function tribe() {
  const group = new T.Group(), [first, second] = [17, 29].map((seed, far) => {
    const swimmer = createSwimmer({ seed, schoolSize:far });
    if (far) swimmer.mesh.setMatrixAt(0, new T.Matrix4());
    chill(swimmer.mesh.material, { flesh:true });
    swimmer.root.scale.setScalar(1.25);
    swimmer.mesh.frustumCulled = false;
    group.add(swimmer.root);
    return swimmer;
  });
  return { group, swim(seconds) {
    first.root.position.set(-2.7 + .08*seconds, -6.0 + .07*Math.sin(seconds*.7), 5.6 - .14*seconds);
    first.root.rotation.set(.30, -.42, -.62);
    first.swim(seconds, { energy:.7, glide:.35, bank:.25, reach:.5, speak:.7, tone:2 });
    second.root.position.set(-13 + .75*seconds, -6.8, -9);
    second.root.rotation.set(.05, -1.7, .1);
    second.swim(seconds + 9, { energy:.8 });
  } };
}

export async function createIce(rest) {
  const [ice, roof, relief, metal] = await Promise.all([model('deep-ice'), ground('deep-ceiling', rest), picture('deep-ice'), picture('deep-metal')]);
  const root = new T.Group(), light = sunShafts(false), front = sunShafts(true), people = tribe(), bowl = new T.Mesh(ice.vessel, bowlGlass()), mirror = stillness(root);
  const six = Array.from({ length:6 }, (_, k) => pose => { pose.rotation.y = k*Math.PI/3 + .80; });
  const harps = standing(ice.harps, harpGlass(light.seconds), six);
  const pools = airPools(ice.about.air);
  bowl.position.y = LEVEL + .02;
  bowl.renderOrder = 2;
  harps.renderOrder = 3;
  root.add(openWater(), new T.Mesh(roof.shape, iceSkin(relief)), pillars(ice, relief), standing(ice.flower, frosted(metal, relief), six), harps, bowl, pools, people.group, light.mesh, front.mesh, motes(light.seconds));
  // The strands behind the threads are drawn before them.
  light.mesh.renderOrder = 1;
  let coarse = false;
  return { dispose:mirror.dispose, root, refine(fineness) { roof.coarse(coarse = fineness < 2); mirror.be(fineness === 2); pools.count = Math.round(ice.about.air.length*[.35, .6, 1][fineness]); }, update(seconds) {
    light.seconds.value = front.seconds.value = seconds;
    light.power.value = front.power.value = sunlight.polarNow.value = .30 + .70*T.MathUtils.smoothstep(seconds, .4, 4.2);
    people.swim(seconds);
  }, reflect(renderer, scene, camera) {
    // In the mirror nobody sees the fine relief of the ice.
    if (coarse) return;
    roof.coarse(true);
    mirror.draw(renderer, scene, camera, [bowl]);
    roof.coarse(false); } };
}
