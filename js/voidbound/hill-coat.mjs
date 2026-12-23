import { createCloth, limbShader } from './hill-cloth.mjs';
import { folds } from './hill-folds.mjs';
import { clothLight } from './hill-cloth-light.mjs';
import { coatBox, coatOutline, coatStrokes, hoodTop, leftArm, liningTop, rightArm, torso } from './hill-coat-shape.mjs';

// NAME(x) is the height of a line that runs from left to right.
const heightLine = (name, points) => {
  const [first,...rest] = points.map(p => p.map(v => v.toFixed(1)));
  let from = first;
  const steps = rest.map(to => { const part = `  y=mix(y,${to[1]},clamp((x-(${from[0]}))/(${to[0]}-(${from[0]})),0.,1.));`; from = to; return part; });
  return `float ${name}(float x) {\n  float y=${first[1]};\n${steps.join('\n')}\n  return y;\n}`;
};

const body = `
${limbShader('trunkAt',torso,coatBox)}
${limbShader('leftAt',leftArm,coatBox)}
${limbShader('rightAt',rightArm,coatBox)}
${heightLine('hoodLine',hoodTop)}
${heightLine('liningEdge',liningTop)}
// The tip of the open collar stands off behind her left shoulder.
float flap(vec2 q) { return min(min(dot(q-vec2(937.3,344.5),vec2(.44,.90)),dot(q-vec2(942.8,357.8),vec2(.92,-.39))),dot(q-vec2(955.5,336.5),vec2(-.86,-.51))); }
float body(vec2 q) {
  float back=bulge(trunkAt(q.y),q.x);
  float arms=max(bulge(leftAt(q.y),q.x),bulge(rightAt(q.y),q.x));
  float z=over(back,arms,9.);
  // The hood hangs from the neck and rounds the back out.
  vec2 h=(q-vec2(1016.,352.))/vec2(50.,34.);
  z+=9.*smoothstep(1.1,.3,length(h));
  return mix(z,2.+.25*(q.x-937.)-.1*(q.y-344.),smoothstep(-.6,.6,flap(q)));
}`;

const colour = `
// The lamp stands low. Her shoulder keeps most of its light off the hood.
float reach(vec2 q) { return mix(.34,1.,smoothstep(330.,425.,q.y+1.5*max(0.,975.-q.x))); }
void dress(vec2 q,float mark,inout vec3 tone,inout vec2 slope,inout float open,inout float lit) {
  float fleck=grainy(q*vec2(2.1,2.3)), cloud=grainy(q*.11)+.5*grainy(q*.31);
  tone=vec3(.62,.275,.185)*(.96+.06*cloud)*(.97+.06*fleck);
  tone=mix(tone,vec3(.66,.38,.28),clamp(mark,0.,1.)*.35);
  slope+=.05*(vec2(grainy(q*2.6),grainy(q*2.6+31.))-.5);
  // The blue lining turns outward around her neck. The lamp hardly gets there,
  // but on her left it catches the sky on its rolled edge and its creases.
  float lining=smoothstep(.35,-.35,(q.y-hoodLine(q.x)))*smoothstep(964.,967.,q.x);
  float under=q.y-liningEdge(q.x);
  float crease=grainy(vec2(q.x*.21+.35*q.y*.2,q.y*.05)+3.)*.7+.3*grainy(vec2(q.x*.5,q.y*.12));
  float shine=smoothstep(1004.,972.,q.x)*(exp(-pow((under-1.)/1.1,2.))+.5*pow(crease,3.)*exp(-pow((under-4.4)/2.2,2.)));
  tone=mix(tone,vec3(.33,.62,.62)*(.93+.14*fleck),lining);
  open=mix(open,.62+.2*crease+1.4*shine+.5*exp(-under/1.2),lining);
  tone=mix(tone,vec3(.80,1.,.94),lining*min(1.,1.1*shine));
  lit*=1.-.93*lining;
  slope=mix(slope,vec2(.5*(grainy(vec2(q.x*.21+.35*q.y*.2+.12,q.y*.05)+3.)-grainy(vec2(q.x*.21+.35*q.y*.2-.12,q.y*.05)+3.)),.55-.16*under),lining);
  // The tip of the collar on her left faces the lamp.
  float tip=smoothstep(-.6,.6,flap(q));
  lit=mix(lit,1.,tip);
  open=mix(open,.7,tip);
  slope=mix(slope,vec2(1.05,-.55)+.16*(vec2(grainy(q*.5),grainy(q*.5+9.))-.5),tip);
  // A small woven mark on the sleeve.
  vec2 m=(q-vec2(944.4,389.4))*vec2(1.,1.);
  float bird=max(smoothstep(.9,.5,abs(m.y+.22*abs(m.x)-.6))*smoothstep(5.6,5.,abs(m.x)),
    smoothstep(.75,.4,abs(m.y-.10*m.x-1.9))*smoothstep(3.,2.4,abs(m.x-2.)));
  tone=mix(tone,vec3(.46,.44,.48),.8*bird);
}`;

// The bag of the hood rocks and the hem swings to the lee. Two waves that
// never fall into step run along the cloth.
const stir = `
vec3 stir(vec2 q,float air) {
  float hood=smoothstep(1.,.3,length((q-vec2(1030.,372.))/vec2(38.,20.)));
  float hem=smoothstep(488.,552.,q.y)*smoothstep(935.,1060.,q.x);
  float wave=.6*sin(7.3*air-.06*q.x)+.4*sin(11.9*air-.11*q.x+1.7);
  return hood*vec3(1.1,-1.3+.9*wave,2.)+hem*vec3(2.1+1.2*wave,-.5+.4*wave,1.5*wave);
}`;

export const createCoat = (gl, compile) => createCloth(gl,compile,
  { box:coatBox, body, colour, folds:folds.coat, light:clothLight.coat, strokes:coatStrokes, outline:coatOutline, stir, net:[24,32] });
