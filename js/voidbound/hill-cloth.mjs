import { createPlate, plateShader } from './hill-plate.mjs';
import { strokePainter } from './hill-relief.mjs';
import { foldPicture, foldShader } from './hill-folds.mjs';
import { clothLightShader, lightPicture } from './hill-cloth-light.mjs';
import { netOver } from './hill-head.mjs';
import { setStance, stanceShader } from './hill-stance.mjs';
import { nightCamera } from './discovery.mjs';
import { pushAt } from './hill-wind.mjs';
import { setAir } from './night-air.mjs';
import { noiseShader } from './night-noise.mjs';
import { lampLight } from './night-materials.mjs';

// Cloth keeps its folds while she stands. They are painted once: the way
// each point faces, the light of the lamp and the open sky on it, and its
// colour. A frame then only has to let the lamp flicker.

const step = 6;
// NAME(y) gives middle, half width, depth and bulge of a limb at a height.
export function limbShader(name, stations, [,top,,height]) {
  const count = Math.ceil(height/step)+2;
  const rows = Array.from({ length:count },(_,k) => {
    const y = top+step*(k-1);
    let i = stations.findIndex(([at]) => at > y);
    if (i < 0) i = stations.length-1;
    i = Math.max(1,i);
    const [a,b] = [stations[i-1],stations[i]], t = Math.max(0,Math.min(1,(y-a[0])/(b[0]-a[0])));
    const [,l,r,z,d] = a.map((v,c) => v+(b[c]-v)*t);
    return `vec4(${[(l+r)/2,(r-l)/2,z,d].map(v => v.toFixed(2)).join(',')})`;
  });
  return `
const vec4 ${name}Rows[${count}]=vec4[${count}](${rows.join(',')});
vec4 ${name}(float y) {
  float u=clamp((y-${(top-step).toFixed(1)})/${step}.,1.,${count-2.001});
  int i=int(u);
  float t=u-float(i);
  vec4 p=${name}Rows[i-1], q=${name}Rows[i], r=${name}Rows[i+1], s=${name}Rows[min(i+2,${count-1})];
  return (p+4.*q+r+t*(3.*(r-p)+t*(3.*(p-2.*q+r)+t*(s-p+3.*(q-r)))))/6.;
}`;
}

const formTools = `
float sq(float x) { return x*x; }
float bulge(vec4 limb,float x) {
  float d=abs(x-limb.x)/limb.y;
  return limb.z+limb.w*(sqrt(max(.002,1.-min(1.,d*d)))-2.5*max(0.,d-1.));
}
// The higher of two surfaces, rounded where they meet.
float over(float a,float b,float soft) {
  float h=max(0.,soft-abs(a-b))/soft;
  return max(a,b)+.25*h*h*soft;
}
float chanceAt(vec2 p) { p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.y*17.); }
float grainy(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(chanceAt(i),chanceAt(i+vec2(1.,0.)),f.x),mix(chanceAt(i+vec2(0.,1.)),chanceAt(i+1.),f.x),f.y);
}`;

