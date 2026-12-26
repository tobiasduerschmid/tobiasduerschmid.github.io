import { moon, shipAt } from './ring-flight-path.mjs';
import { createNightSky, bandLook } from './milky-way.mjs';

// The sky of the flight across the rings: the old remnant of the star as the windows of the ship show it, and beyond its edges the Milky Way and
// thousands of stars. The camera turns by half a circle here, farther than the picture of the sky for the shadow of the planet reaches.

export const skyPictures = ['space'];
const unit = v => { const l = Math.hypot(...v); return v.map(x => x/l); }, cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
/** The band of the Milky Way as a frame: along it, across it and towards its middle. It rises out of the ring to the left of the moon. */
export const band = (() => { const middle = unit([-.93, .30, .10]), pole = unit(cross(middle, unit([-.25, 1, .45]))); return [...cross(pole, middle), ...pole, ...middle]; })();

// Around the moon the gas is torn open, so that it stands in clear dark space.
const clear = unit(moon.at.map((v, i) => v-shipAt(6)[i])).map(v => v.toFixed(5)).join(',');

/** The text of skyAt for worldShader. */
export const flightSky = `
uniform sampler2D skyPicture;
uniform mat3 skyward;
uniform float starLeft; // of its light, when its plates shut
${bandLook}
vec3 skyAt(vec3 ray) {
  vec3 way = skyward*ray;
  vec2 st = (degrees(vec2(atan(way.x,way.z),asin(clamp(way.y,-1.,1.))))+vec2(60.,16.))/vec2(132.,56.), off = max(-st,st-1.);
  float inside = smoothstep(.34,-.06,max(off.x,off.y));
  // The picture is large and calm, so the level is told: where the angle closes the card would see an edge.
  vec3 veil = inside > 0. ? textureLod(skyPicture,1.-abs(1.-abs(st)),max(0.,log2(float(textureSize(skyPicture,0).x)*57.3/132.*1600./(focal*resolution.x)))).rgb : vec3(0.);
  veil *= mix(.10,1.,smoothstep(.10,.46,length(ray-vec3(${clear}))));
  float milky = dot(veil,vec3(.3,.5,.2));
  vec3 sky = vec3(.0008,.0018,.0055)+.72*inside*veil*smoothstep(.02,.62,veil+.35*milky)+(1.-.75*inside)*vec3(.10,.125,.19)*milkyWay(ray,0.);
  // The golden glow around the star, which stands beside the picture.
  float away = 1.-dot(ray,starWay);
  sky += starLeft*vec3(1.,.40,.12)*(.50*exp(-away/.035)+.12*exp(-away/.16));
  return 1.-exp(-1.32*sky);
}`;

/** The band and the stars. LATER compiles in the background. */
export function createFlightSky(gl, later, options) {
  const night = createNightSky(gl, later, options);
  return {
    advance:() => night.advance(),
    /** Hands the band to the program that has flightSky in it. */
    tell(uniform) { gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, night.band); gl.uniform1i(uniform('bandPicture'), 14); gl.uniformMatrix3fv(uniform('bandFrame'), false, band); gl.activeTexture(gl.TEXTURE0); },
    /** The stars, where the picture says in alpha that one sees the sky. */
    drawStars({ look, focal }) { night.drawStars({ look, band, focal, behind:true, strength:.85 }); },
    release:() => night.release(),
  };
}
