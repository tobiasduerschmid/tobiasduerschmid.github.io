// Optical finish for Kite. All distances are in the control room's
// 1600 × 900 coordinates. Reuse its focus, gaze, shutter and hall cues.
export const coreOptics = `
#ifdef FILM_DETAIL
float glint(float x, float width) {
    float footprint = 590. / resolution.x;
    float spread = sqrt(width*width + footprint*footprint);
    return width/spread * exp2(-square(x/spread));
}

// The shutter is behind a curved cover. Both follow the eye while
// the mounting ring and its knurling remain fixed to the housing.
void lensCoating(inout vec3 base, inout vec3 light, vec2 lens, vec2 look, float aperture, float t) {
    float radius = length(lens);
    if (radius > 156.) return;
    vec2 normal = lens/max(1.,radius);
    float ring = atan(lens.y,lens.x+.0001);
    float teeth = .5 + .5*cos(120.*ring);
    float edge = glint(radius-78.6,.5) + .5*glint(radius-81.4,.38);
    float collar = glint(radius-86.,2.3) * (.42 + .58*teeth);
    // The foreground gimbal covers the bottom of the housing.
    float bevel = (1.-smoothstep(80.,91.,lens.y))*(glint(radius-147.,.64)+.38*glint(radius-143.,.46));
    float overhead = pow(abs(dot(normal,vec2(.40,-.9165))),8.);
    float side = pow(abs(dot(normal,vec2(.88,.475))),15.);
    vec3 reflection = vec3(1.,.64,.29)*(.16+.71*side) + vec3(.73,.91,1.)*overhead;
    light += (.24+.76*awake.w) * reflection * (.65*edge+.17*collar+.33*bevel);
    if (radius > 104. || awake.y == 0.) return;

    float r = length(look);
    float a = atan(look.y,look.x+.0001);
    float open = smoothstep(aperture-.8,aperture+2.,r);
    float blades = open*(1.-smoothstep(41.,44.,r));
    float phase = 10.*a + .028*r + .65*t;
    float overlap = fract(phase/TAU+.4);
    float seam = glint(min(overlap,1.-overlap)*.6283*r,.46);
    float recess = blades*(.095+.17*seam+.06*cos(phase));
    base *= 1. - awake.y*recess;
    light *= 1. - .62*awake.y*recess;
    float contact = glint(r-aperture-1.,.49) + .26*glint(r-aperture-3.,.4);
    light += awake.y * (vec3(.55,.99,.98)*contact*.56 + GOLD*blades*seam*.19);

    // Ceiling bars reflected off the convex front element. A paired,
    // dimmer green image comes back from the coated rear surface.
    vec2 n = look/54.;
    float d = dot(n,n);
    if (d >= 1.) return;
    vec2 ray = 2.*n*sqrt(1.-d);
    float line = 54.*dot(ray,vec2(.17,.985));
    float shade = smoothstep(-.04,.4,-ray.x)*(1.-smoothstep(.81,.88,d));
    float panel = glint(line+36.,1.32)+.58*glint(line+30.,.68);
    vec3 ghost = vec3(.08,.73,.69)*glint(line+26.,1.9);
    float rim = glint(r-51.5,.46) * (.12+.38*abs(ray.x));
    light += awake.y * ((vec3(.76,.93,1.)*panel*.65+.24*ghost)*shade + ARC*rim);
}
#endif
`;
