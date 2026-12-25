/**
 * The ringed planet as every window shows it, for a camera on its way there. STAND is the place of
 * the camera, RAY where it looks and LIGHT the way to the star, all in the frame of fallen-light.mjs.
 * SKY is ready for the screen, and so is the result. It needs the sky of planet.mjs.
 */
export const ringedAfar = `
vec3 ringedFrom(vec3 sky, vec3 stand, vec3 ray, vec3 light, float pixel) {
  float along = -dot(stand,ray);
  if (along <= 0.) return sky;
  vec3 rim = stand+along*ray;
  float r = length(rim), edge = pixel*along, body = clamp((1.-r)/edge+.5,0.,1.), hit = 1e9;
  // Its air is a thin line of light around the side of the star.
  float height = r-1., side = smoothstep(-.32,.64,dot(rim/r,light))*sunlight();
  const vec3 air = vec3(.5,.36,.24);
  float hangs = max(0.,height);
  vec3 rgb = sky+(1.-sky)*(1.-exp(-1.32*air*side*(.8*exp(-60.*hangs)+.2*exp(-13.*hangs))));
  if (body > 0.) {
    hit = along-sqrt(max(0.,1.-r*r));
    vec3 m = normalize(stand+hit*ray);
    float through = -m.y/light.y, shade = 1.;
    // The star is wide, so the shadow of the ring is soft.
    if (through > 0.) shade = exp(-1.9*ringMatter((m+through*light).xz,max(.05,4.*edge)));
    vec3 ground = brokenGround(vec3(-m.x,m.y,-m.z),vec3(-light.x,light.y,-light.z),shade)+air*side*exp(38.*min(0.,height));
    // Nearer than from the bridge the night is deeper, and the lava stands out against it.
    ground *= mix(vec3(.46,.42,.44),vec3(1.7,1.45,1.3),smoothstep(.05,.34,ground.r-.6*ground.b));
    rgb = mix(rgb,1.-exp(-1.32*ground),body);
  }
  float way = -stand.y/ray.y;
  if (way <= 0.) return rgb;
  vec2 place = (stand+way*ray).xz;
  float orbit = length(place);
  if (orbit < 1.2 || orbit > ringEnd) return rgb;
  // A pixel covers more of the ring where it runs away from us.
  float across = pixel*way, blur = across*mix(1.,1./max(.012,abs(ray.y)),abs(dot(place/orbit,normalize(ray.xz))));
  vec2 turned = turn(.013*time)*place;
  float matter = ringLane(place,blur);
  // Rubble gathers in long wisps that run around the planet.
  matter *= .72+.80*textureLod(clouds,vec2(9.*orbit,.8*atan(turned.y,turned.x)),max(0.,log2(blur*9.*float(textureSize(clouds,0).x)))).r;
  // The planet stands between the star and a part of the ring, and the farther behind it, the softer its shadow.
  vec3 at = vec3(place.x,0.,place.y);
  float after = -dot(at,light), wide = .03+.10*max(0.,after);
  float open = after < 0. ? 1. : smoothstep(1.-wide,1.+wide,length(cross(at,light)));
  vec3 seen = ringTint(orbit,ringShade(orbit,blur))*(vec3(1.42,1.15,.88)*(.42+.62*min(matter,1.15))*open*sunlight()+1.3*ringEmber(orbit)+vec3(.150,.140,.175));
  return mix(rgb,1.-exp(-1.32*seen),.90*(1.-exp(-1.9*matter))*(way < along ? 1. : 1.-body));
}`;
