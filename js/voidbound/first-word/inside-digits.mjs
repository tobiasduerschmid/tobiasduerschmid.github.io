// The digits in the glass, for every shader that draws them: which digit stands where, and what form it has. Each is a flat cut, a dot with a hand that points to one of twelve hours.
// A place on a sheet is counted in digits: X so many from its left edge, Y so many lines from its upper one.

/** So many digits stand beside each other on a sheet before it begins again, so many lines, and so many different sheets there are. A digit has more room upwards than to the side. */
export const sheet = { columns:48, lines:64, kinds:4, high:1.5 };
const f = x => x.toFixed(5);

/** It needs the lattice. KIND is the sheet. */
export const digitLook = `
const float digitHigh=${f(sheet.high)};
float begins(float n,float kind) { return n+.44*(lattice(vec2(n+37.,kind*31.+7.)).x-.5); }
// Somebody has written this: each line begins a little farther in or out, and lies a little higher or lower.
vec2 lineShift(float line,float kind) { vec4 h=lattice(vec2(mod(line,${f(sheet.lines)})+7.,kind*13.+3.)); return vec2(h.x,.22*(h.y-.5)); }
// The digit in a cell I: X the way of its hand, and Y how brightly it shines. A paragraph has about eleven lines, the one after it stays empty, and its last line is short. Now and then a place in a line is empty, too.
vec2 digitOf(vec2 i,float kind) {
  i=mod(i,vec2(${f(sheet.columns)},${f(sheet.lines)}));
  float y=(i.y+.5)/11., n=floor(y);
  if (y < begins(n,kind)) n-=1.; else if (y >= begins(n+1.,kind)) n+=1.;
  float after=(y-begins(n,kind))*11., left=(begins(n+1.,kind)-y)*11., has=step(1.,after)*(1.-step(left,1.)*step(${f(sheet.columns)}*(.12+.55*lattice(vec2(n+90.,kind)).x),i.x))*step(.05,lattice(i+vec2(kind*29.+71.,5.)).w);
  vec4 d=lattice(i+vec2(kind*61.+3.,kind*17.+11.));
  return vec2(floor(d.x*12.)*.5236,has*(.38+.62*d.y*d.y)*(.66+.34*lattice(vec2(floor(i.x/5.),i.y+kind*64.)).z));
}
// How far inside of a digit a place G lies, seen from its middle. The hand is a straight bar that gets a little narrower and is cut off at its end. The picture is read from above, so noon points to its lower edge.
// RISES comes back as the way in which that grows, so that somebody can draw an edge as soft as a pixel is large.
float insideDigit(vec2 g,float hour,out vec2 rises) {
  vec2 hand=vec2(sin(hour),-cos(hour)), across=vec2(hand.y,-hand.x);
  float along=dot(g,hand), aside=dot(g,across), dot_=.172-length(g), side=mix(.080,.052,clamp(along*2.2,0.,1.))-abs(aside), end=min(.45-along,along+.1), bar=min(side,end);
  rises=dot_ > bar ? -g/max(length(g),1e-5) : side < end ? -sign(aside)*across : .45-along < along+.1 ? -hand : hand;
  return max(dot_,bar);
}
`;
