import { real, record } from './glass-measures.mjs';

// Letters of light. When the gold of the count falls on a plate that somebody holds up, its digits are thrown on whatever is behind it: every cut gathers light like a small lens, so it stands there bright with a dark seam
// around it, and between the digits the glass lets most of the light through. The star is not a point, so all of this is sharp close behind the plate and softer farther away, and the deeper layers of digits slide against the
// first one when the plate turns. Any shader can ask how much of the gold arrives at one of its places.

/** How wide a digit is on the plate, as writtenIn of glass-writing.mjs has it, and half the angle under which one sees the plates around the star. */
const pitch = .0225, spreads = .0075;
/**
 * For a shader that already has `writing` of glass-writing.mjs. goldThrough(at) says for a place AT in metres how much of the gold gets there past the plate: 1 where the plate is not in the way. AT may be anywhere: before the
 * plate it is 1, too. FOOT is how much of the place one pixel covers, in metres.
 */
export const lettersLook = `
uniform vec3 letterPlate[4]; // the plate: its way to the right, up and out of its front, all of length 1, and its middle
uniform vec4 letterSun;      // the way to the gold, and how much of all this there is: 0 is no plate
uniform float letterOwn;     // which plate it is, the same number with which it is drawn
float digitsThrough(vec2 q,float blur,uint own) {
  // A digit that is spread wide gets weaker, but it is never quite lost.
  float bright=layerOf(q,${real(record.tall)},${real(pitch)},own,blur), seam=layerOf(q+vec2(.0011,-.0014),${real(record.tall)},${real(pitch)},own,blur*1.6+.0012);
  return 2.6*bright-.55*seam*(1.-bright);
}
float goldThrough(vec3 at,float foot) {
  if (letterSun.w <= 0.) return 1.;
  vec3 away=letterPlate[3]-at; float grazes=dot(letterSun.xyz,letterPlate[2]), far_=dot(away,letterPlate[2])/(abs(grazes) < .05 ? .05 : grazes);
  if (far_ <= 0.) return 1.;
  vec3 hit=letterSun.xyz*far_-away; vec2 q=vec2(dot(hit,letterPlate[0]),dot(hit,letterPlate[1])); float blur=foot+.0007+2.*${real(spreads)}*far_, edge=${real(record.tall/2)}-max(abs(q.x),abs(q.y)), inside=smoothstep(-.6*blur,.6*blur,edge);
  if (inside <= 0.) return 1.;
  vec2 slides=vec2(dot(letterSun.xyz,letterPlate[0]),dot(letterSun.xyz,letterPlate[1]))/max(.2,abs(grazes))*${real(record.thick)}/1.5; uint own=uint(letterOwn);
  float light=.50+digitsThrough(q,blur,own)+.42*digitsThrough(q+slides*.33+.5*${real(pitch)},blur,own+11u)+.22*digitsThrough(q+slides*.66,blur,own+23u);
  // Its ground edge gathers a bright line and leaves a dark one beside it.
  light+=1.5*exp(-pow((edge-.0035)/(.0016+.5*blur),2.))-.42*exp(-pow((edge-.0085)/(.0022+.5*blur),2.));
  return mix(1.,mix(1.,max(.06,light),inside),letterSun.w);
}`;
/**
 * The numbers for these uniforms: the frame of the plate as glass-lift.mjs has it, its ways RIGHT, UP and out of its FRONT and its MIDDLE, the way TO the gold, which plate it is (OWN), and how much of this there is. They are given by name, so
 * that every painter hands them over in its own way: letterPlate is a list of four vec3.
 */
export const lettersFrom = ({ right, up, front, middle }, to, own, strong = 1) => ({ letterPlate:[...right, ...up, ...front, ...middle], letterSun:[...to, strong], letterOwn:own });
