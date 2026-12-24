import { buoyLamp } from './rescue-motion.mjs';

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 line;
layout(location=1) in vec4 shape;
layout(location=2) in vec3 tint;
out vec2 q;
flat out vec4 lamp;
void main(){
  vec2 corners[] = vec2[6](vec2(0),vec2(1,0),vec2(1),vec2(0),vec2(1),vec2(0,1));
  q = corners[gl_VertexID]*2.-1.;
  vec2 axis = line.zw;
  vec2 across = normalize(vec2(-axis.y,axis.x))*shape.x;
  vec2 p = line.xy + mat2(axis,across)*q;
  gl_Position = vec4(p/vec2(800.,-450.)+vec2(-1.,1.),shape.w,1.);
  lamp = vec4(tint*shape.y,shape.z);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 q;
flat in vec4 lamp;
uniform sampler2D glass;
uniform vec2 resolution;
uniform float time;
uniform float phase;
out vec4 color;
void main(){
  if (phase==1. && texture(glass,gl_FragCoord.xy/resolution).a < .95) discard;
  float r2 = dot(q,q);
  float light = exp2(-r2*7.);
  if (lamp.w==1.) {
    float d = .5+.5*q.x;
    float wave = .038*sin(d*14.-time*6.)+.033*cos(d*18.+q.y*9.-time*4.3);
    float width = .247+.49*d;
    float v = (q.y + wave*d)/width;
    float core = exp2(-v*v*2.6) + .42*exp2(-v*v*19.);
    float edge = 1.-smoothstep(.03,.21,abs(abs(v)-.87));
    light = (core+.32*edge)*pow(max(0.,1.-d),2.2);
  }
  if (lamp.w==2.) {
    light = .47*exp2(-r2*6.) + 1.52*exp2(-r2*134.);
    light += .52*exp2(-abs(q.x)*6.-abs(q.y)*84.);
  }
  color=vec4(lamp.rgb*light,0.);
}`;

const blue=[.18,.77,1.44], gold=[1.24,.49,.096], red=[1.21,.16,.025];
const white=[1.4,1.41,1.52], green=[.074,1.32,.77];

// The 3D nozzle mouth and the end of the jet share the ship's rigid pose.
// A projected ribbon gives a smooth density integral along the line of sight.
function flight(records, pods, seconds) {
  function point([x,y,z]) {
    const w=-z/760;
    return [352+(232+x)/w,270+(111-y)/w,1-.22/w];
  }
  function glow(origin, radius, strength, tint) {
    const [x,y,depth] = point(origin);
    const size = radius*760/-origin[2];
    records.push(x,y,size,0,size*.64,strength,2,depth-.022,...tint);
  }
  function jet(a,b,radius,strength) {
    if (strength<.001) return;
    const [x,y,z]=point(a), [tx,ty]=point(b);
    const width = radius*760/-a[2];
    records.push((x+tx)/2,(y+ty)/2,(tx-x)/2,(ty-y)/2,width*3.6,strength,1,z-.018,...blue);
    glow(a,radius*4.7,.74*strength,blue);
    glow(a,radius*1.72,strength,white);
  }
  for (const {world,drive,trim,brake,lift,clearance,secured,side} of pods) {
    for (const sign of [-1,1]) {
      jet(world(sign*12.5,-3.1,59),world(sign*12.5,-3.1,65+drive*39),7.5,drive);
      jet(world(sign*22,-2,-45),world(sign*39,-2,-61-52*brake),3.3,brake);
      glow(world(sign*17,-20,27),11,secured*.81,green);
      glow(world(sign*13.7,10.6,47.7),9,.49,gold);
      for (const z of [-22,23]) {
        jet(world(sign*22,-17,z),world(sign*22,-21.2-clearance,z),2.3,lift);
        jet(world(sign*29,-2,z),world(sign*(34+11*trim),-2,z),1.61,sign<0?trim:0);
      }
    }
    glow(world(-5,26,-12),8,.48+.26*Math.sin(seconds*2.5+side),side<0?red:blue);
  }
  for (let i=0;i<18;i++) {
    const intensity=.25+.66*(.5+.5*Math.cos((252+29.9*i)*.079-seconds*3.6))**5;
    for (const x of [-116,0,131]) glow([x,.9,-252-29.9*i],9,intensity,gold);
  }
  records.push(1442,333,348,0,8,.4,0,.91,...gold);
  records.push(595,369,211,0,66,.45,0,.85,...gold);
}

function instrumentLight(records,seconds,buoy) {
  const { x, y, intensity, depth } = buoyLamp(seconds,buoy);
  records.push(x,y,75,0,28,intensity,2,depth-.018,...blue);
  records.push(x,y,6,0,5,.43+intensity,0,depth-.019,...white);
}

/**
 * Draws points of light and jets over a picture with depth. A record is, in a frame
 * of 1600 x 900 with y down: the middle, half the axis, the half width across, the
 * strength, the kind (0 a soft spot, 1 a jet, 2 a lamp with a streak), the depth
 * from -1 to 1 and the colour. GLASSED keeps them behind the bridge window.
 */
export function lightRecords(gl,compile) {
  const pass=compile(gl,fragment,vertex);
  if(!pass)throw new Error('Rescue lighting program unavailable');
  const vao=gl.createVertexArray();
  const buffer=gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  for (const [slot,size,offset] of [[0,4,0],[1,4,16],[2,3,32]]) {
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot,size,gl.FLOAT,false,44,offset);
    gl.vertexAttribDivisor(slot,1);
  }
  gl.bindVertexArray(null);
  return (lights,seconds,glassed=false)=>{
    gl.useProgram(pass.program);
    gl.uniform1i(pass.uniforms.glass,4);
    gl.uniform1f(pass.uniforms.time,seconds);
    gl.uniform1f(pass.uniforms.phase,glassed?1:0);
    gl.uniform2f(pass.uniforms.resolution,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(lights),gl.STREAM_DRAW);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
    gl.drawArraysInstanced(gl.TRIANGLES,0,6,lights.length/11);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ZERO);
  };
}

export function rescueEffects(gl,compile) {
  const shine=lightRecords(gl,compile);
  return (pods,seconds,buoy)=>{
    const lights=[];
    if(pods.length) flight(lights,pods,seconds);
    else instrumentLight(lights,seconds,buoy);
    shine(lights,seconds,!pods.length);
  };
}
