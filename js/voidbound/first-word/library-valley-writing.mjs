import { head } from './library-valley-light.mjs';
import { bitByBit, readAs } from './library-valley-passes.mjs';
import { latticeNoise } from '../orbit-noise.mjs';
import { digitLook, sheet } from './inside-digits.mjs';
import { firstSheet, storeyLook } from './inside-storeys.mjs';

// The inside of the monoliths. A rough skin of stone holds a block of glass, and in the glass stand lines of digits, each a dot with a hand that points to one of twelve hours, sheet behind sheet. The light
// comes from the depth. The sheets are drawn once into a stack of pictures, so that a digit is sharp from near, out of focus where it stands deep, and melts into a shimmer from afar without a flicker.

/** How many points one digit gets, and so one picture of the stack. */
const point = [20, 30], size = [sheet.columns*point[0], sheet.lines*point[1]];
const f = x => x.toFixed(5);

const drawing = `${head}
out vec4 color;
uniform float kind;
${latticeNoise}
${digitLook}
// X how far inside of a digit a place lies, Y how brightly that one shines, Z its light, and W all the light around it, which goes on into the next cells.
void main() {
  vec2 at=gl_FragCoord.xy/vec2(${point.map(f)}), nearest=vec2(-1.,0.);
  float around=0.;
  for (int k=0;k<9;k++) {
    float line=floor(at.y)+float(k/3-1); vec2 shifts=lineShift(line,kind), cell=vec2(floor(at.x+shifts.x)+float(k%3-1),line);
    vec2 rises, digit=digitOf(cell,kind), one=vec2(insideDigit(vec2(at.x+shifts.x-cell.x-.5,at.y-line-.5+shifts.y)*vec2(1.,digitHigh),digit.x,rises),digit.y);
    around+=one.y*exp(-9.*max(0.,-one.x));
    if (one.y > 0. && one.x > nearest.x) nearest=one;
  }
  color=vec4(clamp(.5+nearest.x/.40,0.,1.),nearest.y,smoothstep(-.03,.05,nearest.x)*nearest.y,min(1.,around));
}`;

/** How brightly a monolith shines that stands at X and Z. One flash has charged them all, so neighbours are nearly alike. What differs is the whole: it is weaker towards the rim, and changes softly from block to block. */
const change = { near:.06, blocks:.11, from:10, to:33, rim:.62 };
const chance = number => { const x = number*.6180339887; return x-Math.floor(x); };
export function shineOf({ number, x, z }) {
  const t = Math.min(1, Math.max(0, (Math.hypot(x, z)-change.from)/(change.to-change.from))), soft = t*t*(3-2*t);
  return (1+change.near*(2*chance(number)-1))*(1+change.blocks*Math.sin(.31*x+1.3)*Math.sin(.24*z+.7))*(1+(change.rim-1)*soft);
}

