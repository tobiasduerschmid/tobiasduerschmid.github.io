import { dockCamera, orbitalSun } from './scene-sun.mjs';
import { sunBehindShuttle } from './yard-shuttle.mjs';
import { filmDetail } from './film-detail.mjs';
import { yardRays } from './yard-lamps.mjs';

// Extract highlights after hidden surfaces are removed. Spreading only the
// bright part of the image lets tiny windows illuminate nearby armor without
// blurring the plate seams, backgrounds or UI.
const highlights = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D frame;

vec3 bright(vec2 p) {
  vec3 rgb = texture(frame,p).rgb;
  float peak = max(rgb.r,max(rgb.g,rgb.b));
  return rgb*smoothstep(.44,1.,peak)*peak;
}

void main() {
  vec2 pixel = 1./vec2(textureSize(frame,0));
  vec2 corner = vec2(pixel.x,-pixel.y);
  vec3 glow = bright(uv+pixel) + bright(uv-pixel)
            + bright(uv+corner) + bright(uv-corner);
  color = vec4(glow*.25,1.);
}`;

const lens = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D frame;
uniform sampler2D light;
uniform float phase;
uniform float time;
uniform float resolved;
// Where the view through a window still needs the second resolve.
uniform sampler2D glass;
uniform bool glazed;
uniform float strength;
// While a boat passes the Sun: its rays and its wide glow. Negative else.
uniform vec2 passing;
${dockCamera}
${orbitalSun}
${filmDetail}
${yardRays}

// MSAA covers polygon boundaries. The highlights, shadow edges and
// illuminated stripes inside a triangle need a second, image-space resolve.
float luma(vec3 rgb) { return dot(rgb,vec3(.25,.625,.125)); }
float sampleLuma(vec2 p) { return luma(textureLod(frame,p,0.).rgb); }

vec3 antialias(vec2 p) {
  vec2 texel = 1./vec2(textureSize(frame,0));
  vec2 x = vec2(texel.x,0.), y = vec2(0.,texel.y);
  vec3 rgb = textureLod(frame,p,0.).rgb;
  float c = luma(rgb);
  float n = sampleLuma(p+y), s = sampleLuma(p-y);
  float w = sampleLuma(p-x), e = sampleLuma(p+x);
  float hi = max(c,max(max(n,s),max(w,e)));
  float lo = min(c,min(min(n,s),min(w,e)));
  float span = hi-lo;
  if (span < max(.021,hi*.094)) return rgb;

  float nw = sampleLuma(p+y-x), ne = sampleLuma(p+y+x);
  float sw = sampleLuma(p-y-x), se = sampleLuma(p-y+x);
  float horizontal = abs(nw+sw-2.*w)+2.*abs(n+s-2.*c)+abs(ne+se-2.*e);
  float vertical = abs(nw+ne-2.*n)+2.*abs(w+e-2.*c)+abs(sw+se-2.*s);
  bool alongX = horizontal >= vertical;
  vec2 tangent = alongX ? x : y;
  vec2 normal = alongX ? y : x;
  float a = alongX ? n : e, b = alongX ? s : w;
  if (abs(c-a)<abs(c-b)) { normal = -normal; a = b; }

  // Follow both sides of a stair step. Reconstruct the line through its
  // ends and sample across it only on the side missing coverage.
  float mid = .5*(c+a);
  float threshold = .24*abs(c-a);
  vec2 origin = p+.5*normal;
  vec2 change = vec2(0.), reach = vec2(14.);
  const float taps[5] = float[5](1.,2.,3.5,6.,10.);
  for (int i=0; i<5; ++i) {
    vec2 stepUV = taps[i]*tangent;
    if (reach.x>10.) {
      change.x = sampleLuma(origin-stepUV)-mid;
      if (abs(change.x)>=threshold) reach.x = taps[i];
    }
    if (reach.y>10.) {
      change.y = sampleLuma(origin+stepUV)-mid;
      if (abs(change.y)>=threshold) reach.y = taps[i];
    }
    if (max(reach.x,reach.y)<=10.) break;
  }
  float end = reach.x<reach.y ? change.x : change.y;
  float shift = (end*(c-mid)<0.) ? .5-min(reach.x,reach.y)/(reach.x+reach.y) : 0.;
  float mean = (2.*(n+s+w+e)+nw+ne+sw+se)/12.;
  float fine = smoothstep(.09,.82,abs(c-mean)/span);
  // A soft floor catches subpixel rails and glints without moving stars.
  float coverage = .53*fine*smoothstep(.02,.36,abs(horizontal-vertical)/span);
  return textureLod(frame,p+normal*max(shift,coverage),0.).rgb;
}

vec3 spread(vec2 uv, float lod) {
  vec2 offset = .68/vec2(textureSize(light,int(lod)));
  return .25*(textureLod(light,uv+offset,lod).rgb
            + textureLod(light,uv-offset,lod).rgb
            + textureLod(light,uv+vec2(offset.x,-offset.y),lod).rgb
            + textureLod(light,uv+vec2(-offset.x,offset.y),lod).rgb);
}

// Turns the direction A by the direction B.
vec2 spin(vec2 a, vec2 b) { return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x); }
const vec2 irisTurn = vec2(cos(.29),sin(.29));

// The ship can eclipse the disc. Meter the highlights at the lens source
// after depth testing so the streak and diffraction fade with it. A boat that
// passes quickly would make this pump, so its shadow comes and goes by itself.
vec3 solarFlare(vec2 pixel, vec2 source) {
  vec2 center = source / (2.*dockCenter);
  vec2 d = pixel-source;
  float dist = length(d);
  if (dist > 680.) return vec3(0.);
  // Use a consistent footprint as render resolution adapts. At roughly
  // one solar diameter, partial eclipses dim continuously across frames.
  float level = max(0.,log2(float(textureSize(light,0).x)*19./(2.*dockCenter.x)));
  vec3 core = textureLod(light,vec2(center.x,1.-center.y),level).rgb;
  float energy = smoothstep(.035,.68,dot(core.gb,vec2(.4,.6)));
  vec2 seen = passing.x < 0. ? vec2(energy) : passing;
  // An eclipsed sun leaves nothing to add.
  if (seen == vec2(0.)) return vec3(0.);
  // The third and seventh multiple of the angle around the sun, as powers of
  // a point on the unit circle. Trigonometry in every pixel costs far more.
  vec2 once = dist > 0. ? d/dist : vec2(1.,0.);
  vec2 thrice = spin(spin(once,once),once);
  vec2 blade = spin(spin(spin(thrice,thrice),once),irisTurn);
  // A seven-blade iris gives a faint fan around a much brighter
  // horizontal streak. Taper the individual spikes before they reach
  // the ship and keep the area between the blades transparent.
  vec2 b2 = blade*blade, b4 = b2*b2, b8 = b4*b4;
  float primary = b8.x*b4.x*b2.x;
  float secondary = b8.y*abs(blade.y);
  float blades = primary*exp2(-dist/59.)+.28*secondary*exp2(-dist/49.);
  float streak = exp2(-abs(d.y)*.62-abs(d.x)/207.)
               + .23*exp2(-abs(d.y)*.13-abs(d.x)/144.);
  // Over the sunrise on launch day the blades throw long rays.
  vec3 gold = vec3(1.,.483,.134);
  if (phase == 3.) {
    float rays = b8.x*b4.x*exp2(-dist/150.)+.55*b8.y*b2.y*exp2(-dist/105.)+.3*pow(abs(thrice.y),9.)*exp2(-dist/88.);
    blades = .91*blades+.52*rays;
    gold = vec3(1.,.455,.112);
#ifdef FILM_DETAIL
    if (filmDetail()>0.) {
      // Long amber spokes at first light. Shape the iris before
      // applying the occlusion meter so the bow can still hide the Sun.
      blades+=1.45*primary*exp2(-dist/69.)+.35*secondary*exp2(-dist/53.);
      gold=vec3(1.,.431,.058);
      streak*=1.31;
    }
#endif
  }
  // From beside the picture it would lie over the sea like a seam.
  if (phase == 4.) streak = 0.;
  vec3 glare = gold*((.5+.22*abs(thrice.x))*blades+1.07*streak);
#ifdef FILM_DETAIL
  if (phase==2. && filmDetail()>0.) glare += craneRays(d,dist);
#endif
  glare += vec3(1.,.68,.284)*2.37*exp2(-dist/37.);
  vec3 wide = vec3(.95,.34,.104)*.44*exp2(-dist/105.);
  return (seen.x*glare+seen.y*wide)*(1.-smoothstep(485.,680.,dist));
}

// The star behind its plates, seen from outside the ship: its place in the picture,
// how strongly it dazzles and the radius of its disc.
uniform vec4 star;
// How much farther its plates are shut than the light may fall, see lightShare in count.mjs.
uniform float held;
vec3 starGlare(vec2 pixel) {
  vec2 d = pixel-star.xy;
  float r = length(d)/star.w;
  if (r > 16.) return vec3(0.);
  // The ship can cover it, and its plates close.
  vec2 at = star.xy/(2.*dockCenter);
  float level = max(0.,log2(float(textureSize(light,0).x)*1.1*star.w/(2.*dockCenter.x)));
  // Half of its disc dazzles as much as all of it.
  float energy = smoothstep(.02,.27,dot(textureLod(light,vec2(at.x,1.-at.y),level).gb,vec2(.4,.6)));
  float halo = .42*exp2(-r/1.3)+.17*exp2(-r/4.2);
  float streak = .20*exp2(-abs(d.y)/(.085*star.w)-abs(d.x)/(4.6*star.w));
  return energy*(vec3(1.,.60,.27)*halo+vec3(1.,.74,.46)*streak)*(1.-smoothstep(11.,16.,r));
}

// Its light breaks out between the plates in shafts. Each place gathers what shines on the way
// from there to the star, so whatever stands before the star throws a shadow through them.
vec3 starShafts(vec2 at, vec2 pixel) {
  float r = length(pixel-star.xy)/star.w;
  if (r > 9.) return vec3(0.);
  vec2 way = vec2(star.x,2.*dockCenter.y-star.y)/(2.*dockCenter)-at;
  float shifted = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec3 sum = vec3(0.);
  float left = 1.;
  for (int i=0; i<24; ++i) {
    vec3 seen = textureLod(light,at+way*(float(i)+shifted)/25.,2.).rgb;
    // Only warm light is that of the star: not the engines, not the air of the green world.
    sum += left*seen*seen*smoothstep(.02,.22,seen.r-seen.b);
    left *= .965;
  }
  // Before the shell they would only wash out its plates.
  return vec3(1.,.70,.36)*sum/12.*mix(.12,1.,smoothstep(1.5,2.4,r))*exp2(-r/3.2)*(1.-smoothstep(6.,9.,r));
}

// The part of the picture that fills the frame: a point that keeps its place, and the
// share of the width that is seen. Without a share it is all of it.
uniform vec3 framing;
// The light of the buoy under way: its place in the whole picture and its strength.
uniform vec3 beacon;
vec3 underWay(vec2 at) {
  float d = length((at-beacon.xy)*vec2(16.,9.)/16.);
  return beacon.z*vec3(.62,.86,1.)*(1.1*exp2(-d*d/3e-7)+.22*exp2(-d/.0016));
}

void main() {
  vec2 at = framing.z > 0. ? framing.xy+(uv-framing.xy)*framing.z : uv;
  // The printed strokes are already coverage-filtered. A second edge
  // resolve treats fine type as a staircase and erases thin serifs.
  float paper = phase == -1. ? 1. : 0.;
  float ready = max(paper,glazed && textureLod(glass,at,0.).a >= .5 ? 0. : resolved);
  vec3 scene = textureLod(frame,at,0.).rgb;
  if (ready < 1.) scene = mix(antialias(at),scene,ready);
  scene += (1.-scene)*underWay(at);
  float scale = clamp(log2(float(textureSize(frame,0).x)/1600.),0.,1.);
  vec3 near = textureLod(light,at,scale).rgb;
  vec3 wide = spread(at,2.+scale);
  vec3 veil = spread(at,4.+scale);
  vec3 glow = .22*near+.33*wide+.18*veil;
  // Warm scattering in the forward glass. Preserve the blacks out in space.
  float gold = max(0.,wide.r-wide.b);
  glow += gold*vec3(.57,.23,.025);
  // Over the lamps of a continent a wide bloom would run them together.
  float bloom = (phase == 1. || phase == 2.) ? .55 : phase == 4. ? .45 : .89;
  bloom = mix(bloom,.24,paper);
  vec3 film = scene + (1.-scene)*glow*bloom*(1.+held);
  if (phase == 5.) {
    vec2 pixel = vec2(uv.x,1.-uv.y)*2.*dockCenter;
    film = 1.-(1.-film)*exp(-star.z*starGlare(pixel)-2.6*sqrt(star.z)*starShafts(at,pixel));
  } else if (phase >= 2.) {
    bool dock = phase == 2.;
    vec2 sun = dock ? dockSun+vec2(0.,takeoff.tilt) : orbitSun(time,phase == 4. ? 1. : 0.);
    vec2 pixel = vec2(uv.x,1.-uv.y)*2.*dockCenter;
    vec3 flare = solarFlare(pixel,sun);
    float exposure = dock ? takeoff.sunlight : phase == 3. ? mix(.12,.81,dawn(time))*takeoff.sunrise : phase == 4. ? .5 : .81;
#ifdef FILM_DETAIL
    if (phase==3. && filmDetail()>0.) {
      exposure+=.22*takeoff.sunrise*(1.-dawn(time));
      flare*=vec3(1.08,.88,.61);
    }
#endif
    film = 1.-(1.-film)*exp(-flare*exposure);
    if (phase < 4.) film *= takeoff.aperture;
  }
  float grain = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  float vignette = .17*pow(length(uv-.5),2.);
  color = vec4(mix(scene,film*(1.-vignette)+.01*grain,strength),1.);
}`;

