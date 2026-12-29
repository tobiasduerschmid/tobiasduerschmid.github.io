import { filterSlanted } from '../face-engine/card.mjs';
import { yardSpace } from './yard-space.mjs';
import { reliefMap, reliefHash, reliefFragment, moonlight, groundLight } from './yard-relief.mjs';
import { lunarDust, lunarRock } from './yard-regolith.mjs';
import { filmDetail } from './film-detail.mjs';
import { jetLight } from './lift-off.mjs';

// A grid with one vertex per texel of a small height map. Rows of the grid
// follow the rows of the map, so triangles cover about the same area on screen.
const cols = 448, rows = 320;
const meshHeight = `
uniform highp sampler2D shape;
float level(ivec2 at) { return unpackHeight(texelFetch(shape,at,0)); }`;

const vertex = `#version 300 es
precision highp float;
precision highp int;
uniform float time;
uniform bool depthOnly;
out vec3 point;
${reliefMap}
${meshHeight}
${yardSpace}
${filmDetail}
#ifdef FILM_DETAIL
out vec3 slope;
// Average over adjacent triangles so a changing light does not pick out
// the diagonals of the low-poly survey mesh.
vec3 groundNormal(ivec2 at,vec2 p) {
  ivec2 size = textureSize(shape,0)-1;
  ivec2 lo = max(ivec2(0),at-1), hi = min(size,at+1);
  vec2 texel = p.y*vec2(mapFan,mapDepth)*vec2(hi-lo)/vec2(size);
  float dx = (level(ivec2(hi.x,at.y))-level(ivec2(lo.x,at.y)))/texel.x;
  float dd = (level(ivec2(at.x,hi.y))-level(ivec2(at.x,lo.y)))/texel.y;
  return normalize(vec3(-dx,-1.,dd-dx*p.x/p.y));
}
#endif
void main() {
  ivec2 at = ivec2(gl_VertexID>>1,gl_InstanceID+(gl_VertexID&1));
  vec2 p = groundAt(vec2(at)/vec2(textureSize(shape,0)-1));
  point = vec3(p.x,-level(at),dockFocal-p.y);
#ifdef FILM_DETAIL
  if (!depthOnly && filmDetail()>0.) slope = groundNormal(at,p);
#endif
  gl_Position = depthOnly ? vec4(lightSpace(point),1.) : yardClip(point,time);
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 point;
out vec4 color;
uniform sampler2D light;
${reliefMap}
${yardSpace}
${moonlight}
${jetLight}
${lunarDust}
#ifdef FILM_DETAIL
in vec3 slope;
#endif
void main() {
  // One filtered read softens a crater to twice its width. Four reads of the
  // next finer level fill the pixel evenly and keep the rim sharp.
  vec2 st = mapAt(vec2(point.x,dockFocal-point.z));
  vec2 dx = dFdx(st), dy = dFdy(st);
  vec2 a = .125*dx+.375*dy, b = .375*dx-.125*dy;
  vec4 survey = .25*(textureGrad(light,st+a,.5*dx,.5*dy)+textureGrad(light,st-a,.5*dx,.5*dy)
                    +textureGrad(light,st+b,.5*dx,.5*dy)+textureGrad(light,st-b,.5*dx,.5*dy));
  color = vec4(survey.rgb,1.);
#ifdef FILM_DETAIL
  if (filmDetail()>0.) {
    color.rgb = fineSoil(point,normalize(slope),survey,textureLod(light,st,4.5).rgb);
    return;
  }
#endif
  color.rgb += dustTint*jetsOn(point,vec3(0.,-1.,0.));
}`;

// Only boulders stand high enough to break an outline. Each cell of the
// field draws one half-buried rock or, if it holds none, nothing.
const rings = 5, sides = 11, field = { across:44, deep:20, first:11 };
const boulderVertex = `#version 300 es
precision highp float;
precision highp int;
uniform float time;
out vec3 point;
out vec3 round;
flat out vec2 foot;
${reliefMap}
${reliefHash}
${meshHeight}
${yardSpace}
float ground(vec2 p) {
  vec2 st = mapAt(p)*vec2(textureSize(shape,0)-1);
  ivec2 at = ivec2(st);
  vec2 f = fract(st);
  return mix(mix(level(at),level(at+ivec2(1,0)),f.x),mix(level(at+ivec2(0,1)),level(at+ivec2(1,1)),f.x),f.y);
}
void main() {
  ivec2 cell = ivec2(gl_InstanceID%${field.across}-${field.across/2},gl_InstanceID/${field.across}+${field.first});
  vec4 rock = boulder(cell);
  gl_Position = vec4(2.,2.,2.,1.);
  if (rock.z==0. || abs(rock.x)>.7*rock.y) return;
  const ivec2 corners[6] = ivec2[6](ivec2(0),ivec2(1,0),ivec2(1),ivec2(0),ivec2(1),ivec2(0,1));
  int quad = gl_VertexID/6;
  ivec2 at = ivec2(quad%${sides},quad/${sides})+corners[gl_VertexID%6];
  at.x %= ${sides};
  vec4 l = lot(at.y==${rings} ? ivec2(0,at.y) : at,int(rock.w*1000.));
  float a = 6.2832*(float(at.x)+.5*l.x)/${sides}.+rock.w;
  float up = 1.5708*float(at.y)/${rings}.;
  round = vec3(cos(a)*cos(up),-sin(up),sin(a)*cos(up));
  vec3 lump = round*rock.z*(.84+.3*l.y)*vec3(1.,1.04,.92);
  foot = rock.xy;
  point = vec3(rock.x,-ground(rock.xy)+.25*rock.z,dockFocal-rock.y)+lump;
  gl_Position = yardClip(point,time);
}`;

