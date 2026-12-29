import { noiseShader } from './night-noise.mjs';

// What years of use leave on a surface, painted once and wrapped around every
// part of the telescope on the hill. S runs once around the tube, T along it.
// Both ends of the picture join without a seam.
//   red    scratches, down to the bare metal
//   green  haze: dust, old wipe marks and the touch of fingers
//   blue   the grain of the finish, in fine lines around the part
//   alpha  how easily the finish flakes off here
export const wornSize=[512,1024];
// The size of the tube it is made for, in units of the set.
const around=145, along=1160;

// Needs the noise of night-noise.mjs.
export const scratchShader=`
// Every layer draws its own numbers from the same generator.
vec2 draw(ivec2 cell,ivec2 cells,int layer) {
  return chance(((cell%cells)+cells)%cells+ivec2(layer*131,layer*57));
}
// Scratches around P. At most one starts in each cell, and the pattern comes
// back after so many CELLS. HEADING is the usual angle from the y axis, SPREAD
// how far one strays from it, REACH half its length. REACH may not exceed CELL.
float scratches(vec2 p,vec2 cell,ivec2 cells,int layer,float share,float heading,float spread,float reach,float width) {
  vec2 g=p/cell;
  ivec2 home=ivec2(floor(g));
  float deepest=0.;
  for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++) {
    ivec2 c=home+ivec2(i,j);
    vec2 place=draw(c,cells,layer), way=draw(c,cells,layer+1), kind=draw(c,cells,layer+2);
    if (kind.x>share) continue;
    float turn=heading+spread*(2.*way.x-1.);
    vec2 axis=vec2(sin(turn),cos(turn)), d=(g-vec2(c)-place)*cell;
    float length=reach*(.25+.75*way.y*way.y), t=dot(d,axis)/length;
    float across=d.x*axis.y-d.y*axis.x+.035*length*t*t*(2.*way.x-1.);
    // It bites at one end and runs out at the other.
    float bite=smoothstep(-1.,-.8,t)*smoothstep(1.,-.3,t);
    deepest=max(deepest,bite*(.3+.7*kind.y)*exp2(-across*across/(width*width)));
  }
  return deepest;
}`;

const wornShader=`#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
const vec2 extent=vec2(${around}.,${along}.);
${noiseShader}
${scratchShader}
float patches(vec2 st,ivec2 cells,int layer) {
  vec2 g=st*vec2(cells), f=fract(g), u=f*f*(3.-2.*f);
  ivec2 c=ivec2(floor(g));
  return mix(mix(draw(c,cells,layer).x,draw(c+ivec2(1,0),cells,layer).x,u.x),
    mix(draw(c+ivec2(0,1),cells,layer).x,draw(c+ivec2(1),cells,layer).x,u.x),u.y);
}
// From 0 to 1, .5 on average.
float cloud(vec2 st,ivec2 cells,int layer,int octaves) {
  float sum=0., weight=.5, total=0.;
  for (int i=0;i<octaves;i++) {
    sum+=weight*patches(st,cells,layer+i);
    total+=weight;
    weight*=.6;
    cells*=2;
  }
  return sum/total;
}

// Fingers rest where she aims and focuses.
float fingers(vec2 st) {
  const ivec2 cells=ivec2(11,88);
  vec2 cell=extent/vec2(cells), g=st*vec2(cells);
  ivec2 home=ivec2(floor(g));
  float touched=0.;
  for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++) {
    ivec2 c=home+ivec2(i,j);
    vec2 place=draw(c,cells,40), kind=draw(c,cells,41);
    float handled=exp2(-pow((st.y-.27)/.13,2.));
    if (kind.x>.08+.5*handled) continue;
    vec2 d=(g-vec2(c)-place)*cell;
    float turn=.5+1.2*kind.y;
    d=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*d;
    float r=length(d/vec2(3.1,4.9));
    touched=max(touched,smoothstep(1.,.72,r)*(.65+.35*smoothstep(.2,.8,r))*(.5+.5*kind.y));
  }
  return touched;
}

float scratched(vec2 st,ivec2 cells,int layer,float share,float heading,float spread,float reach,float width) {
  return scratches(st*extent,extent/vec2(cells),cells,layer,share,heading,spread,reach,width);
}

void main() {
  float torn=.45+.55*smoothstep(.3,.62,cloud(uv,ivec2(20,160),1,2));
  float lines=scratched(uv,ivec2(8,13),50,.65,0.,.09,85.,.42);
  lines=max(lines,.3*scratched(uv,ivec2(5,58),54,.3,1.5708,.12,19.,.6));
  float dust=smoothstep(.3,.72,cloud(uv,ivec2(4,9),8,6));
  float wiped=cloud(uv,ivec2(17,7),16,3);
  float haze=.62*dust*(.6+.8*wiped)+.2*fingers(uv);
  float grain=.7*cloud(uv,ivec2(2,512),24,1)+.3*cloud(uv,ivec2(3,230),26,1);
  float flake=cloud(uv,ivec2(19,70),30,4);
#ifdef FILM_DETAIL
  // Finer circumferential tooling and chips are painted once. Mips
  // filter them away naturally on the distant end of the refractor.
  float tooth=patches(uv,ivec2(12,1136),63)-.5;
  float pore=patches(uv,ivec2(291,1703),68)-.5;
  grain+=.28*tooth+.18*pore;
  haze+=.095*pore+.058*tooth;
  lines=max(lines,.51*scratched(uv,ivec2(21,82),72,.48,1.37,.42,6.6,.21));
  flake+=.14*pore;
#endif
  color=vec4(lines*torn,haze,grain,flake);
}`;

export function wornPainter(gl,compile) {
  return { background:compile(gl,wornShader) };
}

// Shared by all parts of the set. PLACE is a point on the picture above.
export const wornView=`
uniform sampler2D worn;
// Around the main tube the picture fits once. A thin part takes a strip of it,
// and squeezes it along the axis into the marks of a lathe.
vec4 wear(vec2 st,vec3 p,bool tube,bool upright) {
  float t=upright ? 1.2*p.y : dot(p,vec3(-.266,-.155,-.951));
  return texture(worn,vec2(st.x*(tube ? 1. : .43),tube ? t/${along}.+.26 : t/290.));
}`;
