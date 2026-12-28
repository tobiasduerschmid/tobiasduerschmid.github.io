// Small-frame screening only. A cut, a deliberate hold or a moving lamp
// can resemble a fault. Return times to inspect in the full-resolution film.
export const width = 384, height = 216;
export const bytes = width*height*3;
const columns = 16;
const side = width/columns;
const tiles = columns*(height/side);

// A lost region in a dark shot may be too dim to trigger a flash test.
// Require a filled area across two rows and columns. Thin moving lines
// and a black border that stays in place are both common in the film.
function blackPatch(counts) {
  let best = .70*side*side, centre;
  for (let i=0;i<tiles-columns;i++) {
    if (i%columns===columns-1) continue;
    const filled=Math.min(counts[i],counts[i+1],counts[i+columns],counts[i+columns+1]);
    if (filled<=best) continue;
    best=filled;
    centre={ x:(i%columns+1)/columns, y:(Math.floor(i/columns)+1)*side/height, amount:filled/(side*side) };
  }
  return centre;
}

// A defocused point can enter and leave through adjacent edges within one
// frame. Compare the brightest small area with nearby tiles on BOTH sides
// in time. This lets an ordinary moving lamp cross a tile or the frame edge.
function edgeGlint(before,now,after) {
  let glint;
  const rows = tiles/columns;
  for (let i=0;i<tiles;i++) {
    const x=i%columns, y=Math.floor(i/columns);
    if (x && y && x<columns-1 && y<rows-1) continue;
    let nearby=0;
    for (let r=Math.max(0,y-1);r<=Math.min(rows-1,y+1);r++) {
      for (let c=Math.max(0,x-1);c<=Math.min(columns-1,x+1);c++) {
        const j=r*columns+c;
        nearby=Math.max(nearby,before[j],after[j]);
      }
    }
    const amount=now[i]-nearby;
    if (amount>(glint?.amount ?? 44)) glint={amount,x:(x+.5)/columns,y:(y+.5)/rows};
  }
  return glint;
}

/** Estimate the strength of a single-frame excursion. A constant or a
 * monotone fade has zero return. A flash that reverses on the next frame
 * has a high return even when confined to just one tile. */
export function motion() {
  let before, previous;
  let firstLights, lastLights;
  const luma=new Uint8Array(width*height);
  const frames = [];
  const jumps = new Float32Array(tiles), reversals = new Float32Array(tiles);
  const missing = new Uint16Array(tiles);
  function push(picture) {
    if (picture.length!==bytes) throw Error('Incomplete frame');
    const lights=new Float32Array(tiles);
    jumps.fill(0);
    reversals.fill(0);
    missing.fill(0);
    let light=0, change=0, turn=0, black=0;
    for (let y=0, i=0; y<height; y++) {
      const row = Math.floor(y/side)*columns;
      for (let x=0; x<width; x++,i+=3) {
        const value = (54*picture[i]+183*picture[i+1]+19*picture[i+2])/256;
        light+=value;
        if (value<2) black++;
        const tile = row+Math.floor(x/side);
        const p=y*width+x;
        luma[p]=value;
        if ((x&1) && (y&1)) {
          const block=(luma[p]+luma[p-1]+luma[p-width]+luma[p-width-1])/4;
          lights[tile]=Math.max(lights[tile],block);
        }
        if (!previous) continue;
        if (before && Math.max(previous[i],previous[i+1],previous[i+2])<=4 &&
          Math.max(before[i],before[i+1],before[i+2])>=13 && Math.max(picture[i],picture[i+1],picture[i+2])>=13) {
          missing[tile]++;
        }
        let delta=0, back=0;
        for (let c=i;c<i+3;c++) {
          const d = picture[c]-previous[c];
          delta+=Math.abs(d);
          if (before) {
            const e = previous[c]-before[c];
            if (d*e<0) back+=Math.min(Math.abs(d),Math.abs(e));
          }
        }
        change+=delta;
        turn+=back;
        jumps[tile]+=delta;
        reversals[tile]+=back;
      }
    }
    function peak(values) {
      const amount = Math.max(...values), i = values.indexOf(amount);
      return { amount:amount/(3*side**2), x:(i%columns+.5)/columns, y:(Math.floor(i/columns)+.5)*side/height };
    }
    if (before) Object.assign(frames.at(-1),{ turn:turn/bytes,flash:peak(reversals),patch:blackPatch(missing),
      glint:edgeGlint(firstLights,lastLights,lights) });
    frames.push({ light:light/(width*height), black:black/(width*height), change:change/bytes, jump:peak(jumps) });
    before=previous;
    previous=picture;
    firstLights=lastLights;
    lastLights=lights;
  }
  return { push,frames };
}

function typical(frames,at,name) {
  const earlier = frames.slice(Math.max(0,at-8),Math.max(0,at-1));
  const later = frames.slice(at+2,at+9);
  const values = [...earlier,...later].map(row=>row[name]).filter(Number.isFinite).sort((a,b)=>a-b);
  return values[Math.floor(values.length/2)] ?? 0;
}

export function review(frames,{from,fps,cuts}) {
  const edit = new Set(cuts);
  const findings = [];
  for (const [i,row] of frames.entries()) {
    if (!i || edit.has(i)) continue;
    const change = typical(frames,i,'change');
    const turn = typical(frames,i,'turn');
    function mark(reason,strength,tile) {
      findings.push({ frame:i, time:from+i/fps, reason, strength, tile });
    }
    if (row.black>.995 && frames[i-1].black<.97) mark('dark frame',row.black);
    else if (row.patch && !edit.has(i+1)) mark('black patch',row.patch.amount,row.patch);
    if (row.glint && !edit.has(i+1)) mark('edge glint',row.glint.amount,row.glint);
    if (row.change===0 && frames[i-1].change>0 && row.black<.98) mark('identical frame',1);
    if (row.change>Math.max(2,4.5*change)) mark('abrupt change',row.change/(change+.2),row.jump);
    if (!edit.has(i+1) && row.flash && row.flash.amount>8 && row.turn>Math.max(.24,3*turn)) {
      mark('brief reversal',row.turn/(turn+.03),row.flash);
    }
    if (!edit.has(i+1) && row.flash?.amount>34 && row.flash.amount>9*row.turn) {
      mark('local reversal',row.flash.amount,row.flash);
    }
  }
  return findings;
}
