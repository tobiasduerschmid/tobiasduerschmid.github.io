import { createCloth, limbShader } from './hill-cloth.mjs';
import { folds } from './hill-folds.mjs';
import { clothLight } from './hill-cloth-light.mjs';
import { lineShader } from './hill-head.mjs';
import { leftCuff, leftLegBox, leftLegLimb, leftLegOutline, leftLegStrokes,
  rightCuff, rightLegBox, rightLegLimb, rightLegOutline, rightLegStrokes } from './hill-legs-shape.mjs';

const body = (limb, box) => `
${limbShader('legAt',limb,box)}
float body(vec2 q) { return bulge(legAt(q.y),q.x); }`;

// Grey-brown trousers above the cuff, brown leather with a dark sole below.
const colour = (cuff, sole) => `
${lineShader('cuff',cuff)}
float reach(vec2 q) { return 1.; }
void dress(vec2 q,float mark,inout vec3 tone,inout vec2 slope,inout float open,inout float lit) {
  float fleck=grainy(q*vec2(2.2,2.4)), cloud=grainy(q*.13)+.5*grainy(q*.37);
  // The line of the cuff runs to the right, so below it is negative.
  float boot=smoothstep(.25,-.25,cuff(q));
  boot*=step(780.,q.y);
  vec3 twill=vec3(.40,.345,.31)*(.88+.18*cloud)*(.94+.12*fleck);
  float worn=grainy(q*.7)*.6+grainy(q*1.9)*.4;
  vec3 leather=vec3(.38,.285,.215)*(.70+.5*worn)*(.93+.14*fleck);
  float rubber=smoothstep(${sole.toFixed(1)}-.5,${sole.toFixed(1)}+.5,q.y);
  leather=mix(leather,vec3(.115,.105,.10)*(.8+.4*worn),rubber);
  tone=mix(twill,leather,boot);
  tone=mix(tone,tone*1.5+.04,clamp(mark,0.,1.)*.4);
  slope+=mix(.05,.10,boot)*(vec2(grainy(q*2.4),grainy(q*2.4+31.))-.5);
}`;

// Her feet stand further apart than the painter had them, the left one a
// little nearer to the lamp. The legs part from the hips down.
const spread = side => `
vec3 stand(vec3 p,vec2 place) {
  float leg=smoothstep(604.,813.,place.y)*${side.toFixed(1)};
  return onTrunk(p,place.y)+vec3(16.*leg,0.,9.*leg);
}`;

// The cloth on the lee side of her calves stirs, her legs and boots do not.
const stir = `
vec3 stir(vec2 q,float air) {
  float lee=clamp((q.x-legAt(q.y).x)/legAt(q.y).y,0.,1.), calf=smoothstep(650.,720.,q.y)*smoothstep(800.,765.,q.y);
  float wave=.6*sin(8.1*air-.07*q.y)+.4*sin(12.7*air-.12*q.y+.9);
  return lee*calf*vec3(1.5+1.3*wave,0.,wave);
}`;

// Nearer to the lamp the line is broader and brighter than on her coat.
const goldRim = { wide:3,bright:2.4 };
// The left leg stands between the lamp and the right one.
const shadedRim = { wide:1.6,bright:.25 };

export const createLeftLeg = (gl, compile) => createCloth(gl,compile,{ box:leftLegBox, body:body(leftLegLimb,leftLegBox),
  colour:colour(leftCuff,846.4), folds:folds.leftLeg, light:clothLight.leftLeg, strokes:leftLegStrokes, outline:leftLegOutline, net:[12,40], stand:spread(-1), stir, rim:goldRim, warmth:'vec3(1.,.74,.46)' });
export const createRightLeg = (gl, compile) => createCloth(gl,compile,{ box:rightLegBox, body:body(rightLegLimb,rightLegBox),
  colour:colour(rightCuff,844.4), folds:folds.rightLeg, light:clothLight.rightLeg, strokes:rightLegStrokes, outline:rightLegOutline, net:[10,40], stand:spread(1), stir, rim:shadedRim, warmth:'vec3(1.,.74,.46)' });