const boulderFragment = `#version 300 es
precision highp float;
in vec3 point;
in vec3 round;
flat in vec2 foot;
out vec4 color;
uniform sampler2D light;
uniform float time;
${reliefMap}
${yardSpace}
${moonlight}
${jetLight}
${lunarRock}
void main() {
  vec3 view = normalize(stationEye(time)-point);
  vec3 facet = normalize(cross(dFdx(point),dFdy(point)));
  if (dot(facet,view)<0.) facet = -facet;
  vec3 n = dusted(normalize(.55*facet+normalize(round)));
  vec3 key = yardLight();
  // The soil on the sunny side knows whether anything shades this place.
  vec2 sunny = foot+vec2(key.x,-key.z)*9.;
  float sun = textureLod(light,mapAt(sunny),2.).a;
#ifdef FILM_DETAIL
  if (filmDetail()>0.) {
    color = vec4(roughStone(point,n,view,sun),1.);
    return;
  }
#endif
  color = vec4(.6*(regolith(n,view,sun,lampsAt(point),.4)+jetsOn(point,n)),1.);
}`;

function plane(gl,width,height,format,levels = 1) {
  const image = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,image);
  gl.texStorage2D(gl.TEXTURE_2D,levels,format,width,height);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,levels>1 ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,levels>1 ? gl.LINEAR : gl.NEAREST);
  return { image, width, height };
}

export function createTerrain(gl,compile,textureLimit) {
  const mould = compile(gl,reliefFragment);
  const exposure = compile(gl,groundLight);
  const ground = compile(gl,fragment,vertex);
  const skyward = compile(gl,'#version 300 es\nvoid main() {}',vertex);
  const rocks = compile(gl,boulderFragment,boulderVertex);
  if (!mould || !exposure || !ground || !skyward || !rocks) throw new Error('Lunar terrain shader unavailable');
  const target = gl.createFramebuffer();
  const empty = gl.createVertexArray();
  let shape, light;

  function develop(map,program,setup) {
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,map.image,0);
    gl.viewport(0,0,map.width,map.height);
    gl.useProgram(program);
    setup(name => gl.getUniformLocation(program,name));
    gl.drawArrays(gl.TRIANGLES,0,3);
  }

  function survey(shadow) {
    // One texel per pixel on the widest film. A smaller window averages the
    // same soil, so the Moon does not change with the size of the picture.
    const width = Math.min(textureLimit,4096);
    gl.activeTexture(gl.TEXTURE5);
    shape = plane(gl,cols+1,rows+1,gl.RGBA8);
    const heights = plane(gl,width,width/2,gl.RGBA8);
    light = plane(gl,width,width/2,gl.SRGB8_ALPHA8,Math.floor(Math.log2(width))+1);
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    for (const map of [shape,heights]) develop(map,mould.program,at => {
      gl.uniform2f(at('resolution'),map.width,map.height);
      gl.uniform1i(at('meshOnly'),map === shape);
    });
    gl.bindTexture(gl.TEXTURE_2D,heights.image);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D,shadow);
    develop(light,exposure.program,at => {
      gl.uniform1i(at('heights'),5);
      gl.uniform1i(at('shadowMap'),4);
    });
    gl.bindTexture(gl.TEXTURE_2D,null);
    gl.activeTexture(gl.TEXTURE5);
    gl.deleteTexture(heights.image);
    gl.bindTexture(gl.TEXTURE_2D,light.image);
    gl.generateMipmap(gl.TEXTURE_2D);
    filterSlanted(gl,8);
  }

  function stand({program},setup) {
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D,shape.image);
    gl.uniform1i(gl.getUniformLocation(program,'shape'),6);
    setup(name => gl.getUniformLocation(program,name));
  }
  const strips = () => gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(cols+1),rows);

  return {
    // Dock and ship are in the shadow map, the ground is not yet. It works
    // out its own shadows more finely than that map could hold them.
    lightAndCast(shadow) {
      const buffer = gl.getParameter(gl.FRAMEBUFFER_BINDING), view = gl.getParameter(gl.VIEWPORT);
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(empty);
      survey(shadow);
      gl.bindFramebuffer(gl.FRAMEBUFFER,buffer);
      gl.viewport(...view);
      gl.enable(gl.DEPTH_TEST);
      stand(skyward,at => gl.uniform1i(at('depthOnly'),1));
      strips();
    },
    // The light is the largest map of the dock. It is worked out again on return.
    release() {
      for (const map of [shape,light]) if (map) gl.deleteTexture(map.image);
      shape = light = undefined;
    },
    draw(time) {
      const camera = at => {
        gl.uniform1f(at('time'),time);
        gl.uniform1i(at('light'),5);
      };
      gl.bindVertexArray(empty);
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D,light.image);
      stand(ground,camera);
      strips();
      stand(rocks,camera);
      gl.drawArraysInstanced(gl.TRIANGLES,0,6*rings*sides,field.across*field.deep);
      gl.bindVertexArray(null);
    },
  };
}
