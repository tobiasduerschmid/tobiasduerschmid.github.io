import { coreOptics } from './core-optics.mjs';
import { filmDetail } from './film-detail.mjs';

// Kite's optics and gyroscopes are registered to the 1600 × 900 control-room plate.
export const coreShader = `#version 300 es
precision highp float;

in vec2 uv;
out vec4 color;
uniform sampler2D plate;
uniform vec2 resolution;
uniform float time;
uniform float phase;
// How far each part is on: the innermost light, the eye, the rings, the hall.
uniform vec4 awake;
// How loud it speaks, and how far it has turned to who called it.
uniform vec2 life;

const float TAU = 6.28318530718;
const vec3 LENS = vec3(0.09, 1.00, 0.92);
const vec3 ARC = vec3(0.22, 0.86, 1.00);
const vec3 GOLD = vec3(1.00, 0.47, 0.13);

float square(float x) { return x*x; }
${filmDetail}
${coreOptics}

float glow(float x) { return 1.0 / (1.0 + x*x); }

vec2 rotate(vec2 point, float angle) {
    vec2 axis = vec2(cos(angle), sin(angle));
    return vec2(dot(point, axis), dot(point, vec2(-axis.y, axis.x)));
}

float seed(vec2 cell) {
    vec3 p = fract(cell.xyx * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y)*p.z);
}

float haze(vec2 p) {
    vec2 cell = floor(p);
    vec2 b = smoothstep(0.0, 1.0, fract(p));
    vec2 top = vec2(seed(cell), seed(cell + vec2(1.0, 0.0)));
    vec2 bottom = vec2(seed(cell + vec2(0.0, 1.0)), seed(cell + vec2(1.0)));
    vec2 columns = mix(top, bottom, b.y);
    return mix(columns.x, columns.y, b.x);
}

// Each orbit occupies a tilted plane. Intersect the viewing ray with that
// plane to recover distance and angle before perspective foreshortening.
vec3 orbit(vec2 pixel, float radius, float tilt, float spin, float travel, vec3 tint) {
    const float focal = 1250.0;
    float slope = sqrt(1.0 - tilt*tilt);
    vec2 view = rotate(pixel, spin);
    float denom = tilt + view.y * slope / focal;
    if (denom <= 0.02) return vec3(0.0);
    vec2 plane = view * vec2(tilt, 1.0) / denom;
    float radial = length(plane);
    if (abs(radial - radius) > 70.0) return vec3(0.0);

    // Convert a radial offset in the orbital plane to screen pixels using
    // the local derivative, so the thin trails stay smooth at grazing angles.
    vec2 gradient = (plane - vec2(0.0, radial*radial*slope/focal)) / radial;
    float distancePx = (radial - radius) * denom / length(gradient * vec2(tilt, 1.0));
    float depth = plane.y * slope;
    float visible = depth > 0.0 ? 1.0 : smoothstep(147.0, 151.0, length(pixel));
    float fade = 1.0 - smoothstep(43.0, 70.0, abs(radial - radius));
    float intensity = visible * fade * (0.68 + 0.32 * depth / radius);
    float turns = atan(plane.y, plane.x) / TAU;
    float head = fract((turns - travel)*3.0 + 0.5) - 0.5;
    float along = sign(travel) * head * TAU * radius / 3.0;
    float tail = exp2(-abs(along)*0.017) * smoothstep(-4.0, 4.0, -along);
    float width = max(0.72, 960.0 / resolution.x);
    float inner = glow(distancePx/width);
    float spark = along*along + distancePx*distancePx;
    float beads = pow(0.5 + 0.5*cos(TAU*(turns - travel)*72.0), 6.0);
    float glowBand = glow(distancePx/5.5) * (0.045 + 0.44*tail);
    float path = inner * (0.21 + 0.6*beads + 1.2*tail);
    vec3 light = tint*(path + glowBand + 0.82/(1.0 + spark*0.006));
    return intensity*(light + vec3(3.8)/(1.0 + spark*0.22));
}

// Graduated brass shutters surround a luminous, focusing aperture.
vec3 optics(vec2 p, float aperture, float t) {
    float r = length(p);
    float angle = atan(p.y, p.x + 0.0001);
    float ring = glow((r - aperture)/2.6);
    float spokes = 0.5 + 0.5*cos(48.0*angle + 0.2*r - 2.2*t);
    float blades = smoothstep(-0.78, -0.58, sin(10.0*angle + 0.028*r + 0.65*t));
    float shutter = blades * (glow((r - 43.0)/1.7) + 0.5*glow((r - 47.5)/0.9));
    float ticks = smoothstep(-0.15, 0.55, cos(angle*60.0 + 3.8*t));
    float sweep = pow(0.5 + 0.5*cos(angle*3.0 + 1.9*t), 5.0);
    vec3 light = LENS * (1.65*ring + glow((r-24.0)/9.5)*(0.35 + spokes*0.35));
    light += vec3(1.0)*glow(length(p - aperture*vec2(-0.3, -0.31))/2.3)*1.7;
    light += ARC * shutter * 0.66;
    light += LENS * (ticks*glow((r - 62.0)/3.3) + glow((r - 68.0)/1.2)) * (0.08 + sweep*0.91);
    light += GOLD * glow((r-79.0)/1.0) * (0.05 + sweep*0.72);
    return light;
}

// Magnetic flux passes from each fixed contact to the moving inner coils.
// Both filaments share endpoints and drift continuously between them.
vec3 flux(vec2 p, float t) {
    vec2 gap = vec2(abs(p.x) - 147.0, p.y - 259.0);
    float u = gap.x/61.0;
    if (u < -0.35 || u > 1.35 || abs(gap.y) > 63.0) return vec3(0.0);
    float side = sign(p.x);
    float envelope = sin(clamp(u, 0.0, 1.0)*3.141593);
    vec2 flow = vec2(u*7.0 + t*2.4, 3.6*t + side);
    float signal = haze(flow) - 0.5 + 0.34*(haze(3.2*flow) - 0.5);
    float curve = gap.y - 21.0*u;
    float lift = 16.0 + 7.0*sin(t*3.0 + side);
    float near = curve + envelope*(lift + 11.0*signal);
    float far = curve + envelope*(lift*0.25 - 8.0*signal);
    float path = (glow(near/0.91) + 0.53*glow(far/0.78)) * smoothstep(0.0, 0.16, envelope);
    float gapLight = glow(length(vec2(min(abs(gap.x), abs(gap.x-61.0)), curve))/9.0);
    float fade = (1.0 - smoothstep(0.57, 0.85, abs(u - 0.5))) * (1.0 - smoothstep(43.0, 63.0, abs(gap.y)));
    float strength = fade*(0.76 + 0.22*sin(t*3.0 + side));
    return strength*(vec3(0.82,0.98,1.0)*path + ARC*(1.5*gapLight + 0.42*envelope*glow(near/8.0)));
}

// The rising bubbles follow the taper of the two glass columns.
float coolant(vec2 p, float t) {
    float x = abs(p.x) - 370.0 - 0.085*p.y;
    if (abs(x) > 62.0 || p.y > 642.0) return 0.0;
    float side = sign(p.x);
    vec2 flow = vec2(x, p.y + 77.0*t + 0.55*x + 43.0*side);
    float plasma = haze(flow*vec2(0.035,0.016)) + 0.4*haze(flow*0.091);
    float vapor = glow(x/17.0)*(0.1 + 0.38*plasma*plasma);
    vec2 grid = vec2(x, p.y + t*112.0)/vec2(13.5, 23.0);
    vec2 cell = floor(grid);
    float id = seed(cell + side*23.0);
    vec2 delta = (fract(grid) - vec2(0.5 + 0.18*sin(2.0*t + id*TAU), 0.3 + id*0.4));
    float bubbles = id*glow(length(delta*vec2(10.0, 13.0))) * glow(x/18.0);
    return (vapor + bubbles)*(1.0 - smoothstep(496.0, 640.0, p.y));
}

float motes(vec2 p, float t) {
    vec2 grid = (p + t*vec2(-4.0, 17.0))/vec2(88.0,69.0);
    vec2 cell = floor(grid);
    float depth = seed(cell);
    vec2 offset = vec2(depth, seed(cell + 3.7)) - 0.5;
    vec2 delta = fract(grid) - 0.5 - 0.55*offset;
    delta.x += 0.105*sin(t*0.92 + depth*TAU);
    delta.y += 0.08*sin(t*0.7 + offset.y*TAU);
    float distanceToMote = length(delta*vec2(88.0, 69.0));
    float radius = 0.75 + 1.2*depth*depth;
    float strength = glow(distanceToMote/radius) + 0.18*glow(distanceToMote/4.3);
    return strength*(0.15 + 0.48*depth)*(1.0 - smoothstep(530.0, 673.0, p.y));
}

vec3 chamber(vec2 p, vec3 material, float wake, float t) {
    vec2 rail = (p - vec2(0.0, 282.0)) / vec2(268.0, 248.0);
    float rim = glow((length(rail)-1.0)*54.0);
    float contact = 0.5 + 0.5*sin(atan(rail.y, rail.x + 0.0001)*4.0 - t*1.48);
    float brass = 0.34 + 2.2*max(0.0, material.r - material.b);
    vec3 light = GOLD * rim * brass * (0.16 + 1.6*pow(contact, 7.0));
    float glass = smoothstep(0.0, 0.22, material.b - material.r);
    light += ARC * coolant(p,t) * glass;
    // Project broken shafts through the ceiling grate, occluded by the
    // mechanism, and catch their scatter in the steam above the floor.
    vec2 cloud = (p + vec2(7.0, 18.0)*t) / vec2(89.0, 61.0);
    float fog = 0.68*haze(cloud) + 0.32*haze(2.9*cloud - t*0.24);
    float shaft = p.x / (1.0 + p.y*0.0013) + 12.0*sin(t*0.5);
    float rays = square(0.5 + 0.5*cos(shaft*0.093)) + 0.25*sin(shaft*0.219);
    light += ARC * glass * fog * glow(shaft/215.0) * (0.24 + 0.26*rays);
    float steam = smoothstep(290.0, 460.0, abs(p.x)) * glow((p.y - 624.0)/53.0);
    light += ARC * steam * fog*fog * 0.45;
    return light*(0.35 + 0.65*wake);
}

void main() {
    vec2 p = vec2((uv.x - 0.5)*1600.0, (1.0 - uv.y)*900.0);
    vec2 lens = p - vec2(0.0, 250.0);
    vec2 sphere = p - vec2(0.0, 269.0);
    float t = time + phase;
    float inner = awake.x, eye = awake.y, rings = awake.z, hall = awake.w;
    float voice = life.x, attention = life.y;
    // At rest it breathes slowly. While it speaks its light has other work.
    float breath = 0.80 + 0.07*sin(1.3*t - 3.8)*(1.0 - voice);
    float energy = (0.4*inner + 0.6*eye) * (breath + 0.55*voice + 0.22*attention);
    // It looks down to where her face is.
    vec2 look = lens - attention*vec2(15.0, 11.0);
    vec3 material = texture(plate, uv).rgb;
    vec3 base = material*(0.62 + 0.38*hall);
    base *= 1.0 - 0.79*(1.0 - eye)*glow(length(lens)/48.0);
    vec3 light = chamber(p, material, hall, t);
    // On standby one small lamp glimmers behind the closed eye.
    light += LENS*(0.10*glow(length(lens)/15.0) + inner*(1.0 - 0.7*eye)*(0.9*glow(length(lens)/9.0) + 0.24*glow(length(lens)/42.0)));
    if (length(sphere) < 300.0) {
        float focus = 0.5 + 0.5*sin(0.9*t + 0.7*sin(0.6*t));
        // The eye opens with every syllable.
        float aperture = 3.0 + eye*(9.0 + 3.0*focus + 9.0*voice + 3.5*attention);
        base *= 1.0 - eye*0.79*(1.0 - smoothstep(aperture-6.0, aperture, length(look)));
        light += optics(look, aperture, t)*eye*(0.86 + 0.6*voice + 0.2*attention);
#ifdef FILM_DETAIL
        if (filmDetail() > 0.) lensCoating(base,light,lens,look,aperture,t);
#endif
        light += LENS*eye*voice*(1.20*glow(length(look)/(0.62*aperture)) + 0.80*glow(length(look)/50.0));
        light += flux(p,t)*(0.10 + 0.90*rings);
        vec3 paths = orbit(sphere, 194.0, 0.37, 0.67 - t*0.14, t*0.145, ARC);
        paths += orbit(sphere, 225.0, 0.31, -0.8 + 0.16*sin(0.5*t), -t*0.103, GOLD);
        light += rings * paths;
    }
    float streak = glow(lens.y/1.7)*glow(lens.x/219.0);
    light += LENS*energy*(0.38*glow(length(lens)/77.0) + 0.69*streak);
    light += vec3(0.82,0.96,0.95)*motes(p,t)*(0.56 + hall*0.44);
    if (p.y > 650.0) {
        float floorMask = smoothstep(665.0, 690.0, p.y);
        float reflection = glow(p.x/58.0)*glow((p.y - 737.0)/87.0);
        float grain = haze(p*vec2(0.07, 0.54));
        light += LENS*energy*floorMask*reflection*(0.17 + 0.45*grain);
    }
    color = vec4(1.0 - (1.0-base)*exp(-light), 1.0);
}
`;