/** For the shader of the monoliths. */
export const writing = `
uniform sampler2DArray writingStack;
// How brightly this monolith shines among the others, see shineOf above.
float shineOf(float number,vec2 q) { return (1.+${f(change.near)}*(2.*fract(number*.6180339887)-1.))*(1.+${f(change.blocks)}*sin(.31*q.x+1.3)*sin(.24*q.y+.7))*mix(1.,${f(change.rim)},smoothstep(${f(change.from)},${f(change.to)},length(q))); }
${storeyLook()}
// A line that has been broken, not drawn: straight pieces between corners that lie irregularly, from -.5 to .5.
float brokenAt(float s,float number) { float i=floor(s), f=fract(s); return mix(lattice(vec2(i+500.,number)).x,lattice(vec2(i+501.,number)).x,f)-.5; }
// The faces of a break: X how brightly the face at P lies in the light, and Y how near its edge is.
vec2 facetAt(vec2 p,float number) {
  vec2 i=floor(p-.5), near_=vec2(9.), one; float bright=0.;
  ${[[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => `{ vec4 h=lattice(i+vec2(${x}.,${y}.)+vec2(300.,number)); one=i+vec2(${x}.,${y}.)+.12+.76*h.xy-p; float d=dot(one,one); if (d < near_.x) { near_=vec2(d,near_.x); bright=h.z; } else near_.y=min(near_.y,d); }`).join(' ')}
  return vec2(bright,sqrt(near_.y)-sqrt(near_.x));
}
// One sheet of writing at P, from the upper left corner of the glass and downwards, in kilometres. Its digits are SMALL times as large as those in front.
vec4 sheetAt(vec2 p,vec2 ax,vec2 ay,float small_,float number,float which) {
  vec2 whole=vec2(${f(.45*sheet.columns)},${f(1.35*sheet.lines)})/dense*small_, shift=vec2(which < .5 ? 0. : .37*which,floor(lattice(vec2(number,113.+which)).x*${f(sheet.lines)})/${f(sheet.lines)});
  return textureGrad(writingStack,vec3(p/whole+shift,mod(number+which,${f(sheet.kinds)})),ax/whole,ay/whole);
}
// How brightly one sees the inside at a place Q of the face, as a level for blueOf. SLANT is how far aside one looks for each kilometre into the depth. TONE is the stone there, coarse, middling and fine, and
// how much it is hurt, and LEAN how it leans. AWAKE is how many lines shine, from the top. WRITTEN is the light of the digits and EVEN a light without any. COVER comes back as how much of this place is stone.
float inside(vec2 q,vec2 slant,vec2 ax,vec2 ay,float fine,float tall,float wide,float number,vec4 tone,vec2 lean,float awake,float written,float even,out float cover) {
  const float thick=.060;
  vec2 half_=vec2(.5*wide-.026,.5*(tall-.070)), d=q-vec2(0.,.037+half_.y);
  float close=smoothstep(.0030,.0012,fine);
  // Nobody has cut this window with a ruler: the skin of stone has broken off in large pieces.
  bool upright=half_.x-abs(d.x) < half_.y-abs(d.y);
  float along=upright ? q.y : q.x, own=number*4.+(upright ? step(0.,d.x) : 2.+step(0.,d.y));
  float ragged=(tone.x-.47)*.045+.019*brokenAt(along*21.,own)+.0080*brokenAt(along*67.+9.,own)+.0026*close*brokenAt(along*230.,own), e=min(half_.x-abs(d.x),half_.y-abs(d.y))+ragged, open=smoothstep(-.0007-.6*fine,.0007+.6*fine,e);
  cover=1.-open;
  vec2 out_=upright ? vec2(sign(d.x),0.) : vec2(0.,sign(d.y));
  // The light that comes out grazes the front of the stone and only finds the bumps that lean towards the window.
  float grazes=.16*exp(26.*min(0.,e))*clamp(.04+1.6*dot(lean,out_),0.,1.);
  if (open <= 0.) return grazes*(written+even);
  // SLANT leads to the eye. Glass bends what one sees towards the middle, and it was never quite even.
  vec2 bent_=slant*.66; slant=bent_+(tone.xy-.47)*.10;
  // Where one looks past the edge, one sees the break itself, as deep as the stone is thick. Blue light lies on it, strongest where the glass begins, and is gone before it comes to the front.
  vec2 lower=d-slant*thick;
  // It broke along another line in the depth than in front, so it is wide in one place and hardly to be seen in the next.
  float behind=min(half_.x-abs(lower.x),half_.y-abs(lower.y))+ragged+.016*brokenAt(along*33.+4.,own+40.)+.0060*brokenAt(along*121.,own+40.), wall=smoothstep(.0006+.5*fine,-.0006-.5*fine,behind);
  vec4 h=lattice(vec2(number,137.)), h2=lattice(vec2(number,139.));
  float broken=0.;
  if (wall > 0.) {
    vec2 at=vec2(along,behind*1.5)+.0045*(tone.yz-.47); vec4 grit=skinAt(at,29.,h,ax,ay);
    vec2 large_=facetAt(at*37.,own), small_=facetAt(at*143.+7.,own+1.);
    float form=(.10+.90*large_.x*large_.x)*(.40+.95*small_.x)*clamp(.55+2.4*(grit.z-.42)+1.5*dot(grit.xy,vec2(.6,.6)),.12,1.7)*(1.-.5*grit.w)+.10*smoothstep(.09,.0,small_.y)*small_.x;
    broken=.60*exp(82.*min(0.,behind))*mix(.42,form,close);
  }
  // The light is stored in the glass everywhere, in soft clouds of two sizes, each in its own depth, more of it far inside, and less towards the stone.
  vec2 blur=vec2(.020,0.);
  float cloud=1.30*(skinAt(q-slant*.10,2.1,h,blur,blur.yx).z-.47)+1.05*(skinAt(q-slant*.19+.31,.95,h2,blur*1.6,blur.yx*1.6).z-.47), near_=smoothstep(.0075,.0024,fine);
  cloud*=mix(.38,1.,near_);
  vec2 far_=(d-slant*.16)/half_;
  float edge=smoothstep(-.004,.075,behind), inward=1.-.42*dot(far_*far_,vec2(.75,.45)), falls=edge*inward, stored=clamp(.50+1.25*cloud,.10,1.2)*falls;
  float milky=1.55*clamp(.72+.75*cloud,.2,1.3)*(.30+.70*edge)*inward;
  vec2 down=vec2(1.,-1.), p=vec2(q.x+half_.x-.012,tall-.070-q.y), sx=ax*down, sy=ay*down, into=slant*down;
  float line=p.y/(1.35/dense.y), woken=smoothstep(0.,3.,awake*tall*${f(.9/1.35)}-line), much=(.12+.88*edge)*(.62+.70*stored);
  float lines=0.;
  // Once the glass is clear nobody sees these any more.
  if (storeys.x < .999) {
    vec4 front=sheetAt(p-into*${f(firstSheet)},sx,sy,1.,number,0.);
    float sharp=smoothstep(.0060,.0022,fine), fits=1.35*fine*dense.x/.45, bright=mix(front.z*1.9,smoothstep(.47-1.1*fits,.55+1.1*fits,front.x)*front.y*(.70+1.0*smoothstep(.5,.86,front.x)),sharp);
    lines=2.15*bright+.14*front.w*near_;
    if (near_ > 0.) {
      // Behind the first sheet stand more, finer and closer written, each one softer and weaker than the one before it.
      vec4 second=sheetAt(p-into*.030,sx,sy,.74,number,1.), third=sheetAt(p-into*.070,sx,sy,.55,number,2.), last=sheetAt(p-into*.130,sx,sy,.41,number,3.);
      lines+=near_*(1.-.85*min(1.,1.6*bright))*(.72*second.z+.12*second.w+.34*third.z+.16*third.w+.27*last.w);
    }
  }
  float all=even+written*woken, cracks=smoothstep(.10,.60,tone.w)*near_, glass=milky*even+written*woken*(stored*mix(1.02,.46,near_)+lines*much)+.10*cracks*falls*all;
  // Close to the stone the glow comes apart, and one looks down past sheet after sheet.
  if (storeys.x > 0.) { float far_=-storeys.y/.66, open_; glass=mix(glass,storeysAt(vec3(q+bent_*far_,-far_),vec3(-bent_,1.),vec3(ax/far_,0.),vec3(ay/far_,0.),open_)*(.25+.75*edge),storeys.x); }
  return mix(grazes*(written+even),mix(glass,broken*all,wall),open);
}`;

/** The stack of sheets, and the JOBS that draw it, a part of a sheet at a time. */
export function createWriting(gl, store, programs, tell) {
  const pass = programs.ask(drawing), strips = 4;
  let stack;
  function* draw() {
    stack = store.texture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, stack);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1+Math.floor(Math.log2(Math.max(...size))), gl.RGBA8, ...size, sheet.kinds);
    readAs(gl, gl.TEXTURE_2D_ARRAY, { small:gl.LINEAR_MIPMAP_LINEAR, beyond:gl.REPEAT, slanted:8 });
    const framebuffer = store.framebuffer();
    for (let part = 0; part < sheet.kinds*strips; part++) {
      yield;
      const kind = Math.floor(part/strips), high = size[1]/strips;
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, stack, 0, kind);
      gl.viewport(0, 0, ...size);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, part%strips*high, size[0], high);
      gl.useProgram(pass.program);
      tell.numbers(pass, { kind });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    yield;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, stack);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  }
  return { jobs:[bitByBit(draw)], stack:() => [stack, gl.TEXTURE_2D_ARRAY] };
}
