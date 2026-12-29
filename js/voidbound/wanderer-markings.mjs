import { mix, frames, skin, shaded, strokeEdges, marking, hazard } from './wanderer-mesh.mjs';

// Paint on the hull: her name, the numbers of her doors and the warning
// stripes. The letters are cut like stencils from strokes of one width, so
// they stay sharp at every size and need no font and no picture.
const round = .14;
const [left, right, top, middle, bottom] = [.09,.61,.09,.5,.91];
const glyphs = {
  A: [[[left,1],[left,top+round],[left+round,top],[right-round,top],[right,top+round],[right,1]],[[left,.6],[right,.6]]],
  E: [[[right+.09,top],[left,top],[left,bottom],[right+.09,bottom]],[[left,middle],[right-.05,middle]]],
  G: [[[right,.3],[right,top+round],[right-round,top],[left+round,top],[left,top+round],[left,bottom-round],
    [left+round,bottom],[right-round,bottom],[right,bottom-round],[right,.54],[.34,.54]]],
  R: [[[left,1],[left,top],[right-round,top],[right,top+round],[right,.56-round*.8],[right-round,.56],[left,.56]],
    [[.33,.56],[right,1]]],
  S: [[[right,.28],[right,top+round],[right-round,top],[left+round,top],[left,top+round],[left,middle-.14],
    [left+round,middle],[right-round,middle],[right,middle+.14],[right,bottom-round],[right-round,bottom],
    [left+round,bottom],[left,bottom-round],[left,.72]]],
  T: [[[0,top],[.7,top]],[[.35,top],[.35,1]]],
  Z: [[[0,top],[right,top],[left,bottom],[.7,bottom]]],
  '-': [[[.16,middle],[.56,middle]]],
  1: [[[.16,.2],[.35,top],[.35,1]]],
  7: [[[0,top],[right,top],[.28,1]]],
};
const advance = .97, weight = .145;

/** Paints a text that fills the given stretch of the skin. On the port side it runs from the bow aft. */
export function lettering({ quad }, text, { from, to, low, high, lift }) {
  const port = low < 0;
  const width = text.length*advance-(advance-.7);
  const place = ([x,y]) => {
    const u = x/width;
    const at = port ? skin(mix(to,from,u),mix(high,low,y),lift) : skin(mix(from,to,u),mix(low,high,y),lift);
    // The lamps above the name need to know where a stroke lies.
    return [...at,u,y];
  };
  const steps = Math.ceil(Math.abs(high-low)/.12);
  [...text].forEach((letter,i) => {
    for (const path of glyphs[letter]) {
      const sides = strokeEdges(path,weight).map(pair => pair.map(([x,y]) => [x+i*advance,y]));
      for (let j=1; j<sides.length; j++) {
        const [[a,b],[d,c]] = [sides[j-1],sides[j]];
        const pieces = Math.max(1,Math.ceil(steps*Math.abs(d[1]-a[1])));
        const along = (p,q,t) => [mix(p[0],q[0],t),mix(p[1],q[1],t)];
        for (let k=0; k<pieces; k++) {
          const [t,next] = [k/pieces,(k+1)/pieces];
          quad(shaded(marking,1),place(along(a,d,t)),place(along(a,d,next)),
            place(along(b,c,next)),place(along(b,c,t)));
        }
      }
    }
  });
}

/** A dark painted field, on which a name can be read in any light. */
export function paintedField({ quad }, { from, to, low, high, lift }) {
  const steps = Math.ceil(Math.abs(high-low)/.12);
  const stops = [from,...frames.map(([x]) => x).filter(x => x > from && x < to),to];
  // The lamps are over one plate. Their pools must not repeat at each of
  // the subdivisions that let the plate follow the curve of the hull.
  const field = (x,angle) => [...skin(x,angle,lift),(x-from)/(to-from),(angle-low)/(high-low)];
  stops.slice(1).forEach((end,i) => {
    for (let k=0; k<steps; k++) {
      const [a,b] = [mix(low,high,k/steps),mix(low,high,(k+1)/steps)];
      quad(shaded(marking,0),field(stops[i],a),field(end,a),field(end,b),field(stops[i],b));
    }
  });
}

/** A band of warning stripes. The shader draws one stripe for each unit along it. */
export function warningBand({ quad }, { from, to, low, high, lift }) {
  const pieces = Math.max(1,Math.ceil(Math.max(Math.abs(high-low)/.12,(to-from)/40)));
  const across = high-low < .1;
  const size = across ? to-from : 60*Math.abs(high-low);
  const count = Math.max(2,Math.round(size/5));
  for (let k=0; k<pieces; k++) {
    const [a,b] = [k/pieces,(k+1)/pieces];
    const corner = (s,t) => across ? [...skin(mix(from,to,s),mix(low,high,t),lift),s*count,t]
      : [...skin(mix(from,to,t),mix(low,high,s),lift),s*count,t];
    quad(hazard,corner(a,0),corner(b,0),corner(b,1),corner(a,1));
  }
}