const transition = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D frame;
uniform float amount;
void main() { color = vec4(texture(frame,uv).rgb,amount); }`;

export function optics(gl, compile) {
  const threshold = compile(gl,highlights);
  const finish = compile(gl,lens);
  const dissolve = compile(gl,transition);
  if (!threshold || !finish || !dissolve) {
    return Object.assign(() => {}, { insert(amount, draw) { if (amount >= .5) draw(); } });
  }
  const frame = gl.createTexture();
  const light = gl.createTexture();
  const target = gl.createFramebuffer();
  let width;

  function allocate(texture, unit, w, mipmaps) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    // The default framebuffer is opaque. Its copy target must also be RGB.
    const format = mipmaps ? gl.RGBA : gl.RGB;
    gl.texImage2D(gl.TEXTURE_2D,0,format,w,Math.floor(w*9/16),0,format,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  }

  const phases = { press: -1, bridge: 1, yard: 2, departure: 3, lost: 4, outside: 5 };
  function capture() {
    if (width !== gl.drawingBufferWidth) {
      width = gl.drawingBufferWidth;
      allocate(frame,0,width,false);
      allocate(light,1,width/4,true);
      gl.bindFramebuffer(gl.FRAMEBUFFER,target);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,light,0);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    }
    const height = gl.drawingBufferHeight;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,frame);
    gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,width,height);
  }

  // Expose each camera once. Fading individual surfaces would reveal
  // the texture behind the eyes or hair. Reuse the lens buffer before
  // bloom and metering, which should see the combined light.
  function insert(amount, draw) {
    if (amount <= 0) return;
    if (amount >= 1) return draw();
    capture();
    draw();
    gl.useProgram(dissolve.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,frame);
    gl.uniform1i(dissolve.uniforms.frame,0);
    gl.uniform1f(dissolve.uniforms.amount,1-amount);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ZERO);
  }

  // A photograph that fills the picture has been through this lens before.
  // A strength of 0 passes it on as it is. RESOLVED, from 0 to 1, is the share
  // of the picture without stair steps, except behind GLASS, a window's matte.
  function develop(scene, seconds, resolved = false, strength = 1, glass = null, star = null, held = 0, { framing = [0,0,0], beacon = [0,0,0] } = {}) {
    capture();
    const height = gl.drawingBufferHeight;
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    gl.viewport(0,0,width/4,Math.floor(height/4));
    gl.useProgram(threshold.program);
    gl.uniform1i(threshold.uniforms.frame,0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,light);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.viewport(0,0,width,height);
    gl.useProgram(finish.program);
    gl.uniform1i(finish.uniforms.frame,0);
    gl.uniform1i(finish.uniforms.light,1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D,glass);
    gl.uniform1i(finish.uniforms.glass ??= gl.getUniformLocation(finish.program,'glass'),2);
    // A missing texture reads as opaque, which would be glass everywhere.
    gl.uniform1i(finish.uniforms.glazed ??= gl.getUniformLocation(finish.program,'glazed'),glass ? 1 : 0);
    gl.uniform1f(finish.uniforms.phase,phases[scene] ?? 0);
    gl.uniform1f(finish.uniforms.time,seconds);
    gl.uniform1f(finish.uniforms.resolved ??= gl.getUniformLocation(finish.program,'resolved'),Number(resolved));
    gl.uniform1f(finish.uniforms.strength ??= gl.getUniformLocation(finish.program,'strength'),strength);
    gl.uniform3fv(finish.uniforms.framing ??= gl.getUniformLocation(finish.program,'framing'),framing);
    gl.uniform3fv(finish.uniforms.beacon ??= gl.getUniformLocation(finish.program,'beacon'),beacon);
    gl.uniform1f(finish.uniforms.held ??= gl.getUniformLocation(finish.program,'held'),held);
    if (star) gl.uniform4fv(finish.uniforms.star ??= gl.getUniformLocation(finish.program,'star'),star);
    const boat = scene === 'yard' ? sunBehindShuttle(seconds) : undefined;
    gl.uniform2f(finish.uniforms.passing ??= gl.getUniformLocation(finish.program,'passing'),boat?.rays ?? -1,boat?.glow ?? -1);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  develop.insert = insert;
  return develop;
}
