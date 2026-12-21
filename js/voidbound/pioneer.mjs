import { solarShadow } from './ship-light.mjs';
import { orbitalSun, rescueSun } from './scene-sun.mjs';
import { pioneerMesh } from './pioneer-geometry.mjs';
import { wreckPose, wreckMaterial, ruptures } from './pioneer-wreck.mjs';
import { pioneerCamera, pioneerPose } from './first-flight.mjs';

// The hull and every lamp use the same perspective divide as the Canvas poses.
// Scale offsets about the ship, so the gate pulls the entire silhouette inward.
const flight = `
uniform vec2 resolution;
uniform vec4 placement;
uniform vec4 steering;
const float depthRate = ${pioneerCamera.depth};
const float frameWidth = ${pioneerCamera.width};
mat2 rotate(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
vec3 toCamera(vec3 p) {
  p.yz = rotate(steering.z) * p.yz;
  p.xz = rotate(steering.x) * p.xz;
  p.xy = rotate(steering.y) * p.xy;
  return p;
}
vec2 unit() {
  return .02 * frameWidth * resolution.x * placement.w / (placement.z * resolution);
}
vec2 sight() {
  return (placement.xy - .5) * resolution / resolution.x * (100. * depthRate / frameWidth);
}
vec4 project(vec3 eye) {
  float w = 1. + depthRate * eye.z / placement.z;
  vec2 offset = eye.xy - sight() * eye.z;
  return vec4((2. * placement.xy - 1.) * w + offset * unit(), eye.z / 126., w);
}`;

// Align the long side of the shadow map with the projected transfer tunnel.
// Both poses use the inverse of the exact attitude used to project the ship.
const hullVertex = `#version 300 es
precision highp float;
${flight}
${orbitalSun}
${rescueSun}
uniform float time;
uniform bool damaged;
uniform bool depthOnly;
out vec3 shadowPosition;
flat out vec3 keyLight;
flat out vec3 cameraRay;
layout(location=0) in vec3 point;
layout(location=1) in vec2 finish;
out vec3 eye;
out vec3 model;
flat out vec2 surface;
void main() {
  model = point;
  surface = finish;
  vec2 source = damaged ? planetSun(1.,time)/vec2(1600.,900.) :
                         vec2(0.,1.)+orbitSun(time,1.)/vec2(1672.,-941.);
  keyLight = normalize(vec3((source-.5)*vec2(1.,.5625)*(100.*depthRate/frameWidth),1.));
  vec3 sun = transpose(mat3(toCamera(vec3(1,0,0)),toCamera(vec3(0,1,0)),toCamera(vec3(0,0,1))))*keyLight;
  vec3 across = normalize(vec3(1,0,0)-sun*sun.x);
  vec3 up = cross(sun,across);
  shadowPosition = vec3(dot(point,across),dot(point,up),-dot(point,sun))/vec3(54.,30.,57.);
  eye = toCamera(point);
  cameraRay = vec3(sight(),1.) * (placement.z / depthRate);
  gl_Position = depthOnly ? vec4(shadowPosition,1.) : project(eye);
}`;

