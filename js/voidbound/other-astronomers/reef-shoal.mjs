// Close views of the little lens-shaped swimmers. The player and recorder
// use the same schools, paths and light. Only their skin and fins differ.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';

// Axial station, half width, half height, dorsal extension, tail sweep.
// The trailing edge bends forward between the two lobes of the fin.
const spine = [
  [-.45, .016,.022], [-.422,.033,.050], [-.363,.055,.089],
  [-.270,.074,.123], [-.165,.081,.139], [-.089,.081,.142,.010],
  [-.015,.077,.136,.065], [.059,.070,.121,.043], [.154,.053,.098,.014],
  [.239,.033,.064], [.303,.018,.037], [.335,.012,.032],
  [.362,.011,.087,0,.037], [.394,.010,.150,0,.083],
  [.414,.012,.202,0,.121], [.432,.007,.194,0,.128],
];

function swimmer() {
  const points = [], index = [], sides = 12;
  for (const [z, radius, height, crest = 0, sweep = 0] of spine) {
    for (let k = 0; k < sides; k++) {
      const a = 2*Math.PI*k/sides, y = Math.sin(a);
      const sail = crest*(y > 0 ? 1 : .47)*y**7;
      points.push(radius*Math.cos(a), height*y+sail, z+sweep*Math.abs(y)**1.5+.68*Math.abs(sail));
    }
  }
  // Mirror the diagonals in each quadrant so the two thin fins bend alike.
  for (let j = 1; j < spine.length; j++) for (let k = 0; k < sides; k++) {
    const u = (j-1)*sides+k, v = (j-1)*sides+(k+1)%sides;
    if (k%(sides/2) < sides/4) index.push(u,v,v+sides, u,v+sides,u+sides);
    else index.push(u,v,u+sides, v,v+sides,u+sides);
  }
  const nose = points.length/3;
  points.push(0,0,-.459);
  for (let k = 0; k < sides; k++) index.push(k,nose,(k+1)%sides);
  // Join each pair of flanks across the thickness of the fork.
  const end = k => nose-sides+(sides+k)%sides;
  for (let k = -sides/4; k < sides/4; k++) {
    const opposite = sides/2-k;
    if (k > -sides/4) index.push(end(k),end(opposite-1),end(opposite));
    if (k+1 < sides/4) index.push(end(k),end(k+1),end(opposite-1));
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

// Turn each cross-section and its normals by the tangent of the travelling
// wave. The entire fork follows the last joint at the base of the tail.
const bend = /* glsl */`
  float joint=min(.335,position.z);
  float u=clamp((joint+.3)/.9,0.,1.);
  float wave=seconds*7.+ownIn.w-joint*4.5;
  float sway=.12*u*u*(3.-2.*u);
  float slope=.8*u*(1.-u)*sin(wave)-4.5*sway*cos(wave);
  mat2 turn=mat2(1.,-slope,slope,1.)*inversesqrt(1.+slope*slope);
  objectNormal.xz=turn*objectNormal.xz;`;
const flick = /* glsl */`
  flank=position;
  transformed.xz=vec2(sway*sin(wave),joint)+turn*vec2(position.x,position.z-joint);
  schoolGleam*=.97+.18*sin(ownIn.w);`;

// The silver stripe softens over the pixel footprint. Let the eye, scales
// and fine rays in the tail disappear smoothly in the distant schools.
const scales = /* glsl */`
  float bars=lineAt(47.*flank.z-7.*flank.y)*smoothstep(-.33,.08,flank.z);
  float rays=lineAt(23.*atan(flank.y,max(.006,flank.z-.316)));
  float fin=smoothstep(.305,.41,flank.z);
  float back=smoothstep(.036,.14,flank.y);
  float width=length(fwidth(flank.yz));
  float side=flank.y-.012+.22*(flank.z+.09)*(flank.z+.09);
  float spread=1.+80.*width*width;
  float stripe=exp(-850.*side*side/spread)*inversesqrt(spread);
  float eye=length(flank.yz-vec2(.028,-.337));
  float pupil=(1.-smoothstep(.015,.044,eye))*(1.-smoothstep(.039,.115,width));
  float coat=(1.+.18*bars-.67*back)*(1.-.91*pupil);
  diffuseColor.rgb*=mix(coat,.49+.15*rays,fin);`;

const glints = /* glsl */`
  float silver=coat*(.69+.98*stripe);
  totalEmissiveRadiance+=schoolGleam*mix(silver,.58+.14*rays,fin);`;

export function recordingSwimmer() {
  return {
    shape:swimmer(), declare:'varying vec3 flank;\n', bend, flick,
    fragment:{ color_fragment:scales, emissivemap_fragment:glints },
  };
}
