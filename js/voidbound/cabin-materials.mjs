import { cableTwitch } from './bay-light.mjs';

// Perspective in 1600 × 900 gate coordinates. The cable of the engine bay and
// its sparks share a damped pendulum displacement.
export const projection = `
${cableTwitch}
const vec2 center = vec2(800.,450.);
const float focal = 1260.;
float swing(float t) { return 5.1*sin(t*2.21)*exp(-.19*t)+1.3*sin(.87*t)+twitch(t); }
vec3 lift(vec3 p) {
  return vec3((p.xy-center)*(1.+p.z/focal),p.z);
}
vec4 project(vec3 eye) {
  float w = 1.+eye.z/focal;
  return vec4(eye.xy/vec2(800.,-450.),eye.z/focal,w);
}
`;

export const objectVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 point;
layout(location=1) in vec2 finish;
uniform float phase;
uniform float time;
out vec3 eye;
out vec3 model;
flat out vec2 surface;
${projection}
mat2 turn(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
void main() {
  model = point;
  surface = finish;
  if (phase == 0.) {
    vec3 miniature = point*vec3(.298,.298,-.298);
    miniature.yz = turn(-.24 + .064*sin(.31*time))*miniature.yz;
    miniature.xz = turn(.4+.32*sin(.51*time))*miniature.xz;
    miniature.xy = turn(.21)*miniature.xy;
    miniature.y *= -1.;
    eye = vec3(207.,-232.,0.)+miniature;
  } else {
    vec3 station = point;
    if (phase == 2.) {
      station.x += swing(time)*pow(max(0.,point.y/142.),1.57);
      station.z += sin(time*1.4)*point.y*.023;
    }
    eye = lift(station);
  }
  gl_Position = project(eye);
}`;

export const objectFragment = `#version 300 es
precision highp float;
uniform vec2 resolution;
uniform float time;
uniform float phase;
uniform sampler2D plate;
uniform sampler2D alloy;
uniform sampler2D frame;
uniform sampler2D plating;
// How bright the torn cable burns at its end.
uniform float arc;
in vec3 eye;
in vec3 model;
flat in vec2 surface;
out vec4 color;
${projection}

vec3 metal(vec3 p, vec3 weights) {
  return texture(plating,p.yz).rgb*weights.x + texture(plating,p.xz).rgb*weights.y
    + texture(plating,p.xy).rgb*weights.z;
}

vec3 target(vec3 n, vec3 weights) {
  vec3 skin = metal(model*.035,weights);
  float seams = skin.r + .6*texture(frame,model.xy*.07).g;
  float grid = .5+.5*cos(model.x*6.29);
  float key = max(0.,dot(n,normalize(vec3(-.23,-.71,-.63))));
  float edge = pow(1.-abs(n.z),3.);
  float stripe = exp2(-abs(model.x - 310.*sin(.92*time))*.059);
  float scan = .67+.33*cos(1.6*gl_FragCoord.y);
  float value = surface.y*(.28+seams)*(.39+.57*key);
  vec3 amber = vec3(1.,.564,.207);
  vec3 hull = vec3(.123,.048,.017) + amber*value*(.61+.36*scan);
  hull += amber*(.46*edge+.054*grid+.12*stripe);
  hull += vec3(1.,.91,.73)*stripe*(.29+.47*edge);
  if (surface.x == 13.) {
    vec2 d = abs(fract(model.xy/13.)-.5);
    hull *= .50+.31*smoothstep(.21,.43,max(d.x,d.y));
  }
  if (surface.x == 6. || surface.x == 7.) hull = vec3(1.,.99,.71);
  return hull;
}

vec3 powerFeed(vec3 n, vec3 weights) {
  vec3 housing = metal(model*.04,weights);
  vec3 equipment = texture(frame,model.xy*.034+.018*model.z).rgb;
  float material = surface.x;
  bool wire = material == 8.;
  vec3 coat = mix(equipment,housing,.35);
  if (material == 6.) coat *= vec3(.33,.23,.18);
  if (wire) coat = (.53+housing)*vec3(1.,.44,.141);
  if (material == 9.) coat *= vec3(.34,.39,.43);
  if (material == 10.) coat += vec3(.38,.34,.3);
  vec3 reflectance = reflect(normalize(eye+vec3(0,0,focal)),n);
  float spec = pow(max(.0,dot(reflectance,normalize(vec3(-.86,-.32,-.3)))),12.);
  float rim = pow(max(0.,1.-abs(n.z)),2.4);
  vec3 blue = vec3(.19,.63,.94);
  vec3 fire = vec3(1.,.346,.086);
  // The bare wires never quite cool down.
  float temperature = 1.6*arc-.55+.12*sin(.9*time)*sin(2.3*time);
  float spill = exp2(-abs(model.y-140.)*.046);
  vec3 hot = fire*spill*(.79+.81*temperature);
  vec3 light = blue*max(.0,-n.x)+vec3(.91,.061,.035)*max(.0,n.x)+.14;
  vec3 shade = coat*(light+hot)*surface.y + rim*(blue*.31+hot*.4)+.71*spec;
  if (wire) shade += hot*(.36+smoothstep(130.,141.,model.y));
  return shade;
}

vec3 paper(vec3 n) {
  vec2 uv = gl_FragCoord.xy/resolution;
  vec3 pigment = texture(plate,uv).rgb;
  vec2 fiber = (model.xy + model.z*vec2(.34,.16))*.017;
  float grain = texture(alloy,fiber).r-textureLod(alloy,fiber,3.6).r;
  vec3 light = normalize(vec3(-.36+.36*sin(.54*time),-.76,-.33));
  float fold = .5+.5*dot(light,n);
  float key = .56+.44*sin(.57*time);
  float sweep = model.x-(phase==1.?510.:903.) + .53*(model.y-516.)-63.*sin(.68*time);
  float glint = exp2(-abs(sweep)*.084);
  vec3 back = phase == 1. ? vec3(.38,.84,.94) : vec3(1.,.63,.31);
  vec3 bounce = vec3(1.,.84,.68) * glint*key*fold;
  float relief = .75 + .28*surface.y + .26*grain;
  return pigment*(relief+.18*fold) + .19*bounce + .12*back*(1.-fold)*key;
}

void main() {
  vec3 n = normalize(cross(dFdx(eye),dFdy(eye)));
  vec3 local = normalize(cross(dFdx(model),dFdy(model)));
  vec3 weights = pow(abs(local),vec3(4.));
  weights /= dot(weights,vec3(1.));
  vec3 material;
  if (phase == 0.) material = target(n,weights);
  else if (phase == 2.) material = powerFeed(n,weights);
  else material = paper(n);
  color = vec4(material,1.);
}`;
