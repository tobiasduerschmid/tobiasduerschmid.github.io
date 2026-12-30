// The same model of the builders' planetary system from either side of the glass.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { film } from './light-fineness.mjs';
import { worlds } from './orrery-planets.mjs';

const phases = [.35, 1.75, 1.55, 4];
const rates = [.006, -.004, ...worlds.map(world => world.rate)];

/** The meridians turn about a common spindle. The planet carriers below
 * them move independently. A seek always recovers all four angles. */
export function orrery(instrument, hoops, axes) {
  if (film.ultra) fitBearings(instrument);
  return time => {
    for (const [i, hoop] of hoops.entries()) hoop.rotation[axes[i]] = phases[i] + time*rates[i];
  };
}

// Sections of turned metal at the poles of the Blender meridians. The
// bosses stop at 1.287 and 1.314 m. Seat the pin inside each one so the
// two rings still have clearance to turn when seen against a bright pane.
function fitBearings(instrument) {
  const brass = new T.MeshStandardMaterial({ color:0xcca46b, metalness:.84, roughness:.27 });
  const enamel = new T.MeshPhysicalMaterial({ color:0x113731, metalness:.28, roughness:.34, clearcoat:.68, clearcoatRoughness:.16 });
  function pair(shape, material) {
    const ends = new T.InstancedMesh(shape, material, 2);
    ends.setMatrixAt(0, new T.Matrix4());
    ends.setMatrixAt(1, new T.Matrix4().makeRotationX(Math.PI));
    ends.userData.throwsShadow = false;
    instrument.add(ends);
  }
  function turned(profile) {
    return new T.LatheGeometry(profile.map(([radius,y]) => new T.Vector2(radius,y)), 48);
  }
  pair(turned([[.018,1.274],[.022,1.281],[.048,1.283],[.049,1.287],[.044,1.290],
    [.022,1.292],[.022,1.309],[.044,1.311],[.049,1.314],[.048,1.318],[.022,1.320],[.018,1.325]]), brass);
  pair(turned([[.019,1.294],[.030,1.296],[.032,1.298],[.032,1.303],[.030,1.305],[.019,1.307]]), enamel);
  const lip = new T.TorusGeometry(.055, .0048, 12, 48).rotateX(Math.PI/2).translate(0,1.36,0);
  pair(lip, brass);
}

// A long gold division and four shorter ticks. The scale is in the rotating
// object's own frame. Use arc length for the footprint across the atan seam.
export const graduations = /* glsl */`
  {
    vec2 dial = vStuffAt.xy;
    float radius = length(dial);
    float offset = radius - (radius > 1.30 ? 1.36 : 1.24);
    float azimuth = atan(dial.y,dial.x + 1.e-8)*.159154943;
    float pixel = max(.00015, length(fwidth(vStuffAt))*.64);
    float arc = abs(fract(azimuth*120.+.5)-.5)*radius*.05235988;
    float major = 1.-smoothstep(.06,.10,abs(fract(azimuth*24.+.5)-.5));
    float broad = mix(.0036,.006,major);
    float tick = 1.-smoothstep(broad-pixel,broad+pixel,arc);
    tick *= 1.-smoothstep(.009-pixel,.009+pixel,abs(offset-.007)-.008*major);
    float border = 1.-smoothstep(.0012-pixel,.0012+pixel,abs(offset+.019));
    float mark = clamp(tick+.6*border,0.,1.)*(1.-smoothstep(.005,.022,pixel));
    mark *= smoothstep(.011,.027,abs(vStuffAt.z));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.83,.53,.22),mark);
    roughnessFactor=mix(roughnessFactor,.32,mark);
    totalEmissiveRadiance += vec3(.44,.21,.055)*mark;
  }`;

// Fired enamel. The green world has branching shallow banks and a clear
// glaze, the inner one has bands. Both retain their original inlay masks.
export const porcelain = /* glsl */`
  {
    vec3 local = vStuffAt;
    float fleck = mineral(local*41.);
    float bank = mineral(20.*local + .61*fleck);
    float clouds = smoothstep(.45,.69,bank+.13*(fleck-.5));
    float bands = lineAt(226.*local.y+4.5*fleck);
    float moon = 1.-smoothstep(.02,.07,abs(inlay.y-.20));
    float planet = smoothstep(.24,.31,inlay.y);
    float sea = planet * (1.-smoothstep(.10,.18,abs(inlay.y-.667)));
    vec3 porcelain = vec3(.68,.46,.235)*(1.+.26*bands);
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.42,.45,.51)*(.65+.48*fleck),moon);
    tint = mix(tint,vec3(.65,.74,.86),moon);
    totalEmissiveRadiance += vec3(.17,.21,.29)*moon;
    porcelain = mix(porcelain,mix(vec3(.009,.19,.24),vec3(.29,.62,.49),clouds),sea);
    diffuseColor.rgb = mix(diffuseColor.rgb,porcelain*(.78+.45*fleck),planet);
    roughnessFactor = mix(roughnessFactor,.21+.13*fleck,planet);
    metalnessFactor = mix(metalnessFactor,.08,planet);
    tint = mix(tint,porcelain*vec3(.77,1.1,1.26)+vec3(.0,.09,.11)*sea,planet);
    float edge = 1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
    totalEmissiveRadiance += vec3(.11,.64,.83)*edge*edge*sea;
  }`;
