import { ranges, townLights } from './night-chart.mjs';
import { noiseShader } from './night-noise.mjs';
import { bindDetail, chartTexel, detailReader } from './chart-reader.mjs';
import { pointsOfLight } from './points-of-light.mjs';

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
uniform highp sampler2D crests;
${noiseShader}
${chartTexel}
${detailReader}
const int ranges=${ranges.length};
const float trees[ranges]=${list(ranges.map(r=>r.trees))};
const float starts[ranges]=${list(ranges.map(r=>r.foot || r.from<0 ? -999 : r.from))};
const float ends[ranges]=${list(ranges.map(r=>r.foot || r.from+step*r.crest.length>1700 ? 2999 : r.from+step*(r.crest.length-1)))};
// Only haze lies behind the end of the spine, so it can fade out slowly. Behind
// the farthest range is the evening glow, which must not shine through.
const float fades[ranges]=${list(ranges.map(r=>r.name==='spine' ? 130 : 46))};
// Where a range ends in the water its trees get smaller and its shore low.
const vec2 shores[ranges]=vec2[ranges](${ranges.map(({foot})=>foot ? `vec2(${foot.from}.,${foot.from+step*(foot.line.length-1)}.)` : 'vec2(-9999.,9999.)').join(',')});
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

// Adds what the smooth colours of a slope miss. All mist has one colour.
vec3 withMist(vec3 rgb,vec2 q,float amount,out float bank) {
  bank=smoothstep(.012,.075,amount);
  // The wind draws a bank out into long, soft wisps.
  float wisps=cloudy(q/vec2(71.,8.)+vec2(0.,.7*cloudy(q/vec2(90.,40.),3)),5);
  float thick=max(amount,0.)*(1.15+bank*(.6+.75*wisps));
  float lit=dot(rgb,vec3(.2126,.7152,.0722));
  // The columns of the chart are wide and flatten the bright banks in the east.
  rgb*=1.+vec3(.42,.26,.18)*smoothstep(.2,.45,rgb.b)*smoothstep(700.,800.,q.x);
  return rgb*max(.4,1.+min(amount,0.)/max(lit,.02))+thick*vec3(.82,1.05,1.26);
}
// The bank between the hills in the east lies over all far ranges as one body.
// Its thick parts are pale, its thin ones blue. W is how much of it hides them.
vec4 bankOver(vec2 q) {
  if (q.x<660. || q.y<486. || q.y>640.) return vec4(0.);
  vec2 eddy=vec2(cloudy(q/vec2(41.,9.),5),cloudy(q/vec2(37.,8.)+31.,5));
  vec2 at=q+vec2(8.,1.4)*eddy;
  float wisps=cloudy(q/vec2(71.,8.)+vec2(0.,.7*cloudy(q/vec2(90.,40.),3)),5);
  float light=farLight(at)*(1.1+.34*wisps);
  float pale=smoothstep(.14,.38,light);
  float dense=smoothstep(.09,.2,light)*smoothstep(660.,780.,q.x)*(1.-smoothstep(612.,640.,q.y));
  return vec4(light*vec3(mix(.3,.6,pale),1.01,mix(1.74,1.46,pale)),dense);
}

