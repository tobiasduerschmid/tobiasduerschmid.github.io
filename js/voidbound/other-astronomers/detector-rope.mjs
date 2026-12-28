// Ropes. Each piece is a strip that turns to the camera and is shaded like laid rope. Where it would be thinner than a point of the picture, it stays as wide as one and becomes fainter, so that far cables do not break into dots.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { deepLight, workLamps } from './detector-light.mjs';
import { engrave } from './surface-detail.mjs';
import { opticsSize } from './light-fineness.mjs';

/** PIECES are { from, to, radius } in metres. NET: they belong to the telescope, otherwise to the shaft. */
export function ropes(pieces, { net = false, cuts = 1, shaft } = {}) {
  const strip = new T.PlaneGeometry(1, 2, opticsSize(cuts, Math.max(cuts,6)), 1).translate(.5, 0, 0);
  const shape = new T.InstancedBufferGeometry();
  shape.index = strip.index;
  shape.setAttribute('position', strip.attributes.position);
  shape.setAttribute('from', new T.InstancedBufferAttribute(new Float32Array(pieces.flatMap(({ from, radius }) => [...from, radius])), 4));
  shape.setAttribute('to', new T.InstancedBufferAttribute(new Float32Array(pieces.flatMap(({ to }) => [...to])), 3));
  shape.instanceCount = pieces.length;
  const screen = { value:1080 };
  const cablePoint = shaft ? 'at/'+shaft.scale.toFixed(4) : 'at';
  const strength = shaft ? '.22*' : '';
  const shine = net ? `
      way = deepSpokeWay(at,0.); lay(way,deepSpokeShine(way),n,eye,light); way = deepSpokeWay(at,1.); lay(way,deepSpokeShine(way),n,eye,light);
      way = deepKnotWay(at); lay(way,deepKnotShine(way),n,eye,light);` : `
      vec3 place=${cablePoint};
      float k = floor((-18.-place.y)/20.);
      way = deepChainWay(place,k); lay(way,${strength}deepChainShine(way,k),n,eye,light);
      way = deepChainWay(place,k+1.); lay(way,${strength}deepChainShine(way,k+1.),n,eye,light);
      way = deepTopWay(place); lay(way,${strength}deepTopShine(way),n,eye,light);`;
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:net, side:T.DoubleSide, uniforms:{ screen, ...workLamps, ...(shaft && {shaftClear:shaft.clear}) },
    vertexShader:`
      attribute vec4 from; attribute vec3 to; uniform float screen;
      varying vec3 at, along, side, near; varying float offset, metres, radius;
      void main() {
        vec3 a = from.xyz, line = to-a; metres = length(line)*position.x; along = normalize(line);
        at = a+line*position.x;
        vec3 eye = cameraPosition-at; float d = max(.05,dot(eye,vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])));
        side = normalize(cross(along,eye)); near = normalize(cross(side,along));
        // Leave room on both sides for a whole pixel to overlap the edge.
        float pixel = 2.*d/(projectionMatrix[1][1]*screen);
        radius = from.w; offset = (radius+pixel)*position.y;
        at += side*offset;
        gl_Position = projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
    fragmentShader:`
      ${shaft ? 'uniform float shaftClear;' : ''}
      varying vec3 at, along, side, near; varying float offset, metres, radius;
      ${deepLight}
      void lay(vec3 way, vec3 light, vec3 n, vec3 eye, inout vec3 sum) {
        vec3 to = normalize(way), half_ = normalize(to+eye);
        sum += light*(vec3(.075,.050,.032)/3.14159*max(0.,dot(n,to)*.85+.15)+vec3(.05,.036,.022)*pow(max(0.,dot(n,half_)),18.));
      }
      void main() {
        // Integrate a pixel over the projected braid. A narrow wire then
        // shares its light between adjacent pixels as the camera moves.
        float footprint = max(1.e-6,fwidth(offset));
        float cover = clamp((radius-abs(offset))/footprint+.5,0.,min(1.,2.*radius/footprint));
        float across = clamp(offset/max(radius,.5*footprint),-1.,1.);
        float round_ = sqrt(max(0.,1.-across*across));
        vec3 n = normalize(side*across+near*round_), eye = normalize(cameraPosition-at), light = vec3(0.), way;
        // Six strands, laid to the right. Far away their relief is no longer drawn.
        float turn = asin(clamp(across,-1.,1.)), strand = 3.*(turn+metres/(radius*4.2)), fine = 1.-smoothstep(.5,1.6,fwidth(strand));
        float groove = abs(sin(strand)), hair = sin(strand*9.+across*3.);
        n = normalize(n+fine*(along*.45+side*.25)*cos(strand)*sign(sin(strand))*.8);
        ${engrave(`
        // A counter-laid core shines in the gaps between the outer strands.
        float layAngle=9.*strand+across*3.;
        float pitch=1.-smoothstep(1.3,3.13,fwidth(layAngle));
        hair*=pitch;
        float cable=5.*turn-metres/(radius*.39);
        float fibre=sin(cable)*(1.-smoothstep(1.3,3.13,fwidth(cable)));
        n=normalize(n+fine*(side*.14-along*.09)*fibre);
        groove=max(groove,.16+.13*fibre);`)}
        ${shine}
        way = deepCrew.xyz-at; lay(way,deepShine(way,deepCrew.w,.8,11.),n,eye,light); way = deepNear.xyz-at; lay(way,deepShine(way,deepNear.w,.5,7.),n,eye,light);
        light *= mix(1.,smoothstep(0.,.55,groove)*(.88+.12*hair),fine);
        light += deepDay(at.y)*.05;
        if (cover < .001) discard;
        ${shaft ? `
        float range=distance(cameraPosition,at);
        light+=vec3(.011,.026,.035)+max(n.y*.32+n.z*.48+n.x*.48,0.)*vec3(.14,.21,.24);
        gl_FragColor=vec4(light,cover*shaftClear*exp(-range*.009));` :
        'gl_FragColor=vec4(deepWater(light,distance(cameraPosition,at)),cover);'}
      }`,
  });
  material.forceSinglePass = true;
  const mesh = new T.Mesh(shape, material);
  mesh.frustumCulled = false;
  // The net's opaque braids must cover the glints and halos on the rows behind.
  // Keep the subpixel strands translucent and drifting snow in front.
  mesh.renderOrder = net ? 4.5 : 2;
  mesh.onBeforeRender = renderer => { screen.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height; };
  return mesh;
}