const hullFragment = `#version 300 es
precision highp float;
in vec3 shadowPosition;
in vec3 eye;
in vec3 model;
flat in vec3 keyLight;
flat in vec3 cameraRay;
uniform vec4 steering;
flat in vec2 surface;
uniform sampler2D alloy;
uniform sampler2D frame;
uniform sampler2D plating;
uniform highp sampler2DShadow shadowMap;
uniform float time;
out vec4 color;
${wreckMaterial}

vec3 sampleSkin(sampler2D skin, vec3 p, vec3 w) {
  return texture(skin,p.yz,-.51).rgb * w.x + texture(skin,p.xz,-.51).rgb * w.y + texture(skin,p.xy,-.51).rgb * w.z;
}

float power(float x, float n) {
  return pow(max(0.,x),n);
}

void main() {
  vec3 n = normalize(cross(dFdy(eye),dFdx(eye)));
  vec3 v = normalize(cameraRay + eye);
  vec3 local = normalize(cross(dFdy(model),dFdx(model)));
  vec3 uvz = shadowPosition*.5+.5-vec3(0.,0.,.00026);
  float shadow = texture(shadowMap,uvz);

  // Three physical scales: exposed equipment behind the armor, seams and
  // embossing on the plates themselves, and oil collecting in their grooves.
  float finish = surface.x;
  vec3 w = pow(abs(local),vec3(5.));
  w /= dot(w,vec3(1.));
  vec3 pipes = sampleSkin(frame, model * .031, w);
  vec3 panel = sampleSkin(plating, model * .037 + .33, w);
  float seams = texture(alloy,model.xy * vec2(.031,.071) + model.z * .056).r;
  float grit = texture(frame, model.xz * .022 + model.y * .041).g;
  float machinery = finish == 3. ? 1. : finish == 0. ? .43 : .08;
  vec3 metal = clamp(mix(panel, pipes, machinery) * 1.46 - .254, .04, 1.14);
  float relief = dot(metal,vec3(.27,.53,.2)) + .28 * seams + .15 * grit;
  float occlusion = mix(.31,1.,smoothstep(.23,.65,relief));
  float gloss = clamp(.42 + .8 * (relief - .4) + .25 * grit, .2, .94);
  n = normalize(n + vec3(dFdx(relief),dFdy(relief),0.) * .68);

  // Brushed steel, worn ivory paint, brass and dark equipment recesses.
  vec3 pigment = vec3(.51,.54,.6);
  if (finish == 1.) pigment = vec3(.96,.93,.85);
  if (finish == 2.) pigment = vec3(.91,.53,.24);
  if (finish == 3.) pigment = vec3(.28,.32,.38);
  pigment *= mix(vec3(.61,.53,.51),vec3(1.),smoothstep(.13,.59,seams + .25 * grit));
  vec3 albedo = pigment * surface.y * (.28 + 1.26 * metal);
  float boost = steering.w;
  float light = max(0.,dot(n,keyLight));
  float rim = power(1. + dot(v,n),3.);
  vec3 reflected = reflect(v,n);
  float glint = dot(reflected,keyLight);
  float specular = power(glint,19.) * .35 + power(glint,112.) * 2.7;
  vec3 direct = vec3(1.,.774,.56) * shadow * light;
  vec3 sky = vec3(.185,.222,.29) + vec3(.083,.153,.221) * max(0.,-n.y);
  float hinge = power(1. - abs(dot(n,normalize(vec3(-.08,.7,-.62)))),6.);
  sky += vec3(.211,.215,.267) * max(0.,n.y) * (.45 + .55 * hinge);
  float earth = power(dot(reflected,vec3(.31,-.92,.24)),5.);
  float dawn = power(glint,16.)*shadow;
  vec3 bounce = vec3(.076,.208,.37) * earth + vec3(1.,.49,.186) * dawn;
  float collar = max(0.,1. - abs(model.x - 9.) / 6.);
  float ao = occlusion * (1. - .7 * collar * step(length(model.yz),7.3));
  vec3 hull = albedo * (sky * ao + direct * 1.45);
  hull += mix(vec3(1.),pigment,.48) * gloss * (bounce * ao + direct * specular);
  hull += vec3(1.,.61,.295) * rim * shadow * (light * 1.31 + .021);
  // Catch the thin reflection of sunrise on the lip of the armor.
  float horizon = power(1. - abs(reflected.y + .21),12.);
  hull += vec3(1.,.615,.356) * horizon * gloss * ao * (.137 + .53 * max(0.,reflected.x));
  // Narrow collection traces over dark blue cells. Keep the panel grid
  // in wing coordinates so it rolls with the ship through the crossing.
  if (finish == 6.) {
    float span = abs(model.y)-10.;
    vec2 wafer = vec2(abs(abs(model.x+18.)-8.1-.1*span),span);
    vec2 grid = abs(fract(wafer * vec2(1.36,1.667))-.5);
    vec2 fade = 1.-smoothstep(vec2(.1),vec2(.65),fwidth(wafer));
    float lines = dot(smoothstep(vec2(.42),vec2(.5),grid),fade);
    vec3 cell = vec3(.064,.19,.355)*surface.y;
    hull = cell*(sky+1.8*direct+vec3(.46)) + vec3(.26,.42,.59)*(.25*lines+.21*hinge);
    hull += shadow*(.16+.62*light)*vec3(.36,.52,.8)*power(glint,8.);
  }
  if (damaged) {
    hull = scorched(hull, albedo, seams, grit, rim, shadow);
  } else {
    hull += vec3(.085,.39,.8) * exp(-.44 * (model.x + 50.)) * (.26 + .47 * max(0.,-n.x)) * (.68 + .35 * boost);
    hull += vec3(.126,.49,1.) * boost * (.16 + .46 * rim) * smoothstep(-6.,48.,model.x);
    if (finish == 4.) hull = vec3(1.52,.805,.33) * surface.y * (.88 + .23 * grit);
    if (finish == 5.) {
      float wave = sin(12. * atan(model.y,model.z) - 7. * time);
      hull = vec3(.24,.81,1.34) * surface.y * (.68 + .28 * wave + .6 * boost);
    }
  }
  color = vec4(hull,1.);
}`;

