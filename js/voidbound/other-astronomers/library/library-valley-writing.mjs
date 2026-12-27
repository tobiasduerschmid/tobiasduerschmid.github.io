import { stone } from '../../crater-shape.mjs';

// The writing inside of the monoliths: lines of digits, each a dot with a hand that points to one of twelve hours, in uneven paragraphs and chapters. It stands in glass behind the face, one layer behind
// the other, and the face is the window through which one sees it.

export const writing = `
float begins(float n,float seed) { return n+.44*(lattice(vec2(n+37.,seed)).x-.5); }
// The number of the part that holds X, and how far X lies from its nearer end.
vec2 partAt(float x,float seed) {
  float n=floor(x);
  if (x < begins(n,seed)) n-=1.; else if (x >= begins(n+1.,seed)) n+=1.;
  return vec2(n,min(x-begins(n,seed),begins(n+1.,seed)-x));
}
// How brightly the writing shines at P: kilometres from the middle of the face, and up as a part of its height. FOOT is how much of the face one pixel covers. Far away digits melt into dots, dots into
// lines, and lines into paragraphs. AWAKE is how many lines have begun to glow, from the top, and MANY how many digits stand in a line.
float writingAt(vec2 p,vec2 foot,float number,float awake,float many) {
  vec2 cell=vec2(.45,.90)/dense, q=vec2(p.x+.5*many*cell.x,.955-p.y)/vec2(cell.x,cell.y), px=max(foot/cell,vec2(.02)), i=floor(q), g=fract(q)-.5;
  if (q.y < 0. || q.y >= min(dense.y,awake)) return 0.;
  float far_=max(px.x,px.y), seed=number*3.+211., x=mix(i.y+.5,q.y,smoothstep(.20,.36,far_))/dense.y*5., chapter=smoothstep(.055-px.y/dense.y*2.5,.055+px.y/dense.y*2.5,partAt(x,seed).y);
  float y=(i.y+.5)/11., n=partAt(y,seed+7.).x, from_=(y-begins(n,seed+7.))*11., to_=(begins(n+1.,seed+7.)-y)*11.;
  float has=step(1.,from_)*(1.-step(to_,1.)*step(many*(.15+.75*lattice(vec2(n+90.,seed)).x),i.x));
  vec4 d=lattice(mod(i+number*vec2(5.,23.)+500.,251.));
  float soft_=clamp(far_*.7,.03,.30), hour=floor(d.x*12.)*.5236;
  float mark=max(smoothstep(.17+soft_,.17-soft_*.4,length(g)),smoothstep(.10+soft_,.10-soft_*.4,bar(g,vec2(0.),.40*vec2(sin(hour),cos(hour)))));
  float dot_=mix(mark*.62,smoothstep(.56,.10,length(g))*.42,smoothstep(.17,.32,far_))*(.35+1.05*d.y*d.y);
  return smoothstep(0.,3.,awake-i.y)*chapter*mix(has*mix(dot_,.17,smoothstep(.24,.42,far_)),.15,smoothstep(.36,.80,px.y));
}
// The same through the window of the face, which is WIDE. What stands deeper moves less when we pass by, is paler, and goes on behind the frame. SLANT is how far aside one looks for each kilometre into
// the depth. From far away the layers run together, so there one is enough.
float behindGlass(vec2 p,vec2 slant,vec2 foot,float number,float awake,float wide) {
  float many=floor(dense.x*wide/${stone.wide.toFixed(3)}+.5), inside=smoothstep(.004,-.002,abs(p.x)-.5*many*.45/dense.x), near_=smoothstep(.0058,.0018,max(foot.x,foot.y));
  if (inside <= 0.) return 0.;
  float first=writingAt(p-slant*.003,foot,number,awake,many);
  if (near_ <= 0.) return inside*first;
  float second=writingAt(p-slant*.020+vec2(.0031,.0022),foot,number+311.,awake-10.,many+14.), third=writingAt(p-slant*.046+vec2(-.0022,.0040),foot,number+733.,awake-22.,many+22.), last=writingAt(p-slant*.088+vec2(.0044,-.0016),foot,number+977.,awake-36.,many+34.);
  return inside*(first+near_*(.34*second+.17*third+.08*last)*(1.-.85*min(1.,1.6*first)));
}`;
