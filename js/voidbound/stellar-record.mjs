import { dimLength, lastPrime } from './count.mjs';
import { firstRecord, secondRecord, lastNumber, restart } from './reaction-cues.mjs';

// The drawing is measured in units. The first record is 1152 of them long.
const unitsLong = 1152;
// Left of this unit lies the arrow back to two, right of it the last prime.
const arrowEnds = 140;
// Where each record lies in the 1672 x 941 picture: the place of its upper
// left corner, the size of a unit and how many units it is high. SHADE is
// how much the picture darkens around the strokes, for a place with clouds.
const places = new Map([
  [firstRecord, { left:260, top:227, unit:1, height:256, shade:0, startsOver:true }],
  [secondRecord, { left:565, top:376, unit:.85, height:192, shade:.88, startsOver:false }],
]);
const lengthOf = record => unitsLong*record.position(record.end);

// The light level is sampled along the same time axis as the soundtrack.
// Rasterize the finished drawing once, then expose its strokes on the GPU.
// R = light curve, G = group annotations, B = the return to two.
function makeRecord(record, width) {
  const { height, startsOver } = places.get(record), length = lengthOf(record);
  const canvas=document.createElement('canvas');
  canvas.width=width;
  // Rows a little finer than the first record needs. The newspaper and the
  // sky both show exactly these pixels, so keep their number.
  canvas.height=width*height/1024;
  const pen=canvas.getContext('2d');
  pen.scale(canvas.width/length,canvas.height/height);
  pen.fillStyle='black';
  pen.fillRect(0,0,length,height);
  pen.lineCap='round';
  pen.lineJoin='round';
  pen.strokeStyle='red';
  pen.lineWidth=3;
  pen.beginPath();
  pen.moveTo(0,18);
  for (const {pulses} of record.groups) {
    for (const start of pulses) {
      for(let i=0;i<=24;i++) {
        pen.lineTo(unitsLong*record.position(start+dimLength*i/24),18+66*Math.sin(Math.PI*i/24)**2);
      }
    }
  }
  pen.lineTo(length,18);
  pen.stroke();

  pen.strokeStyle=pen.fillStyle='lime';
  pen.lineWidth=2.4;
  pen.textAlign='center';
  pen.font='bold 65px "Bradley Hand", "Segoe Print", cursive';
  for (const {count,pulses,centre,end} of record.groups) {
    const left=unitsLong*record.position(pulses[0])-4;
    const right=unitsLong*record.position(end)+4;
    const x=unitsLong*centre;
    pen.beginPath();
    pen.moveTo(left,97);
    pen.quadraticCurveTo(left-2,106,x-6,105);
    pen.lineTo(x,111);
    pen.lineTo(x+6,105);
    pen.quadraticCurveTo(right+3,105,right,96);
    pen.stroke();
    pen.fillText(count,x,170);
  }
  if (!startsOver) return canvas;
  // Sophia has now named the last prime. Her arrow goes back to the first
  // observed pair, without adding any unobserved dips to the trace.
  pen.strokeStyle=pen.fillStyle='blue';
  // Clear of the arrow, which is drawn later. The shader parts the two at arrowEnds.
  pen.textAlign='left';
  pen.fillText('… '+lastPrime,arrowEnds+7,231);
  pen.lineWidth=3.8;
  pen.stroke(new Path2D('M135 219 Q68 229 65 186 M54 201 L65 184 L78 198'));
  return canvas;
}

// Both the sky and the printed photograph sample the same original pen
// strokes of the first record. Never shrink them into a photo and then blow that photo back up.
export const penLayer = `
vec2 recordPoint(vec2 photo) {
  return (photo*vec2(1672.,941.)-vec2(260.,227.))/vec2(1152.,256.);
}
vec3 chalk(float y,float nib) {
  return mix(vec3(.64,.892,1.)+.37*nib,vec3(1.,.83,.51),step(.365,y));
}
// The finished marks at a spot of the photograph, with their coverage.
vec4 penMarks(sampler2D notes,vec2 photo) {
  vec2 p=recordPoint(photo);
  vec3 mark=texture(notes,vec2(p.x,1.-p.y)).rgb;
  float inside=float(all(lessThan(abs(p-.5),vec2(.5))));
  return vec4(chalk(p.y,0.),inside*min(1.,mark.r+mark.g+mark.b));
}
`;