// Small, instanced optical glows. Defining the plume along the projected drive
// axis keeps the exhaust attached to the nozzle even at the steepest bank.
const flareVertex = `#version 300 es
precision highp float;
${flight}
layout(location=0) in vec4 lamp;
out vec2 uv;
out vec2 offset;
flat out float power;
void main() {
  vec2 corners[6] = vec2[6](vec2(0), vec2(1,0), vec2(1), vec2(0), vec2(1), vec2(0,1));
  vec2 q = corners[gl_VertexID];
  vec3 eye = toCamera(lamp.xyz);
  vec3 forward = toCamera(vec3(1,0,0));
  vec2 axis = normalize(forward.xy - sight() * forward.z);
  power = lamp.w;
  uv = power == 1. ? mix(vec2(-62.,-18.),vec2(24.,18.),q) : (q * 2. - 1.) * vec2(8.,3.);
  offset = mat2(axis,vec2(-axis.y,axis.x)) * uv;
  gl_Position = project(eye);
  gl_Position.xy += offset * unit();
  gl_Position.z -= .028;
}`;

const flareFragment = `#version 300 es
precision highp float;
uniform float time;
in vec2 uv;
in vec2 offset;
flat in float power;
out vec4 color;
uniform vec4 burn; // visible length, downstream travel, projected axis, depth per unit
uniform vec4 steering;
float hash(vec2 p) {
  vec3 a = fract(p.xyx * vec3(.1031,.11369,.13787));
  a += dot(a, a.yzx + 19.19);
  return fract((a.x + a.y) * a.z);
}
float field(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i),hash(i + vec2(1,0)),f.x),
             mix(hash(i + vec2(0,1)),hash(i + 1.),f.x),f.y);
}
float sq(float n) { return n * n; }

// Integrate a thin expanding sheath along the line of sight. Lift the projected
// distance back into nozzle coordinates before advecting the hot streaks.
vec3 plasma(vec2 p) {
  float downstream = max(0.,-p.x);
  float stretch = 1. + downstream * burn.w / burn.z;
  float run = downstream * (1. - 50. * burn.w) / (burn.z * stretch);
  float age = run / burn.x;
  float fade = (1. - smoothstep(.19,1.,age)) * exp(-age * 1.49 - max(0.,p.x) * 1.75);
  float flow = run - burn.y;
  float growth = smoothstep(0.,16.,run);
  float radius = 1.83 + .064 * run;
  float wobble = (field(vec2(flow * .128,17.)) - .5) * growth;
  float y = p.y / stretch - .112 * wobble * radius;
  float side = y / radius;
  float haze = exp(-.46 * side * side);
  float footprint = fwidth(side);
  float softness = 1. / (1. + 12. * footprint * footprint);
  float shell = 0.;
  float wisps = 0.;
  float filaments = 0.;
  if (abs(side) < 1.76 && age < 1.) {
    // Multiple depths preserve translucent edges as the core recedes. Thin
    // strands ride the slower outer boundary of the hot expanding column.
    for (int i = 0; i < 8; ++i) {
      float z = (float(i) - 3.5) * .302;
      float radial = length(vec2(side,z));
      float stepFlow = run - burn.y * (.83 + .12 * z);
      vec2 seed = vec2(stepFlow * .157 + 8. * z,side * 6. + 17. * z);
      float eddy = field(seed) - .5;
      float detail = field(vec2(seed.x * 1.79, seed.y * 2.9 + eddy));
      float band = 1. + growth * (.34 * eddy + .116 * (detail - .5));
      float edge = exp(-sq(radial - band) * 44. * softness);
      shell += edge * (.51 + .91 * detail) * softness;
      wisps += exp(-sq(radial - .72) * 8.) * detail * detail * (.75 + eddy);
      float filament = radial - (1.09 + .11 * z + .21 * eddy);
      filaments += exp(-sq(filament) * 360. * softness) * detail * softness;
    }
  }
  float spine = y - growth * .085 * sin(flow * .393);
  float streak = field(vec2(flow * .214,y * 1.68));
  vec3 light = vec3(.015,.074,.229) * haze;
  light += vec3(.013,.067,.168) * shell + vec3(.039,.17,.31) * wisps;
  light += vec3(.038,.137,.29) * filaments * smoothstep(0.,6.,run);
  light += vec3(.065,.345,.69) * exp(-sq(side) * 2.9) * (.76 + .51 * streak);
  light += vec3(.45,.78,.92) * exp(-sq(spine / (.85 + .009 * run)) - .83 * age);
  light += vec3(.91,1.,1.) * exp(-sq(spine / .42) - 2.5 * age) * (.62 + .7 * streak);
  return light * fade * (.85 + .83 * steering.w);
}

void main() {
  float d = length(uv);
  vec2 streak = abs(offset);
  vec3 glow;
  if (power == 1.) {
    glow = plasma(uv);
    float gain = .73 + .27 * steering.w;
    glow += gain * vec3(.025,.125,.29) * exp(-d * d * .016);
    glow += gain * vec3(.179,.58,.98) * exp(-d * d * .24);
    glow += gain * vec3(.4,.81,1.) * exp(-streak.x * .16 - streak.y * 5.2);
    glow += gain * vec3(.025,.183,.294) * exp(-d * .125 - abs(uv.y) * .46);
    glow += gain * vec3(.024,.212,.29) * exp(-streak.x * .086 - abs(streak.y - .85) * 4.);
    glow *= 1. - smoothstep(14.,18.,abs(uv.y));
    glow *= 1. - smoothstep(55.,62.,-uv.x);
    glow *= 1. - smoothstep(17.,24.,uv.x);
  } else {
    float pulse = .89 + .11 * sin(time * 2.1 + power * 15.);
    glow = vec3(1.,.373,.088) * (exp(-d * 1.5) + .46 * exp(-streak.x * .49 - streak.y * 8.));
    glow += vec3(1.,.84,.57) * exp(-d * d * 11.);
    glow *= power * pulse;
  }
  // The fallback atlas has a transparent backdrop. Keep the additive emission
  // as premultiplied light when the frame is captured for that renderer.
  color = vec4(glow,max(glow.r,max(glow.g,glow.b)));
}`;

