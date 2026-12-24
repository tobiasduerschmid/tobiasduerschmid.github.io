import { rescueSun } from './scene-sun.mjs';
import { buoyFrame, podFrame } from './rescue-motion.mjs';
import { rescueDeck, rescuePod, surveyBuoy } from './rescue-geometry.mjs';
import { rescueEffects } from './rescue-effects.mjs';

// Project both the two lane runway and the cabins with the same off-centre
// camera. The buoy uses a screen-centred lens through the glass.
const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in float kind;
uniform mat3 basis;
uniform vec3 origin;
uniform float phase;
out vec3 world;
out vec3 local;
flat out float material;

void main() {
  material = kind;
  local = position;
  world = basis*position + origin;
  if (phase >= 2.) {
    float w = -world.z/910.;
    gl_Position = vec4(world.xy/vec2(800.,450.),w-.8,w);
  } else {
    float w = -world.z/760.;
    vec2 ndc = (world.xy+vec2(232.,-111.))/vec2(800.,450.) + vec2(-.56,.4)*w;
    gl_Position = vec4(ndc,w-.22,w);
  }
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 world;
in vec3 local;
flat in float material;
uniform float phase;
uniform float time;
uniform vec2 resolution;
uniform sampler2D glass;
uniform sampler2D plate;
uniform sampler2D plating;
uniform sampler2D alloy;
uniform sampler2D frame;
uniform vec4 vehicles[2];
uniform vec4 power[2];
uniform int pod;
out vec4 color;

float pool(vec2 p) {return exp2(-dot(p,p));}

${rescueSun}
// Convert the sky into the off-axis deck camera. A source below the
// vanishing line cannot cast a cabin shadow onto the top of the runway.
vec3 deckLighting(vec3 rgb, float cue, vec3 sunset) {
  float lane = min(abs(world.x),min(abs(world.x+116.),abs(world.x-131.)));
  float lamp = (fract((world.z+252.)/29.9+.5)-.5)*29.9;
  rgb += vec3(.32,.105,.019)*cue*pool(vec2(lane/6.,lamp/9.));
  for(int i=0;i<2;i++) {
    vec3 delta = vehicles[i].xyz-world;
    vec2 coverage = delta.xz/vec2(34.,58.);
    float occlusion = pool(coverage)*(.9-.013*delta.y);
    vec2 shadow = (delta.xz - delta.y*sunset.xz/max(.001,sunset.y))/vec2(33.,52.);
    rgb *= 1.-clamp(occlusion+.53*pool(shadow)*smoothstep(0.,.06,sunset.y),.0,.89);
    vec2 jet = vec2(abs(delta.x)-12.5,delta.z+71.);
    vec2 stop = vec2(abs(delta.x)-23.,delta.z-45.);
    float exhaust = pool(jet/vec2(19.,31.))*power[i].x;
    float braking = pool(stop/vec2(15.,26.))*power[i].y;
    vec2 hover = (abs(delta.xz)-vec2(22.,23.))/vec2(9.,11.);
    rgb += vec3(.08,.67,1.)*(.64*exhaust+.4*braking+.81*pool(hover)*power[i].z);
    rgb += vec3(.09,1.,.64)*vehicles[i].w*.38*pool((delta.xz+vec2(0.,31.))/vec2(26.,11.));
  }
  return rgb;
}

void main() {
  bool survey = phase >= 2.;
  vec2 uv = gl_FragCoord.xy/resolution;
  if (survey && texture(glass,uv).a < .95) discard;
  vec3 camera = survey ? vec3(0.) : vec3(-232.,111.,0.);
  vec3 view = normalize(camera-world);
  vec3 n = normalize(cross(dFdx(world),dFdy(world)));
  if (dot(n,view)<0.) n=-n;
  vec3 side = abs(normalize(cross(dFdx(local),dFdy(local))));
  vec2 st = side.x>.63 ? local.zy : side.y>.63 ? local.xz : local.xy;
  // The runway is laid with large plates. Small ones line up like planks.
  bool runway = material==11.;
  vec2 uvHull = st/(runway ? 260. : 75.)+.35;
  vec3 panel = texture(plating,uvHull,-.42).rgb;
  vec3 pipe = texture(frame,st/88.,-.46).rgb;
  float seam = texture(alloy,st/82.).r;
  vec3 body = pipe*.61+vec3(.043,.049,.068);
  float polish = .52;
  vec3 emission = vec3(0.);
  float cue=phase==0. ? .45+.55*pow(.5+.5*cos(.079*world.z+time*3.6),5.) : 1.;
  if (material == 1.) {
    body = panel*1.14;
    polish=.25;
  } else if (material == 2.) {
    body = vec3(.96,.34,.08)*(.58+.66*seam);
  } else if (material == 3.) {
    body=vec3(.017,.052,.081);
    polish=.9;
    emission=vec3(.05,.31,.53)*step(.94,fract(st.y*.27));
  } else if (material == 4.) {
    body=pipe*.14;
    polish=.15;
  } else if (material == 5.) {
    body=panel*.59;
    polish=1.2;
  } else if(material == 6. || material == 7.) {
    emission = cue*(material==6. ? vec3(1.44,.63,.11) : vec3(.71,1.,1.));
  } else if (material >=8. && material <=10.) {
    body *= .42;
    float on = material==8. ? power[pod].x : power[pod].y;
    emission = material == 10. ? vec3(.03,1.,.54)*vehicles[pod].w : vec3(.58,1.21,1.54)*on;
  } else if (material == 11.) {
    float gap = smoothstep(.465,.5,abs(fract(world.z/35.+.32)-.5));
    // Skids and hot jets have darkened the middle of each lane.
    float lane = min(abs(world.x+57.),abs(world.x-57.));
    float scorched = (1.-smoothstep(6.,34.,lane+22.*seam))*(.6+.8*seam);
    body = (.055+.29*panel*seam/.6+vec3(.0,.012,.036))*(1.-gap*.78)*(1.-.5*scorched);
  } else if (material == 12.) {
    float stripe = (st.y+.94*st.x)*.17;
    float width = max(.02,fwidth(stripe));
    float edge = abs(fract(stripe-.27)-.5);
    float paint = 1.-smoothstep(.23-.5*width,.23+.5*width,edge);
    body = mix(vec3(.051),vec3(.93,.49,.095),mix(paint,.46,smoothstep(.35,1.,width)));
  } else if (material == 13.) {
    // The cells share a glass cover. Filter out their fine silver contacts
    // as the camera recedes to avoid thin lines shimmering on small displays.
    vec2 cells = st/vec2(10.,11.);
    vec2 d = .5-abs(fract(cells)-.5);
    vec2 width = max(fwidth(cells),vec2(.01));
    vec2 gap = smoothstep(.022-.5*width,.022+.5*width,d);
    float contact = (1.-gap.x*gap.y)*(1.-smoothstep(.25,.75,max(width.x,width.y)));
    float gloss = .5+.45*sin(.012*st.x+.005*st.y+.43*time);
    body = vec3(.019,.055,.126)+vec3(.18,.17,.19)*contact;
    emission = vec3(.045,.098,.161)*gloss*(.7+.5*seam)+contact*vec3(.11,.13,.17);
    polish = 1.1;
  } else if (material == 15.) {
    // White paint on spun metal: rings from the spinning, and a little dust.
    float r = length(local.xy);
    float ring = .5+.5*sin(r*3.1)*(1.-smoothstep(.2,.9,fwidth(r*3.1)));
    float dust = texture(alloy,st/310.+.2,1.5).r;
    body = vec3(.66,.67,.68)*(.62+.6*dust)*(.95+.1*ring);
    // The hollow turns its left half to the low sun.
    body *= (1.-.34*local.x/61.)*mix(vec3(1.),vec3(1.12,.98,.88),smoothstep(20.,-61.,local.x));
    polish = .3;
  } else if (material == 14.) {
    body = vec3(.85,.34,.038)*(.22+.86*texture(alloy,st/11.).r);
    polish = .88;
  }

  vec3 sun = normalize(survey ? vec3(planetSun(1.,time)-vec2(800.,450.),-910.) :
                                vec3(planetSun(3.,time)-vec2(352.,630.),-760.));
  float facing = clamp(dot(n,view),0.,1.);
  float fresnel = pow(1.-facing,3.);
  float height = material==1. || runway ? panel.r : material==15. ? 0. : pipe.r;
  vec3 dx=dFdx(world),dy=dFdy(world);
  vec3 a=cross(dy,n), b=cross(n,dx);
  float det=dot(dx,a);
  vec3 slope=dFdx(height)*a+dFdy(height)*b;
  vec3 normal=normalize(n-.29*sign(det)*slope/max(.003,abs(det)));
  float ndl=max(0.,dot(normal,sun));
  vec3 reflection=reflect(-view,normal);
  vec3 env = textureLod(plate,.5+.46*reflection.xy,3.8).rgb;
  float specular = pow(max(0.,dot(normal,normalize(sun+view))),34.);
  vec3 sunColor = survey ? vec3(1.,.35,.13) : vec3(1.71,.81,.39);
  vec3 fill = survey ? vec3(.46,.495,.635) : vec3(.21,.27,.44);
  fill += vec3(.15,.37,.43)*max(0.,-normal.y);
  if (!survey) {
    float door = smoothstep(300.,780.,-world.z);
    fill += vec3(.74,.325,.082)*door*max(.1,-normal.z-.34*normal.x);
    fill += vec3(.034,.26,.33)*max(0.,-normal.y);
    // The low sun draws a broken reflection across the machined runway.
    // Keep the strips in shadow cool where the aurora meets the planet.
    float glint = pow(clamp(dot(reflection,sun),0.,1.),26.);
    float limb = (reflection.y+.28)*6.;
    env = env*.27+vec3(.04,.43,.69)/(1.+limb*limb);
    env += sunColor*glint*(.23+.61*seam);
  }
  vec3 rgb = body*(fill+1.05*sunColor*ndl);
  float shine = material==11. ? .38 : 1.32;
  rgb += polish*(env*(.08+.64*fresnel) + sunColor*(.32*fresnel*ndl+shine*specular));
  if (phase==0.) rgb=deckLighting(rgb,cue,sun);
  if (phase==1.) {
    vec2 delta=vec2(abs(local.x)-12.5,local.y+3.1);
    rgb+=vec3(.07,.55,.92)*power[pod].x*pool(delta/13.)*smoothstep(40.,59.,local.z);
    rgb+=vec3(.096,.42,.68)*power[pod].w*exp(-.14*abs(abs(local.z)-22.));
  }
  if (survey) {
    float edge = max(0.,normal.x*.85+normal.y*.27);
    rgb += vec3(.93,.36,.12)*edge*edge*(.32+.7*fresnel);
    rgb *= .89;
  }
  color = vec4(min(rgb,vec3(.73))+.28*(1.-exp(-max(vec3(0.),rgb-.73)*3.6))+emission,1.);
}`;

function geometry(gl, vertices) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  for (const [slot, size, offset] of [[0, 3, 0], [1, 1, 12]]) {
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 16, offset);
  }
  gl.bindVertexArray(null);
  const count = vertices.length/4;
  return () => {
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES,0,count);
  };
}

export function createRescue(gl, compile) {
  const pass = compile(gl,fragment,vertex);
  if (!pass) throw new Error('Rescue geometry program unavailable');
  const light = rescueEffects(gl,compile);
  const deck = geometry(gl,rescueDeck());
  const cabin = geometry(gl,rescuePod());
  const survey = geometry(gl,surveyBuoy());
  const u = pass.uniforms;
  const location = name => gl.getUniformLocation(pass.program,name);
  const basis = location('basis'), origin = location('origin'), pod = location('pod');
  const vehicles = location('vehicles[0]'), power = location('power[0]');
  function bind(texture,unit,uniform) {
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.uniform1i(uniform,unit);
  }

  return (scene, seconds, textures) => {
    const docking = scene === 'rescue';
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(pass.program);
    gl.uniform1f(u.time,seconds);
    gl.uniform2f(u.resolution,gl.drawingBufferWidth,gl.drawingBufferHeight);
    bind(textures.get(docking?'rescue':'bridge'),0,u.plate);
    bind(textures.get('alloy'),1,u.alloy);
    bind(textures.get('machinery'),2,u.frame);
    bind(textures.get('hull'),3,u.plating);
    bind(textures.get(docking?'rescue':'glass'),4,u.glass);
    const pods = docking ? [podFrame(-1,seconds),podFrame(1,seconds)] : [];
    if (docking) {
      gl.uniform4fv(vehicles,pods.flatMap(p=>[...p.origin,p.secured]));
      gl.uniform4fv(power,pods.flatMap(p=>[p.drive,p.brake,p.lift,p.trim]));
      gl.uniform1f(u.phase,0);
      gl.uniform3f(origin,0,0,0);
      gl.uniformMatrix3fv(basis,false,[1,0,0,0,1,0,0,0,1]);
      deck();
      gl.uniform1f(u.phase,1);
      pods.forEach((pose,i)=>{
        gl.uniform1i(pod,i);
        gl.uniform3fv(origin,pose.origin);
        gl.uniformMatrix3fv(basis,false,pose.basis);
        cabin();
      });
      light(pods,seconds);
    } else {
      gl.uniform1f(u.phase,2);
      const buoy = buoyFrame(seconds);
      gl.uniform3fv(origin,buoy.origin);
      gl.uniformMatrix3fv(basis,false,buoy.basis);
      survey();
      light(pods,seconds,buoy);
    }
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER,null);
    gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE0);
  };
}
