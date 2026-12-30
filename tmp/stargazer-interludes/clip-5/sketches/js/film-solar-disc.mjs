import * as T from '/three/three.module.js';
import {curve} from '/js/cosmos-path.mjs';

// A warm 3400 K primary delivering approximately terrestrial irradiance.
// At constant bolometric flux, sin(angular radius) varies as T^-2.
const rad=Math.PI/180;
export const solarRadius=Math.asin(.00465*(5772/3400)**2);

// One spin for the sun, stars and galactic plane. Time is in seconds
// of the performance, independent of the slower clock for waves and spray.
export const pole=new T.Vector3(-.709,.692,.15).normalize();
const horizon=new T.Vector3(-Math.sin(18*rad),0,-Math.cos(18*rad));
const rotation=curve(
  [178.4,179.82,181.54,182.39,182.94,183.58,184.53,185.64,186.4,187.04,187.42,188.05,188.94,190.51,199.78],
  [-.53537,-.45873,-.33135,-.2644,-.23514,-.21931,-.1388,-.05185,-.00728,.01622,.03402,.13187,.29662,.45896,.46697]
);

export function sidereal(t){
  return rotation(t)-.463;
}

// Geometric altitude determines twilight. The apparent position includes
// differential refraction and determines what both lenses can actually see.
export function localSun(t,direction,axes){
  direction.copy(horizon).applyAxisAngle(pole,rotation(t));
  const geometric=direction.y;
  refractStar(direction,axes);
  return geometric;
}

// Standard-pressure refraction from NOAA's solar calculator, in degrees.
// Below the last visible ray, continue the tangent smoothly so that the
// *upper* limb keeps sinking when the lower limb is already behind the sea.
function lift(h){
  if(h>=85)return 0;
  if(h>5){
    const cot=1/Math.tan(rad*h);
    return (58.1*cot-.07*cot**3+.000086*cot**5)/3600;
  }
  if(h<-.575){
    // Keep the derivative at the horizon through the entire transit.
    const k=Math.min(1,Math.max(0,(-h-2.6)/2.4));
    return (.57490579-.1806491*(h+.575))*(1-k*k*(3-2*k));
  }
  return (1735+h*(-518.2+h*(103.4+h*(-12.79+.711*h))))/3600;
}

// Refract both limbs separately. Air mass in the sky shader is measured
// along the apparent viewing ray, not just once at the centre of the disc.
function refractStar(direction,axes){
  const h=Math.asin(direction.y)/rad;
  const upper=lift(h+solarRadius/rad)*rad;
  const lower=lift(h-solarRadius/rad)*rad;
  const apparent=h*rad+.5*(upper+lower);
  const scale=Math.cos(apparent)/Math.hypot(direction.x,direction.z);
  axes.set(Math.sin(solarRadius),Math.sin(solarRadius+.5*(upper-lower)));
  direction.set(direction.x*scale,Math.sin(apparent),direction.z*scale);
}

export const sunlight=`
  uniform vec2 limb;
  uniform float dip;
  // Kasten & Young relative air mass (1989). Keep grazing rays finite.
  float mass(float y){
    float deg=degrees(asin(clamp(y,0.,1.)));
    return 1./(max(0.,y)+.50572*pow(6.07995+deg,-1.6364));
  }
  vec3 directSun(vec3 dir,float haze){
    vec3 horizontal=normalize(vec3(-sunRay.z,0.,sunRay.x));
    vec3 vertical=cross(horizontal,sunRay);
    vec2 uv=vec2(dot(dir,horizontal),dot(dir,vertical))/limb;
    float radius=length(uv);
    float aa=max(.0001,.51*fwidth(radius));
    float disc=1.-smoothstep(1.-aa,1.+aa,radius);
    // Only sky-facing rays can reach the photosphere. The same shader is
    // evaluated by the mirrored lens, even at high grazing incidence.
    disc*=step(0.,dot(dir,sunRay))*smoothstep(-.002,-.0005,dir.y+dip);
    float mu=sqrt(max(0.,1.-radius*radius));
    vec3 tau=vec3(.084,.155,.267)+vec3(.021,.025,.031)*(haze-.5);
    vec3 flux=vec3(63.,43.,22.)*exp(-tau*mass(dir.y));
    return flux*disc*(.48+.52*mu);
  }
`;
