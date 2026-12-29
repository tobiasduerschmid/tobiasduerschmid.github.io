import { uniformLocation } from './shader-program.mjs';
import { flightStock } from './wanderer-stock.mjs';
import { soft } from './cold-plates-cameras.mjs';
import { filmDetail } from './film-detail.mjs';
import { bandLook, createNightSky } from './milky-way.mjs';
import { arrives, band, cameraAt, focal, sinks, sunAt } from './night-voyage-path.mjs';
import { curtains, curtainsAt, points } from './night-voyage-curtains.mjs';
import { createNightShip, shipPictures } from './night-voyage-ship.mjs';
import { homeStar, laidLikeHome } from './night-watch.mjs';
import { latticeNoise } from './orbit-noise.mjs';

// The first picture of the clip: the ship alone by night over the green world. Curtains of aurora stand on the edge of the world and light the clouds below
// them, the Milky Way leads from her to the Sun, and in the end only the Sun is left, exactly as it stands in the Captain's window.

// How strong the aurora is.
const glows = 1;
const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';
const camera = `
uniform mat3 look;
uniform vec3 from;
uniform float time, pixel, sunk;`;
const curtainLook = `
${latticeNoise}
uniform sampler2D ways; // the ways of the curtains, see curtainsAt
float smoothly(float x,float row) { float i = floor(x), f = x-i; f = f*f*(3.-2.*f); return mix(lattice(vec2(i,row)).x,lattice(vec2(i+1.,row)).x,f); }
const vec3 kinds[${curtains}] = vec3[](vec3(.0,.70,1.),vec3(2.1,1.05,.62),vec3(1.3,1.10,1.)); // a number of its own, how high, how bright
// How bright it is there. It wanders along the curtain.
float curtainLight(int i,float s) { float own = kinds[i].x; return kinds[i].z*smoothstep(1.,.72,abs(s))*(.24+.76*smoothstep(.22,.80,smoothly(s*3.4+own*7.+.035*time,own+11.)))*(.75+.25*smoothly(s*13.-.12*time,own+20.)); }`;
const reach = .56; // so far the map of the light on the ground goes to each side

// The light of a curtain on the ground, put together from soft round spots along it.
const spots = 128;
const footVertex = `${head}
uniform float time, size;
out float light;
${curtainLook}
void main() {
  int i = gl_VertexID/${spots}, j = (gl_VertexID%${spots})*${Math.floor(points/spots)}; vec4 way = texelFetch(ways,ivec2(j,i),0);
  light = curtainLight(i,2.*float(j)/${(points-1).toFixed(1)}-1.); gl_Position = vec4((way.xy-vec2(0.,${(reach/2).toFixed(3)}))/${reach.toFixed(3)},0.,1.); gl_PointSize = size;
}`;
const footFragment = `${head}
in float light;
out vec4 color;
void main() { vec2 q = gl_PointCoord*2.-1.; color = vec4(vec3(light*.105*max(0.,exp(-4.5*dot(q,q))-.011)+(fract(52.9829189*fract(dot(gl_FragCoord.xy+light*91.,vec2(.06711056,.00583715))))-.5)/255.),1.); }`;