// P is a place on the record in parts of the first one, so that the pen has
// the same colours and speed everywhere.
function traceShader(record) {
  const { left, top, unit, height, shade } = places.get(record), length = lengthOf(record);
  const { start, end, groups, position } = record;
  return `#version 300 es
precision highp float;
uniform float time;
uniform sampler2D plate;
in vec2 uv;
out vec4 color;
${penLayer}
// The strokes drawn so far, in a picture that is softer by LEVEL. EASE is how
// gently they end at the pen.
float drawn(vec2 p,float level,float ease) {
  vec2 st=p*vec2(${(unitsLong/length).toFixed(6)},${(256/height).toFixed(6)});
  vec3 mark=level==0. ? texture(plate,vec2(st.x,1.-st.y)).rgb : textureLod(plate,vec2(st.x,1.-st.y),level).rgb;
  float cursor=(time-${start.toFixed(4)})*${record.speed.toFixed(8)};
  float line=mark.r*(ease==0. ? smoothstep(-.002,.001,cursor-p.x) : smoothstep(-.3*ease,ease,cursor-p.x));
  float notes=0.;
  ${groups.map((group,i)=>{
    const next=groups[i+1]?.pulses[0] ?? end;
    const limit=position((next+group.end)/2);
    return `if(p.x<${limit.toFixed(6)} && p.x>=${(i?position((groups[i-1].end+group.pulses[0])/2):0).toFixed(6)}) {
      float stroke=.24*(p.y-.37)+.29*(p.x-${group.centre.toFixed(5)}+.14);
      notes=mark.g*smoothstep(stroke,stroke+.17,time-${group.end.toFixed(4)});
    }`;
  }).join('\n')}
  notes+=mark.b*(p.x>${(arrowEnds/unitsLong).toFixed(6)} ? smoothstep(${lastNumber.toFixed(3)},${(lastNumber+.49).toFixed(3)},time)
    : smoothstep(${(restart-.12).toFixed(3)},${(restart+.26).toFixed(3)},time));
  return min(1.,line+notes);
}
void main() {
  vec2 p=(vec2(uv.x,1.-uv.y)*vec2(1672.,941.)-vec2(${left}.,${top}.))/vec2(${(unitsLong*unit).toFixed(3)},${(256*unit).toFixed(3)});
  if(any(lessThan(p,vec2(0.))) || any(greaterThan(p,vec2(${(length/unitsLong).toFixed(6)},${(height/256).toFixed(6)})))) discard;
  float mark=drawn(p,0.,0.);
  float cursor=(time-${start.toFixed(4)})*${record.speed.toFixed(8)};
  float nib=exp(-pow(abs(cursor-p.x)*275.,2.));
  vec3 ink=chalk(p.y,nib);
  float dark=0.;
  ${shade ? `// Darken the clouds behind the strokes, softly enough to look like depth.
  float texels=float(textureSize(plate,0).x)/${length.toFixed(3)};
  for (int i=0;i<3;i++) dark+=drawn(p,log2(texels*(3.+6.*float(i))),.035);
  // All of it fades where the drawing begins and ends.
  vec2 within=min(p,vec2(${(length/unitsLong).toFixed(6)},${(height/256).toFixed(6)})-p)*vec2(${unitsLong}.,256.);
  dark=${shade.toFixed(3)}*(1.-exp(-8.*dark))*smoothstep(0.,34.,within.x)*smoothstep(0.,16.,within.y);
  mark*=smoothstep(0.,22.,within.x);` : ''}
  float cover=mark+dark*(1.-mark);
  color=vec4(mix(vec3(.004,.016,.05),ink,mark/max(cover,.0001)),cover);
}`;
}

export function recordTexture(gl,limit,record=firstRecord) {
  const paper=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,paper);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  // The first record is also seen from nearby, in the newspaper.
  const width=record===firstRecord && limit>=4096 && gl.drawingBufferWidth>2048 ? 4096 : 2048;
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,makeRecord(record,width));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D);
  return paper;
}

// A digit is 65 units high. It needs this many CSS pixels.
const smallestDigit = 18;
/** Whether all of the record is in view and large enough on a canvas that covers its box. */
export function recordFits(record,canvas) {
  const { left, top, unit, height } = places.get(record);
  const { clientWidth, clientHeight } = canvas;
  const scale=Math.max(clientWidth/1672,clientHeight/941);
  if (65*unit*scale<smallestDigit) return false;
  const [x,y]=getComputedStyle(canvas).objectPosition.split(' ').map(value=>parseFloat(value)/100);
  const cutLeft=(1672-clientWidth/scale)*x, cutTop=(941-clientHeight/scale)*y;
  return left>=cutLeft && left+unit*lengthOf(record)<=cutLeft+clientWidth/scale
    && top>=cutTop && top+unit*height<=cutTop+clientHeight/scale;
}

export function observationCamera(gl,compile) {
  const passes=new Map();
  function passOf(record) {
    if (!passes.has(record)) passes.set(record,compile(gl,traceShader(record)));
    return passes.get(record);
  }
  function draw(record,story,paper) {
    const pass=passOf(record);
    gl.useProgram(pass.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,paper);
    gl.uniform1i(pass.uniforms.plate,0);
    gl.uniform1f(pass.uniforms.time,story);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ZERO);
  }
  /** Compiles what draws a record. */
  draw.prepare=passOf;
  return draw;
}
