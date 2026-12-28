// One space for the stars and the absorbing medium. Azimuth increases
// outwards along a trailing arm. The disc rotates clockwise seen from +z.
// The four neighbours in the flight have different arm counts, pitch,
// central concentration and gas supply. All lengths are in disc radii.
const families = {
  grand:  [2, 3.68, 1.00, 1.00, .28],
  barred: [2, 3.15, .91, 1.15, 1.74],
  loose:  [3, 2.43, .33, 1.28, 3.15],
  old:    [2, 4.72, 2.08, .21, 4.64],
  edge:   [4, 3.39, .84, .76, 5.22],
};

/** The stellar and gaseous arms occupy the same warped volume. */
export function spiral(kind) {
  const [arms,pitch,core,gas,phase] = families[kind];
  return `
    const float pi=3.14159265;
    const float arms=${arms.toFixed(1)}, pitch=${pitch.toFixed(2)}, core=${core.toFixed(2)};
    const float supply=${gas.toFixed(2)}, seed=${phase.toFixed(3)};
    const bool ring=${kind==='old'}, barred=${kind==='barred'}, irregular=${kind==='loose'};
    uniform highp sampler3D fog;
    uniform float brightness, dusty, epoch;
    mat2 turn(float angle){
      vec2 a=vec2(cos(angle),sin(angle));
      return mat2(a,vec2(-a.y,a.x));
    }
    float elapsed(float r){
      #ifdef FORMING
        return epoch-3.20-3.34*r;
      #else
        return 12.;
      #endif
    }
    float pattern(float r){
      float tilt=seed;
      #ifdef FORMING
        // A more open pattern in the hot, turbulent early disc.
        tilt-=.24*(epoch-7.)+.92*(1.-smoothstep(4.,8.,epoch))*log(.18+1.55*r);
      #endif
      return tilt;
    }
    float orbitalRate(float r){
      return inversesqrt(r*r+.025);
    }
    float winding(float r){
      float bend=.147*sin(12.*r+seed)+.064*sin(29.*r-seed);
      float end=barred?.188:.079;
      float start=end+.5*(r-end+length(vec2(r-end,.068)));
      // The principal arms of the barred system leave the ends of its bar.
      return pitch*log(start)+bend+(barred?4.63:0.);
    }
    // Tide and shear distort the two sides unequally. Solve for the same
    // curved ridge when placing young associations and tracing the dust.
    float shear(float theta,float r){
      float tide=.195*sin(theta-4.13*r+seed)+.065*sin(3.*theta+6.1*r-seed);
      return tide*smoothstep(.09,.55,r)*(irregular?1.44:1.);
    }
    float spur(float r){
      return pi+1.64*r-.89+.44*sin(8.7*r-seed);
    }
    float midplane(vec2 p,float r){
      // A corrugated, flaring disc. There is no single plane of gas.
      return .011*sin(p.x*13.-p.y*8.+seed)*sin(p.y*14.+seed)*r
        +.044*r*(p.x*sin(4.*r+seed)+p.y*cos(4.*r+seed));
    }
    float sq(float a){return a*a;}
    // Near a spiral shock the narrow lanes of dust precede the youngest
    // stellar associations. Both break into spurs further from the bulge.
    vec2 ridges(vec2 p,float r,float noise){
      if(ring) return vec2(exp(-sq((r-.465+.049*noise)/.082)),exp(-sq((r-.428+.027*noise)/.031)));
      float theta=atan(p.y,p.x+.0000001);
      float phase=arms*(theta-winding(r)-shear(theta,r)+noise*(irregular?.67:.29));
      float branch=phase-spur(r)+1.18*noise;
      float forks=smoothstep(.18,.59,r)*(.61+.39*cos(3.*theta+11.8*r+seed));
      float sites=exp(4.6*(cos(phase+.07)-1.))+.72*forks*exp(5.5*(cos(branch+.15)-1.));
      float lane=exp(16.*(cos(phase-.48)-1.))+.81*forks*exp(12.*(cos(branch-.46)-1.));
      // Short dust feathers run obliquely out of the primary lane.
      lane+=.43*exp(4.*(cos(phase-.18)-1.)+3.6*(cos(phase*3.-61.*r+3.2*noise)-1.));
      return vec2(sites,lane)*smoothstep(barred?.16:.047,barred?.277:.157,r);
    }
    float gasDepth(float z,float r,float age){
      return z/((.007+.010*r)*(1.+1.5*(1.-smoothstep(-.36,1.6,age))));
    }
  `;
}