const placeShader = `${head}
in vec2 uv;
out vec4 color;
${camera}
uniform sampler2D clouds, feet;
${filmDetail}
${latticeNoise}
${bandLook}
vec3 cloudsAt(vec2 g,float level) {
  // Weather in large bands, and in them the grain of the photograph.
  vec2 bent = g+.020*vec2(sin(g.y*21.+1.),sin(g.x*17.+2.)); float large = textureLod(clouds,bent*1.15+.31,max(0.,level-1.6)).r, middle = textureLod(clouds,bent*mat2(.8,.6,-.6,.8)*3.7,max(0.,level)).r, fine = textureLod(clouds,g*11.3+.17,max(0.,level+1.6)).r;
  float cover = smoothstep(.20,.66,.52*large+.36*middle+.16*fine);
  return vec3(cover,fine,middle);
}
void main() {
  vec2 p = uv*vec2(1600.,900.)-vec2(800.,450.); vec3 ray = normalize(look*vec3(p,${focal.toFixed(1)}));
  float along = -dot(ray,from), near = length(from+along*ray), fine = pixel/${focal.toFixed(1)}*max(along,.01), body = along > 0. ? clamp((1.-near)/fine+.5,0.,1.) : 0., high = max(0.,near-1.);
  vec3 c = vec3(0.);
  if (body < 1.) {
    c = vec3(.0016,.0026,.0062)+milkyWay(ray,log2(max(1.,pixel*${(2048/6.2832/focal).toFixed(4)})))*vec3(.215,.225,.275);
    // The air over the edge: a thin blue line, and high in it the faint green glow that never goes out.
    if (along > 0.) {
      float east = smoothstep(-.75,.95,ray.x), thin = exp(-high/.0030), veil = exp(-high/.0105);
      c *= 1.-.75*exp(-high/.006);
      c += vec3(.030,.17,.52)*(.55+.75*east)*(.85*thin+.20*veil)+vec3(.10,.34,.20)*.085*exp(-pow((high-.0150)/.0022,2.));
    }
  }
  if (body > 0.) {
    float way = along-sqrt(max(0.,1.-near*near)); vec3 ground = from+way*ray; float slant = max(.05,-dot(ray,ground)), level = log2(max(1.,way*pixel/${focal.toFixed(1)}*1254.*3.7/sqrt(slant)));
    vec2 g = ground.xz; vec3 cloud = cloudsAt(g,level); vec2 on = vec2(g.x,g.y-${(reach/2).toFixed(3)})/${(2*reach).toFixed(3)}+.5;
    float glow = textureLod(feet,on,0.).r*1.9+textureLod(feet,on,4.).r*.7, ahead = textureLod(feet,on+vec2(0.,.010),1.).r;
    // Dark water, and clouds that catch the light from above. What stands higher shades its neighbour a little.
    vec3 aurora = vec3(.055,.80,.44)*glow*${glows.toFixed(2)}; float tops = .55+.75*cloud.y;
    vec3 sea = vec3(.0012,.0075,.0110)+aurora*vec3(.10,.12,.14)*(.6+1.2*ahead), white = vec3(.0075,.0140,.0260)*tops+aurora*tops*.42;
    vec3 land = mix(sea,white,cloud.x);
#ifdef FILM_DETAIL
    if (filmDetail()>0.) {
      // Only the ripples under the arch face its light. A bank of
      // clouds catches that same light above a dark lower layer.
      float waves = textureLod(clouds,g*vec2(16.,37.),level+2.25).r;
      float glint = max(0.,ahead-.04)*(.075+.42*smoothstep(.14,.63,waves));
      vec3 high = cloudsAt(g-vec2(.0001,.00065),level);
      float slope = .36*(cloud.y-high.y)+.61*(cloud.x-high.x);
      land += (.18+glow)*vec3(.055,.14,.24)*cloud.x*(.44+cloud.y)*.54;
      land += aurora*(glint*(1.-cloud.x)+.67*slope*cloud.x);
      land = max(vec3(0.),land);
    }
#endif
    // The farther away, the more air lies over it.
    float air = pow(1.-slant,5.); land = mix(land,vec3(.010,.060,.150)*(.6+.7*smoothstep(-.75,.95,ray.x)),.62*air)+vec3(.012,.085,.26)*pow(1.-slant,22.)*1.5;
    c = mix(c,land,body);
  }
  color = vec4((1.-exp(-1.32*c))*sunk+(lattice(gl_FragCoord.xy).xyz-.5)/255.,1.);
}`;

