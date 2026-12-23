import { airShader } from './bay-air.mjs';
import { alarmLight, arcLight, windowDepth } from './bay-light.mjs';
import { bayOutlines, monitorShader } from './bay-outlines.mjs';
import { baySpace, gate, lightPainter, roomPainter } from './bay-room.mjs';
import { smokeAtlas, smokeShader } from './bay-smoke.mjs';
import { createSparks } from './bay-sparks.mjs';
import { windowArea, windowPainter } from './bay-window.mjs';
import { noiseShader, softSampling } from './night-noise.mjs';
import { paintedPlates } from './painted-plates.mjs';
import { lightingBuffer } from './retina.mjs';

// The engine bay behind Mara. What never changes is painted once at the size
// of the film. Every frame then lets the lamps breathe over it, adds the air,
// which is computed small, and looks out of the window.
const bayShader = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 color;
uniform float time;
uniform float arc;
uniform vec4 area;
uniform sampler2D room;
uniform sampler2D light;
uniform sampler2D matte;
uniform sampler2D outside;
uniform sampler2D dimmed;
uniform sampler2D smoke;
// How far the star outside has dimmed, from 0 to 1.
uniform float count;
${noiseShader}
${softSampling}
${alarmLight}
${baySpace}
${monitorShader()}
void main() {
  vec2 p=vec2(uv.x,1.-uv.y)*gate;
  vec2 mask=texture(matte,uv).rg;
  vec4 still=texture(room,uv);
  still*=still;
  vec3 rgb=still.rgb+still.a*lampRed*mix(.5,1.35,bayAlarm(time,texture(light,uv).r));
  if (arc>.001) {
    // The torn cable lights what faces it: the gantry, the drum, the deck.
    float away=length((p-tornWire)*vec2(1.,.92));
    float surface=pow(dot(still.rgb,vec3(.35,.45,.2))+.004,.55);
    rgb+=fire*arc*surface*(1.9*exp(-away/62.)+.42*exp(-away/210.))*mix(1.,.45,mask.r);
    // The upper edge of the monitor below it.
    float edge=abs(p.y-edgeAt(p.x))-1.5, along=p.x-monitor.x, left=monitor.y-p.x;
    rgb+=fire*arc*mask.r*exp(-max(0.,edge)/3.5)*smoothstep(-5.,35.,along)*smoothstep(-1.,5.,left)*.34*exp(-abs(left-11.)/170.);
  }
  if (mask.g>0.) {
    // In orbit the ship turns slowly, and the view creeps past the window.
    vec2 q=(p+vec2(18.,4.)*sin(.09*(time-6.))-area.xy)/area.zw;
    q.y=1.-q.y;
    vec3 seen=softly(outside,q).rgb;
    if (count>0.) seen=mix(seen,softly(dimmed,q).rgb,count);
    rgb=mix(rgb,seen,mask.g);
  }
  // Haze and smoke hang behind the monitors and the console and before all the
  // rest.
  vec4 billows=softly(smoke,uv);
  billows*=billows;
  rgb=mix(rgb*billows.a+billows.rgb,rgb,mask.r);
  color=vec4(rgb+dither(gl_FragCoord.xy),1.);
}`;

// Red marks what stands in front of the smoke, green the glass of the window.
function outlines(gl) {
  const canvas=document.createElement('canvas');
  [canvas.width,canvas.height]=gate;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#000';
  ctx.fillRect(0,0,...gate);
  for (const [name,tone] of [['glass','#0f0'],['near','#f00']]) {
    ctx.fillStyle=tone;
    ctx.fill(new Path2D(bayOutlines[name]));
  }
  const image=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,image);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
  return image;
}

export const bayPlates=['bay-room','bay-light','bay-window','bay-window-dim'];
const airWidth=512, smokeWidth=1024;
// The lens is focused on Mara, so what lies far outside is a little soft.
const windowUnit=2.6;

export function engineBay(gl,compile,compact) {
  const [airPass,smokePass,pass]=[airShader,smokeShader,bayShader].map(shader => compile(gl,shader));
  if (!airPass || !smokePass || !pass) throw new Error('Engine bay program unavailable');
  const matte=outlines(gl), air=lightingBuffer(gl), smoke=lightingBuffer(gl), sparks=createSparks(gl,compile);
  const room=roomPainter(gl,compile,matte), light=lightPainter(gl,compile), view=windowPainter(gl,compile,windowUnit);
  const places=new Map();

  const { left, top, right, bottom }=windowArea, whole=[0,0,...gate];
  const plates=paintedPlates(gl,'blackout-empty',(width,height) => {
    // One texel for each pixel of the film.
    const unit=[gate[0]/width,gate[1]/height];
    const plate=(name,painter,unit,[left,top,right,bottom]) => ({ name, painter, unit, corner:[left,bottom],
      size:[Math.ceil((right-left)/unit[0]-.01),Math.ceil((bottom-top)/unit[1]-.01)] });
    const seen=(name,painter) => plate(name,painter,[windowUnit,windowUnit],[left,top,right,bottom]);
    return [plate('bay-room',room,unit,whole), plate('bay-light',light,[2,2],whole),
      seen('bay-window',view(0)), seen('bay-window-dim',view(windowDepth))];
  },compact ? 1.2e5 : 3e5);

  function use({ program },samplers) {
    gl.useProgram(program);
    if (!places.has(program)) places.set(program,Object.fromEntries(['time','arc','count','area',...Object.keys(samplers)]
      .map(name => [name,gl.getUniformLocation(program,name)])));
    const at=places.get(program);
    for (const [i,[name,image]] of Object.entries(samplers).entries()) {
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,image);
      gl.uniform1i(at[name],i);
    }
    return at;
  }

  // The room at a time, on the whole canvas. COUNT is how far the star outside
  // has dimmed, from 0 to 1. The caller draws what stands in the room.
  function draw(seconds,textures,count = 0) {
    const arc=arcLight(seconds);
    function paint(what,samplers) {
      const at=use(what,samplers);
      gl.uniform1f(at.time,seconds);
      gl.uniform1f(at.arc,arc);
      gl.uniform1f(at.count,count);
      gl.uniform4f(at.area,left,top,right-left,bottom-top);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    air.begin(airWidth);
    paint(airPass,{ light:textures.get('bay-light') });
    smoke.begin(compact ? airWidth : smokeWidth);
    paint(smokePass,{ smoke:textures.get(smokeAtlas), air:air.image });
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    paint(pass,{ room:textures.get('bay-room'), light:textures.get('bay-light'), matte,
      smoke:smoke.image, outside:textures.get('bay-window'), dimmed:textures.get('bay-window-dim') });
  }

  return {
    get unfinished() { return plates.unfinished; },
    advance:plates.advance,
    release:plates.release,
    draw,
    sparks:seconds => sparks(seconds,matte),
  };
}
