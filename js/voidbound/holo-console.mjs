import { consoleDisplays } from './console-light.mjs';
import { instrumentGrain } from './instrument-grain.mjs';

// The five banks visible in this crop. These are the corners and switch
// centres from scripts/voidbound-bridge/places.py, in the same plate pixels.
const banks = [
  [[203,653.5], [219,652.5], [233,666], [216,667.5], [3,3]],
  [[225,652.5], [252,651.5], [264.5,664.5], [237,667], [4,3]],
  [[257,651], [284,650], [300,662], [270,665], [4,3]],
  [[534.5,610.5], [559,610.5], [565,637], [540,637], [3,6]],
  [[601,641.5], [654,641.5], [657.5,649], [604,649], [8,2]],
];
const keys = [
  [314,586], [316.2,594.5], [317.8,599.2], [319.3,604.3], [324,612.5],
  [328.3,586], [331,594.5], [332.3,599], [334.5,604], [334.5,611.5],
];
const vec = pair => `vec2(${pair.join(',')})`;
const keypad = index => `keypad(p,lit,${banks[index].map(vec).join(',')});`;

// A second exposure of the pilot's scopes. The full bridge has already
// supplied the markings, so only the moving traces need drawing again.
export const holoConsole = `
#ifdef FILM_DETAIL
precision highp int;
${consoleDisplays('false', '405./height')}
${instrumentGrain}

float ridge(float distance, float width) {
  float blur = .55*405./height;
  return 1.-smoothstep(width-blur,width+blur,abs(distance));
}

// Catch an upside-down, out-of-focus image of the projection in tilted
// glass and polished metal. Its centre follows the actual projector.
vec3 reflectionInDesk(vec2 film, float tilt) {
  vec2 delta = film-lamp;
  vec2 echo = lamp+vec2(delta.x-.28*delta.y,-delta.y*tilt);
  float width = max(1.,log2(height/57.));
  vec3 reflection = textureLod(light,vec2(echo.x*9./16.,1.-echo.y),width).rgb;
  return min(reflection,vec3(.88))*mood.x;
}

// P is on the original 1672 by 941 plate. The rim, the slight bow in
// each display and the finish of the case stay on their own planes.
vec3 glassFace(vec3 metal, vec3 reflection, vec2 p, vec2 size, bool receiver) {
  vec2 d = abs(p)-size;
  float bezel = max(d.x,d.y);
  float corner = length(max(d+2.,vec2(0.)))-2.;
  vec3 base = sqrt(max(metal,vec3(0.)));
  vec3 phosphor = receiver ? rangeScope(p,base,-1.,mood.w) : signalScope(p,base,-1.,mood.w);
  float contrast = mix(.48,.11,mood.y);
  // The soft original still supplies the glow behind each line.
  vec3 glass = linear(phosphor)*contrast;
  float strip = (p.x-.41*p.y)/size.x;
  float specular = exp2(-6.*(strip-.46)*(strip-.46));
  float coating = .39+.61*specular;
  float edge = smoothstep(-4.,-1.,bezel);
  glass += reflection*coating*.32;
  glass += vec3(.025,.065,.11)*specular*contrast;
  glass *= 1.-.50*edge;
  float lip = ridge(corner-.25,.18)+.34*ridge(corner-1.42,.10);
  float above = .5-.5*p.y/size.y;
  vec3 chrome = vec3(.15,.35,.49)*(.15+.86*above+.39*specular);
  metal *= 1.-.69*ridge(corner-.8,.96);
  metal += (chrome*contrast+.26*reflection)*lip;
  float cover = 1.-smoothstep(-.25,.16,corner);
  return mix(metal,glass,cover*.58);
}

// Preserve the changing brightness from the original exposure. Mould
// the edge of each amber cap and let a sliver of the glass catch light.
void keyCap(vec2 q, inout vec3 lit) {
  float d = .75*max(abs(q.x),abs(q.y))+.25*length(q);
  float pixel = .24*405./height;
  float lens = 1.-smoothstep(.68-pixel,.68+pixel,d);
  float rim = 1.-smoothstep(.06,.12+pixel,abs(d-.78));
  float core = exp2(-6.*dot(q,q));
  float spec = pow(max(0.,.95-.74*abs(q.x+.27)-.58*abs(q.y+.57)),5.);
  vec3 rimLight = mix(vec3(.3,.093,.022),vec3(.55,.69,.77),spec);
  vec3 cap = lit*(.13+.82*lens+.26*core);
  cap += (.19*rimLight*rim*(.66-.48*q.y)+.24*spec)*mix(1.,.26,mood.y);
  lit = mix(lit,cap,.88);
}

// Inverse projection onto a rectangle of switches. This matches the
// perspective in the original artwork, including the sloping end rows.
void keypad(vec2 p, inout vec3 lit, vec2 a, vec2 b, vec2 c, vec2 d, vec2 count) {
  vec2 w = inverse(mat2(b-c,d-c))*(a-b+c-d);
  vec2 cell = inverse(mat2(b-a+w.x*(b-p),d-a+w.y*(d-p)))*(p-a);
  if (all(lessThan(abs(cell-.5),vec2(.5)))) keyCap(fract(cell*count)*2.-1.,lit);
}

void switches(vec2 p, inout vec3 lit) {
  if (p.x>202. && p.x<301. && p.y>649. && p.y<668.) {
    ${keypad(0)}
    ${keypad(1)}
    ${keypad(2)}
  } else if (p.x>534. && p.x<566. && p.y>610. && p.y<638.) {
    ${keypad(3)}
  } else if (p.x>600. && p.x<658. && p.y>641. && p.y<650.) {
    ${keypad(4)}
  } else if (p.x>310. && p.x<339. && p.y>583. && p.y<615.) {
    const vec2 centre[${keys.length}] = vec2[](${keys.map(vec).join(',')});
    for (int i=0; i<${keys.length}; i++) {
      vec2 q = p-centre[i];
      q.x += .32*q.y;
      q /= vec2(2.9,2.1);
      if (all(lessThan(abs(q),vec2(1.)))) keyCap(q,lit);
    }
  }
}

vec3 desk(vec3 relit, vec3 metal, vec2 copy, vec2 film) {
  // copyRoom copies whole pixels. Undo its exact rounding as well as
  // the zoom so the fine phosphor line lands in the middle of its glow.
  vec2 full = vec2(textureSize(light,0));
  float scale = full.x/plate.x;
  vec2 start = floor(vec2(part.x*scale,full.y-(part.y+part.w)*scale)+.5);
  vec2 p = (start+copy*vec2(textureSize(room,0)))/full;
  p = vec2(p.x,1.-p.y)*plate;
  float pixel = 405./height;
  vec2 marks = grit(p*vec2(.58,3.1),pixel*3.1);
  vec2 wear = grit(p*1.74,pixel*1.74);
  float tooth = .24*marks.x+.15*wear.x;
  vec2 stepUV = 1./vec2(textureSize(room,0));
  vec3 across = textureLod(room,copy+vec2(stepUV.x,0.),0.).rgb;
  vec3 up = textureLod(room,copy+vec2(0.,stepUV.y),0.).rgb;
  vec3 base = sqrt(max(metal,vec3(0.)));
  vec2 slope = vec2(dot(across-base,vec3(.29,.55,.16)),dot(up-base,vec3(.29,.55,.16)));
  float edge = smoothstep(.0,.14,length(slope));
  float bevel = clamp(dot(slope,vec2(.56,-.93))*5.,-.61,1.);
  float lamps = smoothstep(.12,.44,base.r-base.b);
  float surface = mix(.52,.09,mood.y);
  vec3 echo = reflectionInDesk(film,1.28);
  // Highlights and shadows from the cap of each existing switch. Leave
  // the dark edges next to the caps in shadow even under a bright scan.
  relit *= 1.+tooth+.34*bevel;
  relit += vec3(1.,.36,.04)*surface*lamps*(.14+.51*max(0.,bevel));
  relit += (vec3(.08,.15,.24)*surface+echo*.16)*max(0.,bevel)*edge;
  relit += echo*(.018+.092*edge+.016*wear.y);
  switches(p,relit);
  vec2 q = screenPoint(p);
  if (abs(q.x)<60. && abs(q.y)<31.) {
    relit = glassFace(relit,echo,q,vec2(57.,28.),true);
  } else {
    bool inboard = p.x>500.;
    vec2 small = p-(inboard ? vec2(623.,626.) : vec2(376.,618.));
    small.x -= small.y*(inboard ? .18 : .36);
    vec2 size = inboard ? vec2(26.,11.) : vec2(19.,12.);
    if (all(lessThan(abs(small),size+3.))) relit = glassFace(relit,echo,small,size,false);
  }
  return max(relit,vec3(0.));
}

// Behind the two lit rings sits a recessed objective in a turned steel
// housing. The light at the centre is the foot of the fan of rays.
vec3 projector(vec2 copy, inout vec3 back) {
  vec3 centre = toConsole*vec3(lamp,1.);
  vec2 q = (copy-centre.xy/centre.z)*part.zw*vec2(1.,2.6);
  float r = length(q);
  if (r > 45.) return vec3(0.);
  vec2 radial = q/max(.01,r);
  float shine = pow(abs(dot(radial,vec2(.8,.6))),6.);
  float blue = .5+.5*radial.y;
  float ring = ridge(r-9.1,.54)+.56*ridge(r-7.6,.34)+.32*ridge(r-5.4,.21);
  vec3 steel = mix(vec3(.64,.36,.14),vec3(.26,.57,.91),blue);
  float seat = ridge(r-8.42,.50);
  vec3 frame = steel*(.05+ring*(.16+1.22*shine))*(.22+.68*mood.x)*(1.-.87*seat);
  back = mix(back,frame,1.-smoothstep(9.8,10.6,r));
  float core = exp2(-.15*r*r), beam = exp2(-.13*r);
  float bevel = .5+.5*dot(radial,vec2(-.6,.8));
  float bezel = .38*ridge(r-7.5,.27)*(.4+.8*shine)+.93*ridge(r-5.36,.31)*(.5+bevel);
  return mood.x*(.42+.58*mood.x)*(vec3(.075,.70,1.)*(.51*beam+bezel)+vec3(.62,1.,1.)*2.15*core);
}
#endif
`;
