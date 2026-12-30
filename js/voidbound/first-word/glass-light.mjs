// The light of the glass archive, for every shader of it: two lamps in two hands, and nothing else. It is night, and there is no
// air. So nothing shows a beam on its way, light only grows weaker with distance, and shadows are as sharp as a lamp is small.
import { real } from './glass-measures.mjs';

/** The front glass of a lamp: half its width. */
export const lampSize = .042;
/** White, with nothing of the gold that only the star has. */
export const lampWhite = [.93, 1, 1.07];
/** The same white as we see it beside the lamps, where the cream of the suits is all the colour there is. Deep under the floor everything turns cooler. */
export const lampNear = [1, .975, .93];

export const lampLight = `
uniform vec3 lamp[2], aim[2]; // where their front glasses are, and where they point
uniform vec2 focus;           // 0 for a wide beam, 1 for a narrow one that reaches far
uniform vec2 power;
const float lampSize=${real(lampSize)};
// How strongly a lamp shines this WAY: a narrow beam, a wide one around it, and what the rim of its reflector lets out to the sides. Behind itself it is dark.
float lampTowards(int i,vec3 way) {
  float off=1.-dot(way,aim[i]), narrow=focus[i], flood=1.-smoothstep(0.,.2,narrow);
  // Wide open it lights a whole table evenly, and a little of its light goes to the sides.
  return power[i]*(mix(1.1,46.,narrow)*(1.-.80*flood)*exp(-off*mix(40.,150.,narrow))+mix(1.8,5.,narrow)*(1.-.60*flood)*exp(-off*25.)+mix(2.1,1.05,flood)*exp(-off*mix(mix(6.0,4.2,flood),4.5,narrow))+mix(.006,.012,flood)*smoothstep(1.45,.8,off));
}
// How much of the light glass sends back that meets it at this angle, from one of its faces and from both.
float mirroredOnce(float cosine) { return .04+.96*pow(1.-clamp(cosine,0.,1.),5.); }
float mirroredTwice(float cosine) { float once=mirroredOnce(cosine); return 2.*once/(1.+once); }`;

/** From light to the tones of the screen, the same for everything in the picture, with a trace of grain against steps in the dark. */
export const developed = `
uniform float exposure; // our camera opens its iris in the dark, as eyes do
uniform vec3 darkens;   // the middle of the picture in pixels, and how much darker our lens is in its corners: 0 in the hall
vec3 developed(vec3 light) {
  float grain=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))-.5;
  vec2 off=(gl_FragCoord.xy-darkens.xy)/length(darkens.xy); float fall=1.+dot(off,off)*darkens.z;
  // Beside the lamps the picture has more contrast, as film has it: what is dark goes to black.
  vec3 tone=sqrt(1.-exp(-exposure/(fall*fall)*max(light,0.))); return mix(tone,tone*tone*(3.-2.*tone),min(.9*darkens.z,.6))+grain/255.;
}`;