const fullVertex = box => `#version 300 es
out vec2 q;
${plateShader(box)}
void main() {
  vec2 uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  q=onPlate(uv);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;

const crumple = `
${noiseShader}
// The unrest of any worn cloth.
float worn(vec2 q) { return .022*ripple(q/6.7)+.016*ripple(q/3.3+7.)+.014*ripple(q/1.7+3.); }`;

// The limbs, the painter's folds on them and every stroke of ours, together
// as height and slope.
const formFragment = (box, body, folds) => `#version 300 es
precision highp float;
precision highp int;
in vec2 q;
out vec4 form;
uniform sampler2D strokes;
${plateShader(box)}
${formTools}
${body}
${foldShader(folds)}
${crumple}
float surface(vec2 q) { return body(q)+worn(q); }
void main() {
  const float e=.22;
  vec4 stroke=texture(strokes,plateUV(q));
  vec2 slope=vec2(surface(q+vec2(e,0.))-surface(q-vec2(e,0.)),surface(q+vec2(0.,e))-surface(q-vec2(0.,e)))/(2.*e);
  form=vec4(surface(q),slope,stroke.w)+vec4(foldAt(q).xyz+stroke.xyz,0.);
}`;

const paintFragment = (box, { body,colour,folds,light,rim }) => `#version 300 es
precision highp float;
precision highp int;
const float rimWide=${rim.wide.toFixed(2)}, rimBright=${rim.bright.toFixed(2)};
in vec2 q;
layout(location=0) out vec4 facing;
layout(location=1) out vec4 cloth;
uniform sampler2D form;
uniform sampler2D outline;
${plateShader(box)}
${formTools}
${body}
${foldShader(folds)}
${clothLightShader(light)}
${nightCamera}
${lampLight}
${colour}
float heightAt(vec2 p) { return texture(form,plateUV(p)).x; }
float maskAt(vec2 p) { return texture(outline,plateUV(p)).a; }
const vec2 toLamp=normalize(vec2(-.93,.37));
void main() {
  vec4 here=texture(form,plateUV(q));
  // The edge runs out over two texels, or it would show steps beside the
  // soft hair.
  vec2 t=.5*vec2(dFdx(q.x),dFdy(q.y));
  float cover=.25*(maskAt(q+t)+maskAt(q-t)+maskAt(q+vec2(t.x,-t.y))+maskAt(q+vec2(-t.x,t.y)));
  // The light goes on beyond the outline. A pixel on the edge would mix in
  // darkness otherwise.
  // How high the cloth around stands above this point, in twelve directions.
  // The sky lights it from above and from both sides.
  float open=0., all=0., turn=.52*chanceAt(q*7.3);
  for (int i=0;i<12;i++) {
    float a=.5236*float(i)+turn, wall=0.;
    vec2 way=vec2(cos(a),sin(a));
    for (float r=.7;r<26.;r*=1.75) wall=max(wall,(heightAt(q+way*r)-here.x)/r-.04);
    float share=.35+.65*max(0.,-way.y);
    open+=share*(1.-.86*wall/sqrt(1.+wall*wall));
    all+=share;
  }
  open/=all;
  // The lamp is as wide as its glass and the grass glows around it, so a
  // fold throws a soft shadow. What stands farther off, like her back before
  // her right arm, takes the light away altogether.
  float lit=0.;
  for (int k=0;k<5;k++) {
    vec2 way=normalize(toLamp+(float(k)-2.)*.11*vec2(-toLamp.y,toLamp.x));
    float fold=-1., body=-1., start=.7+.25*chanceAt(q*5.1+float(k));
    for (float r=start;r<80.;r*=1.26) {
      float wall=(heightAt(q+way*r)-here.x)/r;
      if (r<9.) fold=max(fold,wall); else body=max(body,wall);
    }
    lit+=.2*(1.-.62*smoothstep(-.05,.5,fold-.08))*(1.-.94*smoothstep(.02,.34,body-.09));
  }
  lit*=reach(q);
  vec3 tone=vec3(0.);
  // Every edge of cloth is a little round.
  const float r=1.15;
  vec2 rim=vec2(maskAt(q+vec2(r,0.))-maskAt(q-vec2(r,0.)),maskAt(q+vec2(0.,r))-maskAt(q-vec2(0.,r)));
  vec2 slope=here.yz+.55*rim;
  // The bright side of the sky stands low on her right. What faces it across
  // her own body gets nothing.
  float across=-1.;
  for (float r=1.;r<70.;r*=1.4) across=max(across,(heightAt(q+vec2(.95,-.3)*r)-here.x)/r);
  open*=1.-.8*smoothstep(.02,.4,-slope.x)*smoothstep(-.05,.18,across);
  // Where only the sky lights her, each fold is as bright as the painter saw
  // it. The sky stands on the same side as his lamp.
  float seen=foldAt(q).w;
  // The painter's dark already holds part of what a hollow loses.
  open=sqrt(open);
  dress(q,here.w,tone,slope,open,lit);
  // Cloth is never one colour. It is paler where it is rubbed, on every edge
  // and crest.
  float crest=0.;
  for (int i=0;i<8;i++) crest+=here.x-heightAt(q+1.3*vec2(cos(.785*float(i)),sin(.785*float(i))));
  crest=clamp(crest*.55,-1.,1.);
  tone*=1.+.30*max(0.,crest)-.30*max(0.,-crest);
  tone=mix(tone,vec3(dot(tone,vec3(.4,.4,.2)))*1.25,.22*max(0.,crest));
  // Threads of 3.5 mm, uneven like all that is woven. Where the plate is too
  // coarse for them there are none, so nothing shimmers.
  float fine=1.-smoothstep(.40,.55,abs(dFdx(q.x)));
  vec2 warp=q*3.93+1.6*vec2(grainy(q.yx*.4),grainy(q*.4+7.)), over=sin(warp), along=cos(warp);
  float uneven=.4+grainy(q*.55+3.);
  tone*=1.+.045*fine*uneven*over.x*over.y;
  slope+=.032*fine*uneven*vec2(along.x*over.y,over.x*along.y);
  vec3 n=normalize(vec3(-slope,1.)), tint;
  // The lamp stands low on her left. Its light grazes her back, and the
  // grass around it sends some up from below.
  vec3 warm=normalize(lamp+vec3(0.,0.,24.)-unproject(vec3(q,here.x),false));
  float faces=dot(n,warm), direct=max(0.,(faces+.10)/1.10);
  float lamplight=.8*lit*direct*(.38+.98*direct)*mix(1.,seen,.5)+.30*(.45+.55*clamp((faces+.5)/1.2,0.,1.))*open*seen;
  // Loose fibres along the outline glow where the lamp stands behind them.
  float fringe=0.;
  for (int i=1;i<6;i++) fringe+=.2*(1.-maskAt(q+toLamp*float(i)*.2*rimWide));
  float gold=fringe*fringe*reach(q);
  // It is lamplight alone there, without the blue of the sky.
  open*=1.-.9*fringe;
  vec2 share=painterLight(q,tint);
  tone*=tint;
  // The painter's shares are too coarse for a line this narrow, so it is
  // added after them.
  lamplight=min(2.,lamplight*share.x+rimBright*gold);
  tone=mix(tone,vec3(.62,.40,.13),.75*gold);
  facing=vec4(n.xy*.5+.5,sqrt(.25*open*seen*share.y),sqrt(.5*lamplight));
  cloth=vec4(tone*cover,cover);
}`;

function floatPicture(gl, w, h) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,w,h);
  for (const [name,value] of [['MIN_FILTER',gl.LINEAR],['MAG_FILTER',gl.LINEAR],['WRAP_S',gl.CLAMP_TO_EDGE],['WRAP_T',gl.CLAMP_TO_EDGE]])
    gl.texParameteri(gl.TEXTURE_2D,gl[`TEXTURE_${name}`],value);
  return texture;
}

function outlinePicture(gl, [left,top], path, density, w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.scale(density,density);
  ctx.translate(-left,-top);
  ctx.fill(new Path2D(path));
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  return texture;
}

const vertex = (body, stand, stir) => `#version 300 es
precision highp float;
layout(location=0) in vec2 place;
out vec2 st;
out vec3 world;
${nightCamera}
${stanceShader}
${formTools}
${body}
${stand}
uniform vec2 push;      // of the gust on the cloth, in both airs
${stir}
void main() {
  st=place;
  world=stand(unproject(vec3(place,max(-14.,body(place))),false),place)+mix(push.x*stir(place,airs.x),push.y*stir(place,airs.y),airs.z);
  gl_Position=offset(expose(world,false));
}`;

const fragment = (box, warmth) => `#version 300 es
precision highp float;
in vec2 st;
in vec3 world;
out vec4 color;
uniform sampler2D facing;
uniform sampler2D cloth;
${nightCamera}
${stanceShader}
${lampLight}
${plateShader(box)}
// The light of one place on the cloth.
vec4 lightAt(vec2 uv,vec3 flicker) {
  vec4 tone=texture(cloth,uv,-1.);
  if (tone.a<.004) return vec4(0.);
  vec3 colour=tone.rgb/tone.a;
  vec4 seen=texture(facing,uv,-1.);
  vec3 n=vec3(seen.xy*2.-1.,0.);
  n.z=sqrt(max(.01,1.-dot(n.xy,n.xy)));
  n=normalize(turnTrunk(n,st.y));
  float open=4.*seen.z*seen.z;
  // The sky: a cool dome, brighter where the Milky Way stands on the right.
  float dome=.5-.5*n.y, side=max(0.,dot(n,normalize(vec3(.86,-.30,.26)))), slant=1.-n.z;
  vec3 light=flicker*2.*seen.w*seen.w+vec3(.42,.44,.74)*open*(.085+.15*dome*dome+.25*side);
  vec3 sheen=vec3(.20,.33,.56)*open*(.07*side+.08*pow(side,3.)+.34*pow(side,14.)+.75*slant*slant*dome*dome*dome);
  return vec4((colour*light+sheen*mix(vec3(1.),colour*2.2,.35))*tone.a,tone.a);
}
void main() {
  // A pixel shows the mean of the light in it, not the light of a mean. The
  // rim of the collar is thinner than a pixel of a small film.
  vec2 uv=plateUV(st), right=.25*dFdx(uv), down=.25*dFdy(uv);
  vec3 flicker=${warmth}*illuminance(world)*13.5;
  color=.25*(lightAt(uv-right-down,flicker)+lightAt(uv+right-down,flicker)+lightAt(uv-right+down,flicker)+lightAt(uv+right+down,flicker));
  if (color.a<.004) discard;
}`;

const upright = `
vec3 stand(vec3 p,vec2 place) { return onTrunk(p,place.y); }`;

// A garment of the shape { box, body, colour, folds, light, strokes, outline,
// net }. STAND moves a point with her body, STIR is how far a gust of 1 moves
// the loose cloth there. RIM is the line of lamplight on her left edge, in
// pixels of the painting, and WARMTH the colour of the lamp on the cloth.
export function createCloth(gl, compile, { box,body,colour,folds,light,strokes,outline,net,stir,rim = { wide:1.75,bright:1.15 },stand = upright,warmth = 'vec3(1.,.80,.56)' }) {
  gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float');
  const drawStrokes = strokePainter(gl,compile,box,strokes);
  const shape = compile(gl,formFragment(box,body,folds),fullVertex(box)), painter = compile(gl,paintFragment(box,{ body,colour,folds,light,rim }),fullVertex(box));
  const painted = foldPicture(gl,folds), large = lightPicture(gl,light);
  const pass = compile(gl,fragment(box,warmth),vertex(body,stand,stir));

  const plate = createPlate(gl,box,density => {
    const target = gl.getParameter(gl.FRAMEBUFFER_BINDING), [,,w,h] = gl.getParameter(gl.VIEWPORT);
    const relief = floatPicture(gl,w,h), form = floatPicture(gl,w,h), edge = outlinePicture(gl,box,outline,density,w,h);
    const sketch = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,sketch);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,relief,0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    drawStrokes();
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,form,0);
    gl.useProgram(shape.program);
    gl.bindTexture(gl.TEXTURE_2D,relief);
    gl.uniform1i(gl.getUniformLocation(shape.program,'strokes'),0);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D,painted);
    gl.uniform1i(gl.getUniformLocation(shape.program,'folds'),2);
    gl.activeTexture(gl.TEXTURE0);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    gl.useProgram(painter.program);
    gl.bindTexture(gl.TEXTURE_2D,form);
    gl.uniform1i(gl.getUniformLocation(painter.program,'form'),0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,edge);
    gl.uniform1i(gl.getUniformLocation(painter.program,'outline'),1);
    gl.uniform1i(gl.getUniformLocation(painter.program,'folds'),2);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D,large);
    gl.uniform1i(gl.getUniformLocation(painter.program,'light'),3);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.activeTexture(gl.TEXTURE0);
    for (const image of [relief,form,edge]) gl.deleteTexture(image);
    gl.deleteFramebuffer(sketch);
  });

  const places = netOver(box,...net), vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,places,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  gl.bindVertexArray(null);

  return { paint:plate.at, draw(story, air, stance, aside, density) {
    const images = plate.at(density);
    gl.useProgram(pass.program);
    const at = name => pass.uniforms[name] ??= gl.getUniformLocation(pass.program,name);
    images.forEach((image,i) => {
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,image);
      gl.uniform1i(at(['facing','cloth'][i]),i);
    });
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1f(at('story'),story);
    gl.uniform2f(at('aside'),2*aside[0]/gl.drawingBufferWidth,2*aside[1]/gl.drawingBufferHeight);
    setAir(gl,pass,air);
    gl.uniform2f(at('push'),pushAt(air.now),pushAt(air.before));
    setStance(gl,pass,stance);
    gl.bindVertexArray(vao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES,0,places.length/2);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  } };
}
