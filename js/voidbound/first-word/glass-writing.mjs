// The writing in the glass of the archive as GLSL. Every record is full of digits, and they are the same twelve that stand in the monoliths: a dot with a hand that points to one of twelve hours. They stand in lines and blocks, in four
// layers behind each other, each fainter than the one before it, so that they slide against each other when we or the light move. They are cuts in the glass and do not shine by themselves.
export const writing = `
uint mixedUp(uvec2 cell) { uint h=cell.x*1597334677u+cell.y*3812015801u; h^=h >> 16; h*=2246822519u; h^=h >> 13; h*=3266489917u; return h^(h >> 16); }
// How much of the cut of a digit lies under a sample. P is in cells from the middle of a digit, and WIDE is how much of a cell the sample covers.
float digitAt(vec2 p,int hour,float wide) {
  float a=float(hour)*.5236; vec2 hand=vec2(sin(a),cos(a)); float t=clamp(dot(p,hand),0.,.40), d=min(length(p)-.105,length(p-hand*t)-.034);
  return smoothstep(.55*wide+.012,-.55*wide-.012,d);
}
// One layer of writing. Q is in metres on a record that is SIDE wide, from its middle. A digit is PITCH wide. Lines end somewhere, now and then one is left out, and blocks have a gap between them.
float layerOf(vec2 q,float side,float pitch,uint own,float foot) {
  vec2 cell=q/pitch; ivec2 n=ivec2(floor(cell)); vec2 p=fract(cell)-.5; float wide=foot/pitch, lines=side/pitch;
  uint line=mixedUp(uvec2(uint(n.y+512),own)), block=mixedUp(uvec2(uint((n.y+512)/5),own+7u)), here=mixedUp(uvec2(uint(n.x+512)+4096u*uint(n.y+512),own+3u));
  float ends=float(line&255u)/255., there=step(float(n.x)+.5,lines*(.5-.55*ends*ends))*step(-.46*lines,float(n.x)+.5)*step(abs(float(n.y)+.5),.46*lines)*step(.12,float((line >> 8)&255u)/255.)*(((n.y+512)%5) == 0 ? step(.6,float(block&255u)/255.) : 1.);
  // The mean of a digit, once nobody can tell it from the next one.
  return there*mix(digitAt(p,int(here%12u),wide),.075,smoothstep(.30,.75,wide));
}
// One page of a record, laid out like those that the crew reads later, on the ship: lines in blocks, and in each line up to nine groups of four digits. A block begins with a line of few groups, some of its columns end early, and here
// and there a group is missing. Q is in metres from the middle of the record.
float pageOf(vec2 q,uint own,float foot) {
  const float high=.0098, wide=.62*high, group=5.1*wide; vec2 at=vec2(q.x+.138,.140-q.y); if (min(at.x,at.y) < 0. || at.x > 8.9*group || at.y > .280) return 0.;
  int line=int(at.y/high), column=int(at.x/group), part=line/8, off=int(mixedUp(uvec2(uint(part),own))%3u), block=line-8*part < off ? part-1 : part; if (line-8*part == off && line > 0) return 0.;
  int begins=block < 0 ? -1 : 8*block+int(mixedUp(uvec2(uint(block),own))%3u), nth=line-begins-1; float in_=at.x-float(column)*group; int digit=int(in_/wide);
  uint ends=mixedUp(uvec2(uint(block+8)*16u+uint(column),own+5u)), here=mixedUp(uvec2(uint(line)*16u+uint(column),own+9u)), each_=mixedUp(uvec2(uint(line)*64u+uint(column)*5u+uint(digit),own+3u));
  bool there=nth <= 0 ? column == 0 || (here&255u) > 178u : ((ends&255u) > 74u || nth <= int((ends >> 8)&7u)) && (here&255u) > 12u; int many=((here >> 8)&255u) < 15u ? 1+int((here >> 16)%3u) : 4; if (!there || digit >= many) return 0.;
  float w=foot/wide; vec2 p=vec2(in_/wide-float(digit)-.5,((float(line)+.5)*high-at.y)/wide);
  // The mean of a digit, once nobody can tell it from the next one.
  return (.6+.8*float((each_ >> 8)&255u)/255.)*mix(digitAt(p,int(each_%12u),w),.034,smoothstep(.45,.95,w));
}
// The pages of a record that is so THICK, one behind the other, each fainter than the one before. Q is where the ray goes into the glass, and SLIDES how far it goes aside for each metre of depth.
float pagesIn(vec2 q,vec2 slides,float thick,uint own,float foot) { return pageOf(q,own,foot)+.30*pageOf(q+slides*thick*.5+vec2(.0031,.0049),own+11u,foot)+.13*pageOf(q+slides*thick,own+23u,foot); }
// What a sample sees in a record that is SIDE wide. Q is where the ray goes into the glass, and SLIDES how far it goes aside for each metre of depth.
float writtenIn(vec2 q,vec2 slides,float side,float thick,float pitch,uint own,float foot) {
  vec2 halfway=vec2(.5,.5)*pitch;
  return layerOf(q,side,pitch,own,foot)+.36*layerOf(q+slides*thick*.33+halfway,side,pitch,own+11u,foot)+.17*layerOf(q+slides*thick*.66,side,pitch,own+23u,foot)+.09*layerOf(q+slides*thick+halfway,side,pitch,own+37u,foot);
}`;