const curtainVertex = `${head}
${camera}
${curtainLook}
out vec3 stands;
out vec3 along_; // which way it runs
out vec2 on; // along the curtain, and how high, from 0 to 1
flat out int which;
out float light;
void main() {
  int i = gl_InstanceID, j = gl_VertexID/2; float s = 2.*float(j)/${(points-1).toFixed(1)}-1., up = float(gl_VertexID%2); vec4 way = texelFetch(ways,ivec2(j,i),0); vec2 g = way.xy; which = i; on = vec2(s,up); along_ = vec3(way.z,0.,way.w);
  // Its lower edge is uneven.
  float own = kinds[i].x, top = .0165+kinds[i].y*(.024+.022*smoothly(s*5.+.05*time,own+31.)), low = .0092+.0026*smoothly(s*17.-.08*time,own+41.)+.0012*smoothly(s*61.+.15*time,own+47.);
  // Its rays follow the lines of the field, which lean a little.
  vec3 ground = vec3(g.x,sqrt(max(0.,1.-dot(g,g))),g.y); stands = ground*(1.+mix(low,top,up))+vec3(.0050,0.,-.0040)*up; light = curtainLight(i,s);
  vec3 e = (stands-from)*look; gl_Position = vec4(e.xy*${focal.toFixed(1)}/vec2(800.,450.),e.z-.001,e.z);
}`;
const curtainFragment = `${head}
${camera}
${filmDetail}
in vec3 stands;
in vec3 along_;
in vec2 on;
flat in int which;
in float light;
out vec4 color;
${latticeNoise}
float smoothly(float x,float row) { float i = floor(x), f = x-i; f = f*f*(3.-2.*f); return mix(lattice(vec2(i,row)).x,lattice(vec2(i+1.,row)).x,f); }
void main() {
  // The world hides what stands behind its edge.
  vec3 d = stands-from; float far = length(d); d /= far; float along = -dot(d,from), near = length(from+along*d), open = along < far ? smoothstep(-.0002,.0004,near-1.) : 1.;
  // Seen along its surface one looks through more of it: there it is brightest, and it ends softly.
  vec3 sheet = normalize(cross(along_,vec3(0.,1.,0.))); float facing = abs(dot(sheet,d)), through = min(4.2,1./max(.16,facing))*smoothstep(.004,.06,facing)*smoothstep(0.,1.,facing/max(1e-5,fwidth(facing)*30.));
  float own = float(which)*7.+3., wide = fwidth(on.x);
  // Rays: broad ones, and fine ones that shimmer and run along. What is finer than a pixel is left out.
  float broad = smoothly(on.x*62.+.16*time,own), thin = smoothly(on.x*210.-.55*time,own+50.), hair = smoothly(on.x*560.+.9*time,own+90.);
  float rays = .30+.75*broad*broad+.50*(thin-.5)*smoothstep(1./210.,.25/210.,wide)+.28*(hair-.5)*smoothstep(1./560.,.25/560.,wide), high = on.y/(.62+.55*broad);
  float body = smoothstep(0.,.15,on.y)*(.80*exp(-(on.y-.13)*(on.y-.13)*110.)+1.05*exp(-high*4.6)+.36*exp(-high*1.7))*smoothstep(1.,.70,on.y);
  vec3 tint = mix(vec3(.07,1.,.46),vec3(.10,.62,.66),smoothstep(.16,.50,high)); tint = mix(tint,vec3(.80,.20,.62),smoothstep(.38,.95,high)*.9);
  // The lower border of a strong curtain has a hint of violet.
  tint += vec3(.42,.04,.34)*exp(-on.y*42.)*smoothstep(.45,.9,light)*.5;
#ifdef FILM_DETAIL
  if (filmDetail()>0.) {
    // Narrow rays inside the moving folds. Their colour separates by
    // altitude and their contrast tends to zero below a pixel.
    float strands = smoothly(on.x*1310.+.36*time,own+25.);
    float thread = (strands-.5)*(1.-smoothstep(.18,.87,1310.*wide));
    float fringe = on.y-.085-.021*broad-.015*thin;
    rays *= max(.46,1.+.59*thread+.20*(broad-.5));
    body += .51*exp(-fringe*fringe*1400.)+.088*exp(-high*1.75)*smoothstep(.85,.48,on.y)*smoothstep(.0,.25,on.y);
    tint += vec3(.08,.12,.14)+vec3(.94,.10,.53)*smoothstep(.34,.68,high);
    tint += vec3(.46,.10,.37)*exp(-1800.*(fringe+.042)*(fringe+.042));
  }
#endif
  color = vec4((1.-exp(-1.32*tint*max(0.,rays)*body*light*through*open*${(.40*glows).toFixed(3)}))*sunk,1.);
}`;
const sunShader = `${head}
in vec2 uv;
uniform vec2 sun; // from where it stands in the end
uniform float pixel;
out vec4 color;
${homeStar}
void main() { vec2 p = ${laidLikeHome}-sun; color = vec4(pow(max(homeStar(p),0.),vec3(1./2.2)),1.); }`;