function vertexArray(gl, data, instanced) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  if (instanced) {
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(0, 1);
  } else {
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, null);
  gl.bindVertexArray(null);
  return vao;
}

export function createPioneer(gl, compile, { atlas = false } = {}) {
  const hull = compile(gl, hullFragment, hullVertex);
  const flares = compile(gl, flareFragment, flareVertex);
  if (!hull || !flares) return null;
  const { faces, lights } = pioneerMesh();
  const armor = vertexArray(gl, faces, false);
  // Only the hull and marker lights belong in a fallback pose.
  const emitters = atlas ? lights.filter((_, i) => lights[i - i % 4 + 3] !== 1) : lights;
  const lamps = vertexArray(gl, emitters, true);
  const vertexCount = faces.length / 5;
  const lampCount = emitters.length / 4;
  const shadow = solarShadow(gl,compile,armor,vertexCount,hullVertex,1792,640);
  const shadowDamage = gl.getUniformLocation(shadow.pass.program,'damaged');
  const shadowLocation = gl.getUniformLocation(hull.program, 'shadowMap');
  const damage = gl.getUniformLocation(hull.program, 'damaged');
  gl.useProgram(hull.program);
  gl.uniform3fv(gl.getUniformLocation(hull.program, 'ruptures[0]'), ruptures.flat());

  for (const pass of [hull, flares, shadow.pass]) {
    pass.uniforms.placement = gl.getUniformLocation(pass.program, 'placement');
    pass.uniforms.steering = gl.getUniformLocation(pass.program, 'steering');
  }
  const burn = gl.getUniformLocation(flares.program, 'burn');

  function use(pass, vao, seconds, pose) {
    gl.useProgram(pass.program);
    gl.bindVertexArray(vao);
    gl.uniform4f(pass.uniforms.placement, pose.x, 1 - pose.y, pose.range, atlas ? 1 : pose.collapse);
    gl.uniform4f(pass.uniforms.steering, pose.yaw, pose.elevation, pose.bank, pose.boost);
    gl.uniform1f(pass.uniforms.time, seconds);
    gl.uniform2f(pass.uniforms.resolution, gl.drawingBufferWidth, gl.drawingBufferHeight);
  }

  return (seconds, alloyTexture, machinery = alloyTexture, plating = alloyTexture, damaged = false) => {
    if (!damaged && !atlas && seconds >= pioneerCamera.duration) return;
    const pose = damaged ? wreckPose(seconds) : pioneerPose(seconds);
    use(shadow.pass,armor,seconds,pose);
    gl.uniform1i(shadowDamage,damaged ? 1 : 0);
    // The offline atlas offsets the viewport to centre each pose in its
    // cell. Only that renderer needs to restore a non-default viewport.
    const viewport = atlas && gl.getParameter(gl.VIEWPORT);
    shadow.render();
    if (viewport) gl.viewport(...viewport);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    use(hull, armor, seconds, pose);
    gl.uniform1i(damage, damaged ? 1 : 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, alloyTexture);
    gl.uniform1i(hull.uniforms.alloy, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, machinery);
    gl.uniform1i(hull.uniforms.frame, 2);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, plating);
    gl.uniform1i(hull.uniforms.plating, 3);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, shadow.image);
    gl.uniform1i(shadowLocation, 5);
    gl.drawArrays(gl.TRIANGLES, 0, vertexCount);
    if (!damaged) {
      use(flares, lamps, seconds, pose);
      gl.uniform4f(burn, pose.reach, pose.flow, pose.axis, pose.depth);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, lampCount);
      gl.blendFunc(gl.ONE, gl.ZERO);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
    }
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE2);
  };
}
