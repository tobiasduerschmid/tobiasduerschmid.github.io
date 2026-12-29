import { yardSpace, yardShadows } from './yard-space.mjs';
import { filmDetail } from './film-detail.mjs';
import { approachLight } from './yard-roads.mjs';
import { craneLight } from './yard-lamps.mjs';

// Foreground hardware and dock structures use the same physical material
// library. Local texture coordinates keep scratches attached to moving parts.
export const yardMaterials = `#version 300 es
precision highp float;
in vec3 point;
in vec3 local;
flat in vec4 arc;
flat in float finish;
uniform sampler2D frame;
uniform sampler2D plating;
uniform sampler2D alloy;
${yardSpace}
${yardShadows}
${filmDetail}
${approachLight}
${craneLight}
#ifdef FILM_DETAIL
flat in vec3 beamSize;
// Distance to the two edges of the visible face, in station units.
// A bent strip of exposed metal catches the light before the rest of
// the beam does. Integrate strips thinner than the pixel footprint.
float polishedEdge(vec3 axis,float wear) {
  vec3 gap = vec3(min(local.x,beamSize.x-local.x),beamSize.yz-abs(local.yz));
  vec2 face = axis.x>.67 ? gap.yz : axis.y>.67 ? gap.xz : gap.xy;
  vec2 width = max(vec2(.09),fwidth(face));
  float rim = .19+.28*wear;
  vec2 line = clamp((rim-face)/width+.5,0.,1.)*min(vec2(1.),vec2(rim)/width);
  return max(line.x,line.y);
}
#endif
uniform vec4 welders[3];
uniform float time;
out vec4 color;

const vec3 sunlight = vec3(1.,.808,.56);
const vec3 torchlight = vec3(1.79,.81,.37);
float power(float value, float exponent) { return pow(max(0.,value),exponent); }

float lamp(vec3 p,vec3 n,vec4 source) {
  vec3 d = source.xyz-p;
  float facing = max(.22,dot(n,normalize(d)));
  return source.w*facing/(1.+dot(d,d)*.00139);
}

// Differentiate a height field on the actual triangle surface to keep the
// groove and edge highlights correct around the rotating journal bearings.
vec3 brushed(vec3 n, float height) {
  vec3 dx = dFdx(point), dy = dFdy(point);
  vec3 a = cross(dy,n), b = cross(n,dx);
  float det = dot(dx,a);
  vec3 slope = dFdx(height)*a+dFdy(height)*b;
  return normalize(n-.26*sign(det)*slope/max(.001,abs(det)));
}

// Rolled steel of the dock, about 1 on average. FRAME holds stone for these
// parts: its pits and flakes read as mill scale and soot. Sections are welded
// end to end, with a row of bolts on both sides of the joint.
// Returns its brightness and how much soot lies on it.
vec2 rolled(vec2 p,float scale,float metal) {
  float soot = smoothstep(.72,.42,metal);
  float x = abs(fract(p.x/37.+.23)-.5)*37., px = max(fwidth(p.x),.02);
  float seam = min(1.,.5/px)*(1.-smoothstep(.2,.35+px,x));
  vec2 bolt = vec2(x-1.9,(fract(p.y/2.6)-.5)*2.6);
  float bolts = (1.-smoothstep(.3,.5+px,length(bolt)))*(1.-smoothstep(.3,.8,px));
  return vec2(.55+1.35*scale*(.7+.6*soot)+.45*bolts-.42*seam,soot);
}

void main() {
  bool fixedFrame = arc.w < 0.;
  vec3 n = normalize(cross(dFdx(point),dFdy(point)));
  vec3 view = normalize(stationEye(time)-(fixedFrame ? point : point-vec3(dockCenter,0.)));
  if (dot(n,view)<0.) n = -n;
  vec3 axis = abs(normalize(cross(dFdx(local),dFdy(local))));
  vec2 p = axis.x > .67 ? local.yz : axis.y > .67 ? local.xz : local.xy;
  if (fixedFrame) p += vec2(arc.y,arc.z)*.37;
  // On the beams of the dock small plates would line up like the grain of wood.
  vec3 panels = texture(plating,p/(fixedFrame ? 170. : 58.)+.27,-.47).rgb;
  vec3 fittings = texture(frame,fixedFrame ? p*vec2(.0113,.0171)+.31 : p/49.+.21,-.4).rgb;
  float scale = fittings.g;
  if (fixedFrame) fittings = vec3(.17);
  float metal = texture(alloy,p/(fixedFrame ? 120. : 36.),-.28).r;
  float wear = .83 + .31*metal;
  vec3 base = vec3(.084,.097,.133) + fittings*.48;
  float polish = .45;
  float roughness = 43.;
  if (finish == 1.) {
    vec3 chipped = vec3(.41,.43,.44)*panels;
    vec3 paint = vec3(.79,.343,.057)*(.56+.78*panels);
    base = mix(paint,chipped,smoothstep(.65,.83,metal));
    polish = .34;
  } else if (finish == 2.) {
    base = vec3(.39,.42,.49)*(.79+.38*metal);
    polish = 1.14;
    roughness = 86.;
  } else if (finish == 3.) {
    base = vec3(.031,.037,.05)+fittings*.077;
    polish = .17;
  } else if (finish == 4.) {
    float stripe = fract((p.x+.55*p.y)*.146);
    base = mix(vec3(.076),vec3(.86,.415,.035),smoothstep(.37,.51,stripe));
  } else if (finish == 7.) {
    base = vec3(.58,.55,.53)*(.5+panels);
    polish = .58;
  } else if (finish == 8.) {
    base *= .42;
    polish = .22;
  }

  if (fixedFrame) {
    vec2 skin = rolled(p,scale,metal);
    base *= skin.x*mix(vec3(1.06,1.,.94),vec3(.78,.8,.84),skin.y);
    polish *= 1.35-.8*skin.y;
  }
  float relief = .59*panels.r+.17*metal+.24*fittings.g;
  float visibility = fixedFrame ? sunVisibility(point,n) : 1.;
  n = brushed(n,relief);
  vec3 key = yardLight();
  vec3 r = reflect(-view,n);
  float diffuse = max(0.,dot(n,key));
  float edge = power(1.-max(0.,dot(n,view)),3.);
  float highlight = power(dot(r,key),roughness);
  vec3 bounce = mix(vec3(.057,.108,.204),vec3(.48,.255,.139),smoothstep(.04,.41,r.y));
  bounce += vec3(.17,.32,.54)*power(dot(r,skyDirection(dockEarth)*vec3(1.,-1.,-1.)),8.);
  float heat = 0.;
  vec2 pos = fixedFrame ? vec2(836.,470.5)+point.xy/(1.-point.z/1480.) : point.xy;
  if (fixedFrame) {
    if (pos.y > 398. && pos.y < 604.) {
      // Written out, because an index that varies costs a copy of the array.
      vec3 at = vec3(pos,point.z);
      heat = lamp(at,n,welders[0])+lamp(at,n,welders[1])+lamp(at,n,welders[2]);
    }
  } else heat = lamp(point,n,arc);
  float occlusion = .48+.52*smoothstep(.042,.36,relief);
  vec3 fill = vec3(.27,.32,.438)+vec3(.19,.25,.41)*max(0.,-n.y)+vec3(.32,.156,.046)*max(0.,n.y);
  vec3 keyLight = sunlight*diffuse*visibility*2.1;
  vec3 steel = base*wear*(fill*occlusion+keyLight+torchlight*heat);
  vec3 ambient = bounce*(.28+.65*edge)*occlusion;
  ambient += vec3(.26,.47,.81)*power(-r.y,9.)*.56;
  ambient += sunlight*power(r.y,9.)*.58;
  vec3 rgb = steel+polish*(ambient+sunlight*highlight*visibility*1.79);
  rgb += sunlight*edge*(.058+.94*diffuse*visibility);
  rgb += heat*(torchlight*edge*.28 + vec3(.083,.14,.24)*polish);
#ifdef FILM_DETAIL
  if (filmDetail()>0.) {
    float bevel = polishedEdge(axis,metal);
    rgb = litGantry(rgb,pos,n,r,polish,occlusion,visibility,bevel,edge,heat);
  }
#endif
  if (fixedFrame) {
    rgb *= .22+.92*arc.x;
#ifdef FILM_DETAIL
    if (filmDetail()>0. && point.y>178. && point.y<201.) {
      rgb += (.22+1.17*base)*roadLight(point,n,false).rgb;
    }
#endif
    float spill = exp2(-abs(pos.y-559.)*.027);
    // The lamps of the deck stand 34 units apart. Each lights the steel around
    // it, by what that steel gives back, and leaves the bays between them dark.
    float between = abs(fract((pos.x-297.)/34.+.5)-.5)*34.;
    float pool = .4+1.15*exp2(-between*between*.017);
    float given = .24+2.6*dot(base,vec3(.3,.5,.2));
    rgb += vec3(.36,.182,.076)*spill*pool*given*(.55+.45*occlusion)*(.75+.5*max(0.,abs(n.y)));
    if (pos.y>567. && point.z < -125.) {
      float distance = min(abs(pos.x-717.),abs(pos.x-1143.));
      float door = exp2(-distance*.022-abs(pos.y-633.)*.027);
      rgb += vec3(1.,.533,.174)*door*(.52+.72*abs(n.x));
    }
  }
  if (finish == 5.) {
    float lane = .66+.31*cos(time*2.16-pos.x*.013);
    rgb = vec3(1.62,.708,.169)*(fixedFrame ? lane : 1.);
  }
  if (finish == 6.) {
    float powerLevel = fixedFrame ? .68+.29*cos(2.34*time-pos.x*.016) : arc.w;
    rgb = mix(vec3(.146,.187,.27),vec3(.59,1.12,1.68),powerLevel);
  }
  if (finish == 9.) rgb = vec3(1.32,.98,.63)*(.69+.22*arc.x);
  color = vec4(min(rgb,vec3(.74))+.26*(1.-exp(-3.85*max(vec3(0.),rgb-.74))),1.);
}`;
