import { projection } from './cabin-materials.mjs';
import { noiseShader } from './night-noise.mjs';
import { pops, wireEnd } from './bay-light.mjs';
import { monitorShader } from './bay-outlines.mjs';
import { cabinUnit } from './bay-room.mjs';

// Molten metal from the torn cable. A burst throws drops in all directions, fast
// at first. The air slows them, they fall under their own weight and cool on the
// way from white over orange to dark red. Some land on the edge of the screen
// below or on the console, hop once or twice and go out there. A frame depends on
// its time alone, so each flight is solved from its start: free fall with drag,
// then the bounces.
const longest = 2.1;
const drops = size => Math.ceil(size > .1 ? 1+260*size : 70*size);

const sparkVertex = `#version 300 es
precision highp float;
precision highp int;
uniform float time;
uniform vec2 resolution;
// When the pop happens, how hard it is and its number.
uniform vec3 pop;
out vec2 local;
flat out vec3 heat;
flat out float streak;
flat out float radius;
// 1 for a drop that flies in front of the screens.
flat out float before;
${projection}
${noiseShader}
const float gravity=2400., drag=1.9;
void fly(inout vec3 p,inout vec3 v,float t) {
  vec3 falling=vec3(0.,gravity/drag,0.);
  float left=exp(-drag*t);
  p+=falling*t+(v-falling)*(1.-left)/drag;
  v=falling+(v-falling)*left;
}
// The right monitor stands below the cable.
${monitorShader(cabinUnit)}
// Seconds until a drop has fallen to the height FLOOR, or to that edge.
float landing(vec3 p,vec3 v,float ground,bool edge) {
  float t=v.y<0. ? .08-v.y/gravity*2. : .12;
  for (int i=0;i<6;i++) {
    vec3 q=p, w=v;
    fly(q,w,t);
    t=clamp(t-(q.y-(edge ? edgeAt(q.x) : ground))/max(80.,w.y),0.,2.5);
  }
  return t;
}
void main() {
  ivec2 id=ivec2(gl_InstanceID,int(pop.z)*16);
  vec2 a=chance(id), b=chance(id+ivec2(0,1)), c=chance(id+ivec2(0,2)), d=chance(id+ivec2(0,3)), e=chance(id+ivec2(0,4));
  gl_Position=vec4(2.,2.,2.,1.);
  local=vec2(0.);
  heat=vec3(0.);
  streak=radius=before=0.;
  bool drip=pop.y<.1;
  // The first is the burning end of the wire itself.
  bool flame=!drip && gl_InstanceID==0;
  float born=pop.x+(flame ? 0. : .2*d.x*d.x), age=time-born;
  float life=flame ? .3 : (.38+1.5*pow(a.x,2.6))*(drip ? .8 : mix(.62,1.,min(1.,1.5*pop.y)));
  if (age<0. || age>life) return;
  vec3 p=vec3(${wireEnd.map(v => v+'.').join(',')},sin(born*1.4)*3.3), v=vec3(0.);
  p.x+=swing(born)+(flame ? 0. : 9.*(d.y-.5));
  // Small drops cool first.
  float warm=(1.-.35*age/life)*exp(-age*mix(3.4,1.25,sqrt(a.x)));
  if (!flame) {
    float tall=2.*b.x-1., turn=6.2832*b.y, flat_=sqrt(1.-tall*tall);
    // The wires point down, and each burst leans to its own side.
    vec3 way=normalize(vec3(flat_*cos(turn)+.7*(chance(ivec2(int(pop.z),7)).x-.5),tall+.3,flat_*sin(turn)));
    float speed=drip ? 20.+90.*c.x : (110.+1150.*pow(c.x,2.4))*mix(.6,1.,min(1.,1.5*pop.y));
    v=way*speed;
    // A third may meet the screen, a quarter the console, the rest falls behind.
    float lot=e.x, left=age;
    bool edge=lot<.36, desk=lot>.72, out_=false;
    before=desk ? 1. : 0.;
    for (int i=0;i<4 && left>0.;i++) {
      float ground=655.+12.*e.y, t=left;
      if (edge || desk) t=min(left,landing(p,v,ground,edge));
      fly(p,v,t);
      left-=t;
      if (left<=0.) break;
      if (edge && (p.x<monitor.x || p.x>monitor.y)) { edge=false; continue; }
      vec2 hop=chance(id+ivec2(i,5));
      before=1.;
      edge=false;
      desk=true;
      v=vec3(v.x*.5+170.*(hop.x-.5),-v.y*(.16+.2*hop.y),v.z*.5);
      warm*=.86;
      if (v.y>-55.) {
        // It rolls to a stop and goes out.
        float slowed=exp(-6.*left);
        p.x+=v.x*(1.-slowed)/6.;
        v*=slowed*vec3(1.,0.,1.);
        break;
      }
    }
  }
  vec3 white=vec3(1.,.95,.76), yellow=vec3(1.,.76,.34), orange=vec3(1.,.43,.1), ember=vec3(.8,.11,.025);
  heat=warm>.72 ? mix(yellow,white,(warm-.72)/.28) : warm>.42 ? mix(orange,yellow,(warm-.42)/.3) : mix(ember,orange,max(0.,warm-.12)/.3);
  heat*=(1.-smoothstep(.8,1.,age/life))*(.34+2.*warm*warm);
  if (flame) heat=vec3(1.1,1.25,1.5)*pop.y*pow(1.-age/life,2.)*(.55+.9*chance(ivec2(int(time*48.),int(pop.z))).x);
  vec3 eye=lift(p);
  vec2 flow=v.xy-eye.xy*v.z/(focal+eye.z);
  // The shutter stays open for a fiftieth of a second.
  streak=length(flow)/50.;
  vec2 along=normalize(flow+vec2(0.,.01));
  // Never thinner than a pixel. A thinner drop loses light instead.
  float size=flame ? 6.5 : .4+1.05*a.y*a.y*a.y;
  radius=max(size,.62*1600./resolution.x);
  heat*=size/radius;
  vec2 corners[6]=vec2[6](vec2(-1),vec2(1,-1),vec2(1),vec2(-1),vec2(1),vec2(-1,1));
  local=corners[gl_VertexID]*vec2(radius*5.+.5*streak,radius*5.);
  eye.xy+=mat2(along,vec2(-along.y,along.x))*local;
  gl_Position=project(eye);
}`;