float beyond(vec2 q) {
  if (q.y<500.) return 0.;
  vec2 eddy=vec2(cloudy(q/vec2(41.,9.),5),cloudy(q/vec2(37.,8.)+31.,5));
  return drawn(q+vec2(7.,1.)*eddy);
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
  float extra=beyond(q);
  vec4 body=bankOver(q);
  vec3 sum=vec3(0.);
  float left=1., wet=0.;
  for (int i=ranges-1;i>=0;i--) {
    float crest=station(2*i,q.x);
    if (crest>3000. || q.y<crest-14.) continue;
    float shore=smoothstep(shores[i].x,shores[i].x+22.,q.x)*smoothstep(shores[i].y,shores[i].y-22.,q.x);
    if (i!=${water} && q.y>=station(2*i+1,q.x)+1.1*shore*cloudy(vec2(q.x/9.,float(i)),4)) continue;
    if (shore<.08) continue;
    float height=trees[i]*max(.05,shore);
    bool wooded=trees[i]>1.7;
    // Rocks and gullies too small for the survey. A spit runs out to its foot.
    crest+=height>0. ? (wooded ? .8 : 1.7)*cloudy(vec2(q.x/11.,float(i)*7.3),6)+.18*height : 0.;
    if (shore<1.) crest=mix(station(2*i+1,q.x),crest,shore);
    float below=q.y-crest, light=0.;
    if (wooded) {
      if (below<-height) continue;
      // Rows of trees follow the folds of the hill, not a ruled line.
      float fold=below+7.*smoothstep(0.,30.,below)*cloudy(vec2(q.x/29.,below/29.+float(i)),3);
      light=woods(q.x,max(fold,-height),height,i);
      if (light<-8.) continue;
    } else if (below<0.) continue;
    else if (height>0.) light=.9*cloudy(vec2(q.x/4.,below/1.9+float(i)*9.),4);
    float cover=smoothstep(starts[i],starts[i]+46.,q.x)*smoothstep(ends[i],ends[i]-fades[i],q.x);
    vec3 rgb=slopeColour(i,q.x,max(below,0.));
    float bank;
    rgb=withMist(rgb,q,extra*smoothstep(-1.,3.,below)*(wooded ? 1. : 1.-body.w),bank);
    if (height>0.) {
      // Bare mountains show their spurs.
      if (!wooded) rgb*=1.+.6*(1.-smoothstep(.12,.3,rgb.b))*(1.-2.8*abs(ripple(vec2(q.x/33.+.05*below+.5*ripple(q/19.),below/39.+float(i)*5.))));
      // Gullies run downhill. Haze in front of a slope hides its trees.
      float gully=cloudy(vec2(q.x/31.+.02*below,below/47.+float(i)*3.),5);
      float haze=max(smoothstep(.14,.36,rgb.b),.9*bank);
      if (wooded) {
        // The tips of a crest take light from the sky.
        rgb+=(1.-.6*haze)*vec3(.012,.029,.045)*smoothstep(1.6*height,-.6*height,below)*(.6+light);
      }
      rgb*=1.+(1.-.86*haze)*((wooded ? .95 : .45)*light+.3*gully);
      if (!wooded) {
        // The evening glow reaches only the west. Farther east its red would
        // show as brown spots in the mist.
        rgb.r=mix(rgb.r,min(rgb.r,.4*rgb.b),smoothstep(800.,950.,q.x));
        rgb=mix(rgb,body.rgb,body.w);
      }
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
  // On a small film the lamps of a street share pixels. Keep their sum golden.
  float shared=clamp(unit.x/.484-1.,0.,1.);
  tint*=mix(vec3(1.),vec3(1.,.82,.55),shared);
  if (streak>0.) tint*=vec3(1.,.72,.42);
  light=vec4(1.15*lamp.z*min(1.,pow(.484/unit.x,1.3))*tint,streak);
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
    float broken=.75+.55*cloudy(vec2(place.x/7.,place.y/1.6),3);
    shape=.9*exp2(-pow(offset.x*unit.x/1.9,2.))*broken*smoothstep(0.,.05,down)*(1.-smoothstep(.1,2.,down));
  } else if (lens.y>0.) shape=.3*smoothstep(lens.y+.7,lens.y-.7,r);
  else {
    float mist=length(offset*unit);
    point=exp2(-r*r/(lens.x*lens.x));
    glow=.036*exp2(-mist*mist/17.);
  }
  // Lit mist takes the warm colour of the whole street.
  color=vec4((lens.y>0. ? light.rgb*vec3(1.,.8,.55) : light.rgb)*(max(0.,shape)+point)+light.r*vec3(1.,.47,.12)*glow,0.);
}`;

const roads=[[[232,650],[262,657],[300,664],[338,668]],[[430,602],[470,611],[520,622],[548,631]],
  [[452,663],[486,655],[522,646],[560,637]]];

const northShore=(x,y)=>x>330 && x<450 && y>655 && y<680;
const southShore=(x,y)=>x>535 && x<592 && y>705 && y<729;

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
    // Only the strong lamps on a shore reach across the water.
    if (power<5.5) return;
    if (northShore(x,y)) lights.push([x,y+4,.7+.6*turn(k,1),.45+.2*warmth,20+30*turn(k,2)]);
    if (southShore(x,y)) lights.push([x,y+4,.5+.5*turn(k,1),.45+.2*warmth,10+12*turn(k,2)]);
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
  const lights=pointsOfLight(gl,new Float32Array(lamps().flat()));
  return {
    background,
    bind(textures) {
      bindDetail(gl,background,textures);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D,crests);
      gl.uniform1i(gl.getUniformLocation(background.program,'crests'),1);
    },
    details(plate) {
      plate.aim(points);
      gl.uniform2f(gl.getUniformLocation(points.program,'lens'),1.2,plate.blur ?? 0);
      const mirrored=gl.getUniformLocation(points.program,'mirrored');
      // Water is the only surface that is not quite opaque in this picture,
      // so the streaks stop at the shore. The gap in its alpha is a quarter,
      // which their brightness makes up for.
      gl.uniform1i(mirrored,1);
      gl.blendFunc(gl.ONE_MINUS_DST_ALPHA,gl.ONE);
      lights.draw();
      gl.uniform1i(mirrored,0);
      gl.blendFunc(gl.ONE,gl.ONE);
      lights.draw();
      gl.blendFunc(gl.ONE,gl.ZERO);
    },
  };
}
