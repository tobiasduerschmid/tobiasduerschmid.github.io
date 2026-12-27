// What the film makes of light. Both ways, so that a picture that was approved elsewhere can be taken back into light and comes out of the lens as it was.

export const filmCurve = `
  // The layers of a film see a little of each other's colour. Therefore very bright gold turns pale slowly instead of jumping to yellow.
  const mat3 layersIn=mat3(.90,.05,.05, .05,.90,.05, .05,.05,.90);
  const mat3 layersOut=mat3(1.10404,-.05202,-.05202, -.05202,1.10404,-.05202, -.05202,-.05202,1.10404);
  /** Light to the light of the screen, 0 to 1, before its sRGB steps. */
  vec3 developed(vec3 light) {
    vec3 x=layersIn*max(light,vec3(0.))*.74;
    x=x*(2.51*x+.07)/(x*(2.43*x+.59)+.14);
    return clamp(layersOut*x,0.,1.);
  }
  /** The way back: which light gives this light of the screen. */
  vec3 undeveloped(vec3 screen) {
    vec3 y=clamp(inverse(layersOut)*screen,0.,.985), a=2.51-2.43*y, b=.07-.59*y;
    return max(inverse(layersIn)*((-b+sqrt(b*b+.56*a*y))/(2.*a))/.74,vec3(0.));
  }`;
