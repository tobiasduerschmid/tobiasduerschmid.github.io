import { noiseShader } from './night-noise.mjs';
import { alarmLight } from './bay-light.mjs';
import { baySpace } from './bay-room.mjs';

// The air of the engine bay: what is left of the smoke hangs in long, thin
// layers. It has no light of its own. It shows where the shafts, the lamps, the
// planet in the window or the torn cable light it. Everything in it is soft, so
// a small picture is enough.
//
// The result holds the light it sends to us and, in alpha, how much it hides,
// both as square roots.
export const airShader = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
uniform float time;
uniform float arc;
uniform sampler2D light;
${noiseShader}
${alarmLight}
${baySpace}
// From 0 to 1. Two of these at different speeds never show a grain.
float puffs(vec2 q) { return clamp(.5+.62*cloudy(q,4),0.,1.); }
float bell(float x) { return exp(-x*x); }

void main() {
  vec2 p=vec2(uv.x,1.-uv.y)*gate;
  vec4 here=texture(light,uv);
  float level=bayAlarm(time,here.r), lamps=2.*here.g*(.42+.58*level), far=here.b, beam=here.a/.6;
  vec2 slow=p*vec2(.0031,.0092);
  float curl=puffs(slow*.8+vec2(.013,.02)*time);
  float layers=puffs(slow+vec2(-.021*time,.8*curl+.011*time));
  float fine=puffs(slow*3.1+vec2(-.052*time,1.6*curl+.03*time));
  float density=.36*far*smoothstep(.26,.74,layers+.34*(fine-.45))*(.3+.7*smoothstep(120.,640.,p.y));
  // The planet throws its light through the window, across the smoke.
  float fall=(p.y-250.)-.36*(p.x-430.);
  float pane=smoothstep(-150.,-90.,fall)*(1.-smoothstep(70.,150.,fall))*smoothstep(430.,520.,p.x)*exp(-max(0.,p.x-470.)/330.);
  density=max(density,far*(.06*smoothstep(20.,300.,p.y)+.09*pane));

  vec3 lit=cold*(.05+.27*bell((p.x-770.)/230.)*smoothstep(150.,470.,p.y)+.07*exp(-abs(p.x-640.)/330.));
  lit+=cold*beam*.62*(.62+.95*layers*fine+.5*fine);
  lit+=lampRed*.21*lamps;
  lit+=vec3(.16,.42,.75)*.13*exp(-max(0.,p.x-430.)/150.)*bell((p.y-420.)/260.);
  // The far end drowns in lit air, so that whatever stands in front of it
  // reads as a shape.
  lit+=vec3(.2,.62,.72)*(.07*bell((p.x-760.)/250.)+.05*bell((p.x-1040.)/230.))*(.45+.55*smoothstep(60.,420.,p.y));
  lit+=lampRed*.08*bell((p.x-1380.)/240.);
  lit+=vec3(.22,.52,.95)*.21*pane*(.7+.6*fine);
  float away=length((p-tornWire)*vec2(1.,.92));
  lit+=fire*arc*(.5*exp(-away/70.)+.13*exp(-away/230.));

  float veil=1.-exp(-1.25*density);
  vec3 sent=lit*veil+cold*beam*.12*(.62+.95*layers*fine+.5*fine)*far;
  color=sqrt(vec4(sent,veil))+dither(gl_FragCoord.xy);
}`;
