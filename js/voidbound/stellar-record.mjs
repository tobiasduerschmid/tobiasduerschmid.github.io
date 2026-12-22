import { dimLength, lastPrime } from './count.mjs';
import { traceStart, traceEnd, tracePosition, records, lastNumber, restart } from './reaction-cues.mjs';

// The light level is sampled along the same time axis as the soundtrack.
// Rasterize the finished drawing once, then expose its strokes on the GPU.
// R = light curve, G = group annotations, B = the return to two.
function makeRecord(width) {
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=width/4;
  const pen=canvas.getContext('2d');
  pen.scale(canvas.width/1152,canvas.height/256);
  pen.fillStyle='black';
  pen.fillRect(0,0,1152,256);
  pen.lineCap='round';
  pen.lineJoin='round';
  pen.strokeStyle='red';
  pen.lineWidth=3;
  pen.beginPath();
  pen.moveTo(0,18);
  for (const {pulses} of records) {
    for (const start of pulses) {
      for(let i=0;i<=24;i++) {
        pen.lineTo(1152*tracePosition(start+dimLength*i/24),18+66*Math.sin(Math.PI*i/24)**2);
      }
    }
  }
  pen.lineTo(1152,18);
  pen.stroke();

  pen.strokeStyle=pen.fillStyle='lime';
  pen.lineWidth=2.4;
  pen.textAlign='center';
  pen.font='bold 65px "Bradley Hand", "Segoe Print", cursive';
  for (const {count,pulses,centre,end} of records) {
    const left=1152*tracePosition(pulses[0])-4;
    const right=1152*tracePosition(end)+4;
    const x=1152*centre;
    pen.beginPath();
    pen.moveTo(left,97);
    pen.quadraticCurveTo(left-2,106,x-6,105);
    pen.lineTo(x,111);
    pen.lineTo(x+6,105);
    pen.quadraticCurveTo(right+3,105,right,96);
    pen.stroke();
    pen.fillText(count,x,170);
  }
  // Sophia has now named the last prime. Her arrow goes back to the first
  // observed pair, without adding any unobserved dips to the trace.
  pen.strokeStyle=pen.fillStyle='blue';
  pen.fillText('… '+lastPrime,201,231);
  pen.lineWidth=3.8;
  pen.stroke(new Path2D('M135 219 Q68 229 65 186 M54 201 L65 184 L78 198'));
  return canvas;
}

// Both the sky and the printed photograph sample the same original pen
// strokes. Never shrink them into a photo and then blow that photo back up.
export const penLayer = `
vec2 recordPoint(vec2 photo) {
  return (photo*vec2(1672.,941.)-vec2(260.,227.))/vec2(1152.,256.);
}
vec3 chalk(float y,float nib) {
  return mix(vec3(.64,.892,1.)+.37*nib,vec3(1.,.83,.51),step(.365,y));
}
`;

const trace = `#version 300 es
precision highp float;
uniform float time;
uniform sampler2D plate;
in vec2 uv;
out vec4 color;
${penLayer}
void main() {
  vec2 p=recordPoint(vec2(uv.x,1.-uv.y));
  vec3 mark=texture(plate,vec2(p.x,1.-p.y)).rgb;
  if(any(lessThan(p,vec2(0.))) || any(greaterThan(p,vec2(1.)))) discard;
  float cursor=(time-${traceStart.toFixed(4)})/${(traceEnd-traceStart).toFixed(4)};
  float line=mark.r*smoothstep(-.002,.001,cursor-p.x);
  float notes=0.;
  ${records.map(({end,centre},i)=>{
    const next=records[i+1]?.pulses[0] ?? traceEnd;
    const limit=tracePosition((next+end)/2);
    return `if(p.x<${limit.toFixed(6)} && p.x>=${(i?tracePosition((records[i-1].end+records[i].pulses[0])/2):0).toFixed(6)}) {
      float stroke=.24*(p.y-.37)+.29*(p.x-${centre.toFixed(5)}+.14);
      notes=mark.g*smoothstep(stroke,stroke+.17,time-${end.toFixed(4)});
    }`;
  }).join('\n')}
  notes+=mark.b*(p.x>.116 ? smoothstep(${lastNumber.toFixed(3)},${(lastNumber+.49).toFixed(3)},time)
    : smoothstep(${(restart-.12).toFixed(3)},${(restart+.26).toFixed(3)},time));
  float nib=exp(-pow(abs(cursor-p.x)*275.,2.));
  color=vec4(chalk(p.y,nib),min(1.,line+notes));
}`;

export function recordTexture(gl,limit) {
  const paper=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,paper);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  const width=limit>=4096 && gl.drawingBufferWidth>2048 ? 4096 : 2048;
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,makeRecord(width));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D);
  return paper;
}

export function observationCamera(gl,compile) {
  const pass=compile(gl,trace);
  return (story,paper)=>{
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
  };
}