/** The voyage by night. There is no state: everything depends on the time. */
export function createNightVoyage(gl, compile, { small = false, fineFrame } = {}) {
  const passes = { place:compile(gl, placeShader), curtain:compile(gl, curtainFragment, curtainVertex), foot:compile(gl, footFragment, footVertex), sun:compile(gl, sunShader) }, sky = createNightSky(gl, compile, { small });
  const place = (pass, name) => uniformLocation(gl, pass, name), model = flightStock(gl,!small && fineFrame?.() ? 2 : 0);
  const mapSize = 256; let ship, feet, frame, ways;
  const steps = [
    () => sky.advance(),
    () => { ways = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, ways); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, points, curtains); for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, side, gl.NEAREST); return true; },
    () => { feet = gl.createTexture(); frame = gl.createFramebuffer(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, feet); gl.texStorage2D(gl.TEXTURE_2D, 1+Math.log2(mapSize), gl.RGBA8, mapSize, mapSize); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, feet, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return true; },
    () => { const hull = model.get(); if (!hull) return false; ship = createNightShip(gl, compile, { hull, small }); return true; },
  ];
  function use(pass, seconds, view, sunk) {
    gl.useProgram(pass.program); gl.uniformMatrix3fv(place(pass, 'look'), false, view.look); gl.uniform3fv(place(pass, 'from'), view.from); gl.uniform1f(place(pass, 'time'), seconds); gl.uniform1f(place(pass, 'pixel'), 1600/gl.drawingBufferWidth); gl.uniform1f(place(pass, 'sunk'), sunk);
  }
  const seen = (pass, pictures) => Object.entries(pictures).forEach(([name, image], unit) => { gl.activeTexture(gl.TEXTURE0+unit); gl.bindTexture(gl.TEXTURE_2D, image); gl.uniform1i(place(pass, name), unit); });
  return {
    pictures:['clouds', ...shipPictures],
    advance() { if (steps.length && steps[0]()) steps.shift(); return !steps.length; },
    draw(seconds, textures) {
      const target = gl.getParameter(gl.FRAMEBUFFER_BINDING), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, view = cameraAt(seconds), sunk = 1-soft(seconds, ...sinks);
      if (sunk > 0) {
        // Where the curtains stand, for the light that they throw on the clouds.
        gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.viewport(0, 0, mapSize, mapSize); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, ways); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, points, curtains, gl.RGBA, gl.FLOAT, curtainsAt(seconds));
        gl.useProgram(passes.foot.program); gl.uniform1f(place(passes.foot, 'time'), seconds); gl.uniform1f(place(passes.foot, 'size'), .15*mapSize/(2*reach)); gl.uniform1i(place(passes.foot, 'ways'), 0); gl.drawArrays(gl.POINTS, 0, spots*curtains); gl.disable(gl.BLEND);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, feet); gl.generateMipmap(gl.TEXTURE_2D);
        ship.expose(seconds, textures, { glows, sunk });
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, W, H);
      if (sunk > 0) {
        const { place:whole, curtain } = passes; use(whole, seconds, view, sunk); seen(whole, { clouds:textures.get('clouds'), feet, bandPicture:sky.band }); gl.uniformMatrix3fv(place(whole, 'bandFrame'), false, band); gl.drawArrays(gl.TRIANGLES, 0, 3);
        sky.drawStars({ look:view.look, band, focal, strength:sunk, above:view.from });
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); use(curtain, seconds, view, sunk); seen(curtain, { ways }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2*points, curtains); gl.disable(gl.BLEND);
        ship.draw(seconds, { sunk });
      } else { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
      const [x, y] = sunAt(seconds), [ex, ey] = sunAt(arrives); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); gl.useProgram(passes.sun.program); gl.uniform1f(place(passes.sun, 'pixel'), 1672/W); gl.uniform2f(place(passes.sun, 'sun'), (x-ex)*1.045, (y-ey)*1.045); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ZERO);
    },
    release() { model.cancel(); sky.release(); ship?.release(); gl.deleteTexture(feet); gl.deleteTexture(ways); gl.deleteFramebuffer(frame); for (const { program } of Object.values(passes)) gl.deleteProgram(program); },
  };
}