const sparkFragment = `#version 300 es
precision highp float;
uniform vec2 resolution;
uniform sampler2D matte;
in vec2 local;
flat in vec3 heat;
flat in float streak;
flat in float radius;
flat in float before;
out vec4 color;
void main() {
  // The monitors and the console hide what flies behind them.
  float hidden=texture(matte,gl_FragCoord.xy/resolution).r*(1.-before);
  vec2 q=vec2(max(0.,abs(local.x)-.5*streak),local.y)/radius;
  float d=dot(q,q);
  // The light of a drop spreads along the way it moved.
  color=vec4(heat*(exp2(-1.6*d)+.1*exp2(-.24*d))*(1.-hidden)*1.6/(1.+.035*streak),0.);
}`;

export function createSparks(gl,compile) {
  const pass=compile(gl,sparkFragment,sparkVertex);
  if (!pass) throw new Error('Spark program unavailable');
  let at;
  return (seconds,matte) => {
    const flying=[...pops.entries()].filter(([,{ at:start }]) => seconds>=start && seconds<start+longest);
    if (!flying.length) return;
    const { program }=pass;
    at??=Object.fromEntries(['time','resolution','pop','matte'].map(name => [name,gl.getUniformLocation(program,name)]));
    gl.useProgram(program);
    gl.uniform1f(at.time,seconds);
    gl.uniform2f(at.resolution,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,matte);
    gl.uniform1i(at.matte,0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
    for (const [number,{ at:start, size }] of flying) {
      gl.uniform3f(at.pop,start,size,number);
      gl.drawArraysInstanced(gl.TRIANGLES,0,6,drops(size));
    }
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ZERO);
  };
}
