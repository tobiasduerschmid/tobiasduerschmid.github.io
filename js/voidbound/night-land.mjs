import { ranges, townLights } from './night-chart.mjs';
import { noiseShader } from './night-noise.mjs';
import { chartShader } from './night-sky.mjs';

const step=8, west=-116, stations=239, nowhere=4000;
const water=ranges.findIndex(range=>range.name==='lake');

// One row for each crest and one for each foot, where a range ends in
// the water. Outside its range a crest lies far below the picture.
function survey() {
  const rows=ranges.flatMap(({from,crest,foot})=>[[from,crest],foot ? [foot.from,foot.line] : [west,[]]]);
  const heights=new Float32Array(stations*rows.length).fill(nowhere);
  rows.forEach(([from,line],row)=>{
    const first=Math.round((from-west)/step);
    line.forEach((y,i)=>{ if (first+i<stations) heights[row*stations+first+i]=y; });
  });
  return heights;
}

const list=values=>`float[${values.length}](${values.map(v=>v.toFixed(1)).join(',')})`;

const landShader = `#version 300 es
precision highp float;
precision highp int;
out vec4 color;
uniform vec2 origin;
uniform vec2 unit;
uniform sampler2D crests;
uniform sampler2D mist;
${noiseShader}
${chartShader}
const int ranges=${ranges.length};
const float trees[ranges]=${list(ranges.map(r=>r.trees))};
const float starts[ranges]=${list(ranges.map(r=>r.foot || r.from<0 ? -999 : r.from))};
const float ends[ranges]=${list(ranges.map(r=>r.foot || r.from+step*r.crest.length>1700 ? 2999 : r.from+step*(r.crest.length-1)))};
const float depths[8]=float[8](0.,5.,12.,22.,36.,56.,84.,130.);

float station(int row,float x) {
  float p=clamp((x-(${west}.))/${step}.,0.,${stations-1.001});
  int i=int(p);
  float a=texelFetch(crests,ivec2(i,row),0).r, b=texelFetch(crests,ivec2(i+1,row),0).r;
  return max(a,b)>3000. ? ${nowhere}. : mix(a,b,fract(p));
}

// The colours of a range follow its crest downhill.
vec3 slopeColour(int range,float x,float below) {
  float c=clamp((x+128.)/32.,0.,59.999);
  int column=int(c), k=0;
  while (k<6 && below>depths[k+1]) k++;
  float v=clamp((below-depths[k])/(depths[k+1]-depths[k]),0.,1.);
  float u=fract(c);
  u=u*u*(3.-2.*u);
  ivec2 at=ivec2(61*(range&1)+column,47+8*(range>>1)+k);
  return mix(mix(chartTexel(at),chartTexel(at+ivec2(1,0)),u),
    mix(chartTexel(at+ivec2(0,1)),chartTexel(at+ivec2(1)),u),v);
}

// Mist, meadows and strokes of wood that the colours along a crest cannot
// hold. The picture has a texel every 2 units, 128 of 255 is nothing.
vec3 beyondAt(vec2 q) {
  vec2 p=(q-vec2(0.,500.))/2.-.5;
  ivec2 i=ivec2(floor(p)), last=textureSize(mist,0)-1;
  vec2 f=fract(p);
  f=f*f*(3.-2.*f);
  vec3 c[4];
  for (int k=0;k<4;k++) {
    ivec2 at=clamp(i+ivec2(k&1,k>>1),ivec2(0),last);
    vec3 v=2.*texelFetch(mist,ivec2(at.x,last.y-at.y),0).rgb-1.;
    c[k]=.25*v*abs(v);
  }
  return mix(mix(c[0],c[1],f.x),mix(c[2],c[3],f.x),f.y);
}
vec3 beyond(vec2 q) {
  if (q.x<2. || q.x>1670. || q.y<502. || q.y>778.) return vec3(0.);
  // Small eddies tear the edge of a bank at sizes below a texel.
  vec2 eddy=vec2(cloudy(q/vec2(29.,6.),6),cloudy(q/vec2(27.,5.)+31.,6));
  vec2 at=q+vec2(6.,1.1)*eddy;
  vec3 here=beyondAt(at);
  vec3 near=.25*(beyondAt(at+vec2(4.,0.))+beyondAt(at-vec2(4.,0.))+beyondAt(at+vec2(0.,2.))+beyondAt(at-vec2(0.,2.)));
  here+=clamp(1.15*(here-near),-.035,.035);
  // A bank has thick and thin places, drawn out by the wind.
  float bank=smoothstep(.01,.07,here.b);
  return mix(1.2,1.55,bank)*here*(1.+bank*(.9*cloudy(q/vec2(47.,4.6)+vec2(.5,.8)*eddy,7)+.42));
}

// Rows of conifers, each in front of the one above it. Returns the light on
// the tree at this point, or -9 where the sky shows between the tips.
float woods(float x,float below,float height,int range) {
  float gap=.36*height, width=.4*height;
  int row=int(floor(below/gap));
  for (int r=row+3;r>=row;r--) {
    if (r<0) break;
    float foot=float(r+1)*gap;
    float shifted=x/width+7.31*float(r);
    int cell=int(floor(shifted));
    for (int i=cell-1;i<=cell+1;i++) {
      vec2 h=chance(ivec2(i,r*31+range*977));
      vec2 g=chance(ivec2(i+5000,r*31+range*977));
      float tall=height*(.62+.75*h.x*h.x);
      float t=(below-foot-.5*gap*(g.x-.5)+tall)/tall;
      if (t<0. || t>1.) continue;
      float side=(shifted-float(i)-.5-.55*(h.y-.5))*width;
      // Boughs hang in tiers. Each is widest at its lower edge.
      float tier=fract(t*5.+g.x);
      float spread=tall*(.03+.21*t)*(.62+.5*tier);
      if (abs(side)>spread) continue;
      return .5*(g.y-.45)+.62*(.55-t)-.34*side/spread-.25*tier;
    }
  }
  return below<gap ? -9. : -.62;
}

vec4 land(vec2 q) {
  vec3 sum=vec3(0.), extra=beyond(q);
  float left=1., wet=0.;
  for (int i=ranges-1;i>=0;i--) {
    float crest=station(2*i,q.x);
    if (crest>3000. || q.y<crest-14.) continue;
    if (i!=${water} && q.y>=station(2*i+1,q.x)) continue;
    float height=trees[i];
    // Rocks and gullies too small for the survey.
    crest+=height>0. ? .8*cloudy(vec2(q.x/11.,float(i)*7.3),5)+.18*height : 0.;
    float below=q.y-crest, light=0.;
    if (height>1.7) {
      if (below<-height) continue;
      // Rows of trees follow the folds of the hill, not a ruled line.
      float fold=below+7.*smoothstep(0.,30.,below)*cloudy(vec2(q.x/29.,below/29.+float(i)),3);
      light=woods(q.x,max(fold,-height),height,i);
      if (light<-8.) continue;
    } else if (below<0.) continue;
    else if (height>0.) light=.9*cloudy(vec2(q.x/4.,below/1.9+float(i)*9.),4);
    float cover=smoothstep(starts[i],starts[i]+46.,q.x)*smoothstep(ends[i],ends[i]-46.,q.x);
    vec3 rgb=slopeColour(i,q.x,max(below,0.));
    rgb=max(rgb+extra*smoothstep(-1.,3.,below),rgb*.3);
    if (height>0.) {
      // Bare mountains show their spurs.
      if (height<1.7) rgb*=1.+.5*(1.-smoothstep(.12,.3,rgb.b))*(1.-2.6*abs(ripple(vec2(q.x/21.+.05*below+.5*ripple(q/19.),below/39.+float(i)*5.))));
      // Gullies run downhill. Haze in front of a slope hides its trees.
      float gully=cloudy(vec2(q.x/31.+.02*below,below/47.+float(i)*3.),5);
      float haze=smoothstep(.14,.36,rgb.b);
      if (height>1.7) {
        // Meadows lie between the woods. A lit edge of trees stands around
        // each, and hedges divide it.
        float open=cloudy(vec2(q.x/34.,q.y/8.)+float(i)*5.3,4);
        float field=smoothstep(.2,.25,open)*smoothstep(3.,9.,below);
        float plot=chance(ivec2(floor(vec2(q.x/9.+.12*q.y,q.y/2.7)))+i*61).x;
        light=mix(light,.8*(plot-.4),field);
        rgb+=(1.-haze)*field*vec3(.007,.017,.017);
        rgb*=1.-.45*(1.-haze)*smoothstep(.15,.2,open)*(1.-smoothstep(.2,.225,open))*smoothstep(3.,9.,below);
        // The tips of a crest take light from the sky.
        rgb+=(1.-.6*haze)*vec3(.012,.029,.045)*smoothstep(1.6*height,-.6*height,below)*(.6+light);
      }
      rgb*=1.+(1.-.86*haze)*((height>1.7 ? 1.5 : .75)*light+.3*gully);
      rgb*=1.+.36*haze*cloudy(vec2(q.x/57.,q.y/15.)+vec2(.4*gully,3.),6);
    } else {
      rgb*=1.+.09*cloudy(vec2(q.x/46.,q.y/1.7),4);
      wet=left*cover;
    }
    sum+=left*cover*rgb;
    left*=1.-cover;
    if (left<.004) break;
  }
  return vec4(sum,1.-left-.25*wet);
}
void main() {
  vec4 sum=vec4(0.);
  for (int y=0;y<2;y++) for (int x=0;x<2;x++)
    sum+=land(origin+unit*(gl_FragCoord.xy+.5*vec2(x,y)-.25));
  color=.25*sum;
  color.rgb+=dither(gl_FragCoord.xy)*color.a;
}`;

// A window is a point with a little lit mist around it. In the water below
// the far shore each lamp draws a long, faint streak.
const lampVertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 lamp;
layout(location=1) in float streak;
out vec2 offset;
out vec2 place;
flat out vec4 light;
uniform vec2 origin;
uniform vec2 unit;
uniform vec2 size;
uniform vec2 lens;
uniform bool mirrored;
void main() {
  vec3 tint=lamp.w<.5 ? mix(vec3(1.,.87,.68),vec3(1.,.6,.24),2.*lamp.w) : mix(vec3(1.,.6,.24),vec3(1.,.28,.1),2.*lamp.w-1.);
  light=vec4(1.15*lamp.z*min(1.,pow(.484/unit.x,1.15))*tint,streak);
  vec2 corner=2.*vec2(gl_VertexID&1,gl_VertexID>>1)-1.;
  vec2 reach=streak>0. ? vec2(2.4,streak)/unit : vec2(lens.y>0. ? lens.y+1. : max(4.*lens.x,11./unit.x));
  offset=reach*corner;
  if (streak>0.) offset.y+=reach.y;
  vec2 at=(lamp.xy-origin)/unit+offset;
  place=lamp.xy+offset*unit;
  gl_Position=vec4(2.*at/size-1.,mirrored==(streak>0.) ? 0. : 2.,1.);
}`;

const lampFragment = `#version 300 es
precision highp float;
precision highp int;
in vec2 offset;
in vec2 place;
flat in vec4 light;
out vec4 color;
uniform vec2 unit;
uniform vec2 lens;
${noiseShader}
void main() {
  float r=length(offset), shape=0., point=0., glow=0.;
  if (light.w>0.) {
    float down=offset.y*unit.y/light.w;
    float broken=.55+.8*cloudy(vec2(place.x/3.,place.y/.9),3);
    shape=1.6*exp2(-pow(offset.x*unit.x/1.8,2.))*broken*broken*smoothstep(0.,.06,down)*(1.-smoothstep(.1,2.,down));
  } else if (lens.y>0.) shape=.6*smoothstep(lens.y+.7,lens.y-.7,r);
  else {
    float mist=length(offset*unit);
    point=exp2(-r*r/(lens.x*lens.x));
    glow=.04*exp2(-mist*mist/17.);
  }
  // Lit mist takes the warm colour of the whole street.
  color=vec4(light.rgb*(max(0.,shape)+point)+light.r*vec3(1.,.47,.12)*glow,0.);
}`;

const roads=[[[232,650],[262,657],[300,664],[338,668]],[[430,602],[470,611],[520,622],[548,631]],
  [[452,663],[486,655],[522,646],[560,637]]];

// The chart measures the light of a whole row of houses as one spot. Give
// each house its own window along the street, in its own strength and
// colour. A few farms lie between the towns.
function lamps() {
  const lights=[];
  const turn=(k,i)=>(k*.618034+i*.381966+.5*((k*7+i*3)%5)/5)%1;
  const colour=(warmth,chance)=>chance>.94 ? .95 : Math.min(.75,Math.max(0,.55*warmth+.75*(chance-.32)));
  townLights.forEach(([x,y,power,warmth],k)=>{
    const houses=Math.min(7,Math.max(1,Math.round(power/1.15)));
    for (let i=0;i<houses;i++) {
      const own=turn(k,i), along=houses>1 ? (i/(houses-1)-.5)*3.6 : 0;
      const strength=(.34+.66*power/houses)*(.3+1.8*own*own);
      lights.push([x+along,y+1.7*(own-.5)*(houses>1),Math.min(2.2,strength),colour(warmth,turn(k+3,2*i)),0]);
    }
    if (k%2===0) {
      const off=turn(k,1), away=turn(k,3);
      const farm=[x+(off-.5)*190,y+(away-.5)*30];
      if (farm[0]>140 && farm[1]>588) lights.push([...farm,.4+.7*off*away,colour(.1,turn(k,4)),0]);
    }
    if (x>330 && x<450 && y>655 && y<680) lights.push([x,y+4,.6+.9*turn(k,1),.45+.2*warmth,12+30*turn(k,2)]);
    if (x>535 && x<592 && y>705 && y<729) lights.push([x,y+4,.3+.7*turn(k,1),.45+.2*warmth,9+12*turn(k,2)]);
  });
  // Lamps along the roads from town to town.
  for (const road of roads) for (let s=1;s<road.length;s++) {
    const [x0,y0]=road[s-1], [x1,y1]=road[s];
    const count=Math.round(Math.hypot(x1-x0,3*(y1-y0))/5.5);
    for (let i=0;i<count;i++) {
      const t=i/count, own=turn(lights.length,s);
      lights.push([x0+(x1-x0)*t,y0+(y1-y0)*t+.8*Math.sin(9*t+s),.16+.3*own,.42+.2*own,0]);
    }
  }
  return lights;
}

export function landPainter(gl,compile) {
  const background=compile(gl,landShader), points=compile(gl,lampFragment,lampVertex);
  const crests=gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D,crests);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,stations,2*ranges.length,0,gl.RED,gl.FLOAT,survey());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  const lights=lamps();
  const vao=gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(lights.flat()),gl.STATIC_DRAW);
  for (const [i,size,at] of [[0,4,0],[1,1,16]]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,size,gl.FLOAT,false,20,at);
    gl.vertexAttribDivisor(i,1);
  }
  gl.bindVertexArray(null);
  return {
    background,
    bind(textures) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D,textures.get('mist'));
      gl.uniform1i(gl.getUniformLocation(background.program,'mist'),2);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D,crests);
      gl.uniform1i(gl.getUniformLocation(background.program,'crests'),1);
    },
    details(plate) {
      plate.aim(points);
      gl.uniform2f(gl.getUniformLocation(points.program,'lens'),1.2,plate.blur ?? 0);
      gl.bindVertexArray(vao);
      gl.enable(gl.BLEND);
      // Water is the only surface that is not quite opaque in this picture,
      // so the streaks stop at the shore. The gap in its alpha is a quarter,
      // which their brightness makes up for.
      gl.uniform1i(gl.getUniformLocation(points.program,'mirrored'),1);
      gl.blendFunc(gl.ONE_MINUS_DST_ALPHA,gl.ONE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,lights.length);
      gl.uniform1i(gl.getUniformLocation(points.program,'mirrored'),0);
      gl.blendFunc(gl.ONE,gl.ONE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,lights.length);
      gl.blendFunc(gl.ONE,gl.ZERO);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    },
  };
}
