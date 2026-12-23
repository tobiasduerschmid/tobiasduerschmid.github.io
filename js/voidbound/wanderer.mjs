import { yardSpace } from './yard-space.mjs';
import { hullFrame } from './wanderer-frame.mjs';
import { engineLight } from './exhaust.mjs';
import { environmentLight, solarShadow } from './ship-light.mjs';
import { jumpTravel } from './flight-time.mjs';
import { passageCourse } from './passage.mjs';
import { riftSource } from './scene-sun.mjs';
import { buildShip, deckLights } from './wanderer-geometry.mjs';
import { liftNozzles } from './lift-off.mjs';

// Docking coordinates use the station marks on the 1672 × 941 yard drawing.
// Lift each section into camera space along the foreshortened keel. Positive
// transverse distance is starboard, toward the camera and to screen right.
const vertex = `#version 300 es
precision highp float;
invariant gl_Position;
layout(location=0) in vec3 station;
layout(location=1) in float finish;
layout(location=2) in vec2 detail;
out vec3 eye;
out vec3 world;
out vec2 local;
out vec3 paintUV;
flat out float material;
${hullFrame}
${yardSpace}
uniform bool depthOnly;
flat out vec3 lightRay;
out vec3 shadowPosition;
uniform float time;
void main() {
  world = dockSpace(station);
  paintUV = vec3(.5*(world.xy*dockFocal/dockCenter+world.z),world.z);
  eye = dockView(world,time);
  gl_Position = trimLens(dockClip(eye));
  if (finish >= 10. && finish < 14.) gl_Position.xy += detail * eye.z / dockCenter;
  lightRay = dockRay();
  vec3 berth = world*vec3(1.,-1.,-1.)*surveyScale+vec3(0.,0.,dockFocal);
  shadowPosition = lightSpace(berth);
  if (depthOnly) gl_Position = vec4(shadowPosition,1.);
  local = detail;
  material = finish;
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 eye;
in vec3 world;
in vec2 local;
in vec3 paintUV;
flat in float material;
out vec4 color;
uniform sampler2D plate;
uniform sampler2D alloy;
uniform sampler2D frame;
uniform sampler2D plating;
uniform highp sampler2DShadow shadowMap;
flat in vec3 lightRay;
in vec3 shadowPosition;
${riftSource}
${jumpTravel}
${passageCourse}
${environmentLight}
${hullFrame}
const vec3 fixtures[] = vec3[](${deckLights.map(p => 'vec3('+p.join(',')+')').join(',')});
${liftNozzles}
uniform float time;
uniform float amount;
uniform float phase;
uniform vec4 welders[3];
const vec3 blue = vec3(.085,.51,1.);
const vec3 amber = vec3(1.,.47,.093);

float halo(float x) { return 1. / (1. + x*x); }

// Integrated coverage of the repeated opening from .18 to .72 of each
// window bay. A distant row resolves to its lit fraction as it recedes.
float glassArea(float x) {
  return .54*floor(x)+clamp(fract(x)-.18,0.,.54);
}

${engineLight}
void main() {
  if (material >= 10. && material < 14.) {
    vec2 edge = local.x<0. && material!=13. ? vec2(283.,63.) : vec2(103.,63.);
    vec2 falloff = 1.-smoothstep(edge*vec2(.64,.58),edge,abs(local));
    color = vec4(bloom()*falloff.x*falloff.y, 0.);
    return;
  }
  vec2 uv = paintUV.xy/paintUV.z;
  vec2 p = vec2(uv.x,1.-uv.y)*vec2(1672.,941.);
  // Rotate the eye vector into the same space as the surface relief and
  // solar shadows. Both tangent frames follow the current camera, including
  // the bank into the rift and the reverse view from the landing deck.
  vec3 dx = dFdx(world), dy = dFdy(world);
  vec3 wn = normalize(cross(dx,dy));
  vec3 n = normalize(cross(dFdx(eye),dFdy(eye)));
  vec3 right = normalize(dx), cameraRight = normalize(dFdx(eye));
  mat3 toHull = mat3(right,cross(wn,right),wn)*transpose(mat3(cameraRight,cross(n,cameraRight),n));
  vec3 view = toHull*normalize(-eye);
  if (dot(wn,view)<0.) wn = -wn;
  // Model-space coordinates keep the texture scale consistent around the
  // hull, including surfaces that face away from the original dock camera.
  vec3 sun = toHull*lightRay;
  vec3 axis = normalize(vec3(1.,.06,1.));
  vec3 beam = normalize(vec3(1.,0.,-1.));
  float station = dot(world,axis);
  float side = dot(world,beam);
  vec2 along = vec2(station,abs(wn.y) > .65 ? -side : world.y);
  if (abs(dot(wn,axis))>.72) along = vec2(side,world.y);
  vec2 armorUV = along/vec2(287.,242.);
  vec2 serviceUV = along/vec2(171.,148.);
  vec3 ceramics = texture(plating,armorUV).rgb;
  vec3 workings = texture(frame,serviceUV).rgb;
  vec3 detail = ceramics - textureLod(plating,armorUV,3.4).rgb;
  vec3 pipes = workings - textureLod(frame,serviceUV,3.).rgb;
  // A broad tint ties the panel groups to the painted livery.
  // Resolve fine seams and fasteners with the tileable material maps.
  vec3 art = texture(plate,uv).rgb;
  art += clamp(art - textureLod(plate,uv,1.25).rgb,-.18,.18)*.58;
  vec3 surface = vec3(.32,.345,.395);
  vec3 emission = vec3(0.);
  float artWeight = .035, polish = .57;
  vec2 steel = along/191.;
  float grain = texture(alloy,steel).r - textureLod(alloy,steel,3.).r;
  float inspection = halo((p.x - 397. - 92.*time)/45.);
  float pulse = .5 + .5*cos(p.x*.047 - time*3.6);
  float windows = smoothstep(.19,.63,art.r-art.b);
  float wear = texture(alloy,armorUV*.44).r;
  float age = .62+.32*wear+.051*sin(station*.164);
  vec3 porcelain = ceramics*age;
  vec3 gunmetal = workings*vec3(.65,.74,.88);
  float metal = 0.;
  // Field coils and trim lights charge up with the engines, across the cut.
  float charged = amount < .5 || phase == 0. ? takeoff.engines : 1.;
  float footprint = max(.11,fwidth(local.x));
  if (material == 0.) {
    // The docking crew's torches reflect on the lower hull only in port.
    float torch = length(p-vec2(604.,435.));
    torch = min(torch,min(length(p-vec2(980.,422.)),length(p-vec2(1161.,412.))));
    art = mix(art,vec3(.086,.093,.112)+grain,1.-smoothstep(9.,28.,torch));
    art *= 1.-amount*(1.-smoothstep(7.,21.,length(p-vec2(873.,423.))));
    // Keep the dock plate's illuminated windows off the engine jackets.
    // The recessed galleries carry their own individual light sources.
    float ceramic = smoothstep(.155,.49,art.r-.45*windows);
    surface = mix(gunmetal,porcelain,ceramic);
    artWeight = mix(.27,.14,amount)*(1.-windows);
    emission += vec3(1.,.57,.18)*windows*inspection*.21*(1.-amount);
    polish = .35;
    metal = 1.-ceramic;
  } else if (material == 1.) {
    surface = gunmetal*.72;
    metal = 1.;
    polish = .33;
  } else if (material == 2.) {
    surface = mix(porcelain,gunmetal,.36);
    artWeight = .105;
    metal = .62;
  } else if (material == 3.) {
    surface = vec3(.79,.412,.17)*(.55+.8*wear+grain);
    artWeight = .08;
    polish = .8;
  } else if (material == 4.) {
    float r = length(local);
    float vanes = .5 + .5*cos(32.*atan(local.y,local.x + .0001) + time*3.3);
    float coil = halo((r-.82)*24.) + .6*halo((r-.58)*36.);
    float power = spool(p.x < 461. ? 2. : p.x > 489. ? 1. : 0.);
    float glow = exp2(-7.*r*r);
    emission = power*(exhaustTint()*(.29+coil*.61+.34*vanes*r) + vec3(1.25,1.96,2.19)*glow);
    emission *= 1.-.49*smoothstep(.47,.53,r)*(1.-smoothstep(.55,.59,r));
    surface *= .22;
    artWeight = .06;
  } else if (material == 5.) {
    float pane = (glassArea(local.x+.5*footprint)-glassArea(local.x-.5*footprint))/footprint;
    float dim = .72 + .32*cos(floor(local.x)*4.4);
    dim *= .62+.38*smoothstep(-.73,-.29,sin(floor(.28*local.x)*12.64));
    float tint = .5+.5*sin(floor(.59*local.x)*8.7+floor(p.x*.021));
    vec3 lamp = mix(vec3(1.66,.68,.19),vec3(1.56,.99,.52),tint);
    emission = lamp*(pane+.11)*dim*(1.07 + .18*pulse + .47*inspection*(1.-amount));
    surface = vec3(.03,.052,.08);
    polish = .12;
  } else if (material == 6.) {
    emission = vec3(1.45,.66,.19)*(.71 + .23*pulse);
  } else if (material == 7.) {
    emission = blue * (1.1 + .63*sin(time*2.1));
  } else if (material == 8.) {
    float track = local.x*29. - time*.19;
    float gap = abs(fract(track)-.5);
    surface = mix(vec3(.82,.41,.096),vec3(.21,.096,.039),smoothstep(.405,.5,gap));
    float running = abs(fract(track/11. - time*.15)-.5);
    emission = amber * halo(running*22.) * 1.31;
    polish = .86;
  } else if (material == 9.) {
    surface = vec3(.75,.381,.072);
    float seam = abs(fract(local.x*48.)-.5);
    surface *= 1. - .6*smoothstep(.43,.5,seam);
    surface *= .51+.91*wear+.71*detail.r;
    artWeight = .11;
    polish = .81;
    float glint = halo((local.x-.098-.019*sin(time*.27))*102.);
    surface += vec3(.41,.29,.14)*glint*amount;
  } else if (material == 14. || material == 18.) {
    float boundary = min(min(local.x,local.y),min(1.-local.x,1.-local.y));
    float edgeWear = .8+.2*smoothstep(0.,.13,boundary);
    surface = porcelain * (material == 14. ? .87 : .67)*edgeWear;
    artWeight = .13;
    polish = .44;
  } else if (material == 15.) {
    surface = gunmetal*.57;
    polish = .18;
    metal = 1.;
  } else if (material == 16.) {
    surface = vec3(.5,.52,.54)*(.29+wear+grain);
    polish = .81;
    metal = .78;
  } else if (material == 17.) {
    surface = gunmetal*.49;
    emission = blue*mix(.038,.16,charged)*(.79+wear);
    metal = 1.;
  } else if (material == 19.) {
    float occupancy = .77+.25*sin(floor(station*.124)*7.31);
    emission = vec3(1.64,.87,.29)*occupancy*(.91+.09*pulse);
  } else if (material == 20.) {
    emission = vec3(.16,.71,1.03)*(.8+.2*pulse)*mix(.22,1.,charged);
  } else if (material == 21.) {
    // Recessed field windings pick up charge as the ship enters the rift.
    float current = .5+.5*cos(.035*station+.041*world.y-time*2.3);
    float charge = phase==2. ? .36*smoothstep(.5,5.9,time) : 0.;
    surface = vec3(.03,.08,.11);
    emission = vec3(.14,.78,1.14)*(.58+.22*current+charge)*mix(.34,1.,charged);
    polish = .28;
  }
  // Four filtered taps keep shadows from the aerials, cooling collars and
  // overlapping plates attached to the receivers while the camera passes.
  vec3 st = .5+.5*shadowPosition-vec3(0.,0.,.00021);
  vec2 stepUV = .61/vec2(textureSize(shadowMap,0));
  float visibility = .25*(
    texture(shadowMap,st+vec3(stepUV,0.)) + texture(shadowMap,st-vec3(stepUV,0.)) +
    texture(shadowMap,st+vec3(stepUV.x,-stepUV.y,0.)) + texture(shadowMap,st-vec3(stepUV.x,-stepUV.y,0.)));
  // Perturb the normal from surface relief, without disturbing the silhouette.
  float height = mix(ceramics.r,workings.r,metal) + grain*.24;
  vec3 across = cross(dy,wn), up = cross(wn,dx);
  float det = dot(dx,across);
  vec3 slope = dFdx(height)*across + dFdy(height)*up;
  vec3 normal = normalize(wn - .46*sign(det)*slope/max(.12,abs(det)));
  float diffuse = max(0.,dot(normal,sun));
  float facing = clamp(dot(wn,view),0.,1.);
  float fresnel = pow(1.-facing,3.);
  float bow = smoothstep(740.,1287.,p.x);
  float high = smoothstep(-.31,.62,normal.y);
  float reflected = smoothstep(.02,.96,-normal.y);
  Illumination light = surroundings(amount,phase,time,bow);
  vec3 fill = vec3(.092,.12,.176)+light.sky*(.13+.82*high)+light.ground*(.06+.8*reflected);
  fill *= mix(.74,1.,visibility);
  vec3 halfVector = normalize(view+sun);
  float specular = clamp(dot(normal,halfVector),0.,1.);
  // Broaden and dim highlights smaller than a pixel so the polished rails
  // do not sparkle on and off during the camera move.
  float variance = min(.22,.72*fwidth(height)*fwidth(height));
  float rough = clamp(.51+grain*.26-.21*polish,.24,.75);
  float width = rough*rough*rough;
  float lobe = pow(specular,2./(width+variance))*width/(width+variance);
  vec3 direct = light.key*visibility;
  float grazing = smoothstep(-.06,.24,dot(wn,sun));
  vec3 highlight = direct*grazing*(.18*pow(specular,8.)+1.51*lobe+.71*fresnel);
  vec3 ray = reflect(-view,normal);
  mat3 toEye = transpose(toHull);
  vec3 environment = reflectedHorizon(light,toEye*ray,rough);
  vec2 fromSun = eye.xy/eye.z-lightRay.xy/lightRay.z;
  float sourceDistance = length(fromSun);
  if (amount>.5 && phase<1.5) {
    vec3 bounce = earthshine(toEye*ray,toEye*normal,lightRay,rough);
    bounce *= takeoff.earthglow*mix(.3,1.,takeoff.sunrise);
    environment += bounce*(.11+.36*bow);
    fill += takeoff.sunrise*vec3(.44,.28,.099)*bow*(.16+1.69*high);
    // Optical flare is additive and narrow, clipped by distance to the
    // projected disc. It never changes the direction of direct light.
    highlight += takeoff.sunrise*vec3(1.,.479,.153)*(.31+fresnel)*exp2(-sourceDistance*11.);
  }
  highlight += environment*(.22+.92*fresnel)*(.54+.78*polish);
  // The lower galleries pick up indirect light from the landing lights.
  float lane = exp2(-abs(p.y-392.)*.065);
  float windowsill = halo((p.y-358.+.014*(p.x-614.))/5.);
  float heat = (.34+.32*wear+.13*pulse)*(lane+.72*windowsill);
  fill += vec3(.37,.155,.043)*heat;
  // Small pools of warm work light break up the blue ambient reflection.
  if (phase<1.5 && p.x<855. && p.y<359.) {
    float flank = sign(dot(world-dockSpace(vec3(836.,386.,0.)),beam));
    for (int i=0;i<fixtures.length();i++) {
      vec3 lamp = fixtures[i];
      lamp.z *= flank;
      vec3 d = dockSpace(lamp)-world;
      float falloff = 1./(1.+dot(d,d)*.00086);
      float cone = smoothstep(-.38,.49,-dot(normalize(d),beam)*flank);
      float power = max(.0,dot(normal,normalize(d)))*(.47+.53*cone)*falloff;
      fill += vec3(3.06,1.94,.94)*power;
      highlight += vec3(1.,.64,.36)*power*pow(max(0.,dot(ray,normalize(d))),11.);
    }
  }
  vec3 base = surface*(fill+direct*diffuse);
  vec3 paint = mix(base,art*(.39+.47*visibility),artWeight);
  paint += (.12+.27*high)*mix(detail,pipes,metal)+.17*grain;
  paint += vec3(.10,.042,.012)*heat;
  // Backlighting at the bow and blue spill from the engine mouths on the
  // concentric collars. Spool-down dims the reflection along with the jet.
  paint += direct*grazing*amount*bow*bow*(.072+.26*fresnel+.038*high);
  float stern = exp2(-max(0.,station-790.)/37.);
  float aft = max(0.,-dot(normal,axis));
  float burning = amount>.5 ? 1. : takeoff.pilot;
  paint += exhaustTint()*burning*stern*spool(1.)*(.018+.121*aft+.26*fresnel);
  vec3 reflectedLight = paint+polish*highlight;
  if (amount>.5 && phase<1.5) {
    reflectedLight += takeoff.sunrise*vec3(1.,.54,.217)*.22*exp2(-sourceDistance*14.);
  }
  if (phase==2.) {
    float t = time;
    float around = atan(normal.y,dot(normal,beam))/6.2831853;
    float edge = .45*surface.b+1.2*fresnel, polished = .8*lobe+.3*max(0.,normal.y);
    reflectedLight += starlitEdge(t,edge,polished)+passageReflection(t,station,fract(around+1.),edge,polished);
    vec3 wound = vec3(p-vec2(899.,394.),0.);
    float rupture = smoothstep(6.,6.17,t)*(1.-smoothstep(6.22,8.48,t));
    reflectedLight += vec3(1.,.36,.06)*rupture*halo(length(wound)/42.)*(.63+.16*cos(t*14.));
    if (material!=4.) emission *= 1.-.99*smoothstep(6.45,7.82,t-.00085*(921.-p.x));
  }
  if (amount < .5) {
    // The lift jets put a cold edge on the plates next to them.
    for (int i=0;i<nozzles.length() && takeoff.jets>0.;i++) {
      vec3 d = dockSpace(nozzles[i])-world;
      reflectedLight += vec3(.10,.19,.34)*takeoff.jets*exp2(-dot(d,d)/420.);
    }
    // The same wrist positions drive the actual torches and their pools of
    // light. Only the nearby down-facing skin catches the welding arcs.
    for (int i=0; i<3; ++i) {
      vec3 offset = vec3(welders[i].xy-p, 8.+welders[i].z);
      float welding = welders[i].w/(1.+dot(offset,offset)*.0019);
      reflectedLight += vec3(1.82,.83,.26)*welding*(.19+.98*reflected)*(.58+wear);
    }
  } else {
    float peak = max(reflectedLight.r,max(reflectedLight.g,reflectedLight.b));
    float excess = max(0.,peak-.57);
    // Roll off highlights together and let very hot glints go white.
    // Windows and engines are independent emitters.
    float shoulder = .57+.52*(1.-exp(-excess/.52));
    reflectedLight *= min(1.,shoulder/max(.01,peak));
    reflectedLight = mix(reflectedLight,vec3(shoulder),.54*smoothstep(.49,2.5,excess));
  }
  vec3 radiance = max(vec3(0.),reflectedLight+emission);
  // Soft highlight shoulder with headroom for the warm sun and the blue cores.
  color = vec4(min(radiance,vec3(.76))+.27*(1.-exp(-max(vec3(0.),radiance-.76)*3.9)),1.);
}`;

// Both the dock and the flight camera use this one immutable vertex array.
export function uploadShip(gl, {points,opaque} = buildShip()) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW);
  for (const [slot,size,offset] of [[0,3,0],[1,1,3],[2,2,4]]) {
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot,size,gl.FLOAT,false,24,offset*4);
  }
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER,null);
  return {vao, opaque, additive:points.length/6-opaque};
}

export function createWanderer(gl, compile, drawHull, {ship, vertexSource=vertex, berth}) {
  const pass = compile(gl,fragment,vertexSource);
  if (!pass) throw new Error('Ship shader unavailable');
  const {vao, opaque, additive} = ship;
  let lights;
  const flight = vertexSource !== vertex;
  const shadow = flight ? solarShadow(gl,compile,vao,opaque,vertexSource) :
                          solarShadow(gl,compile,vao,opaque,vertexSource,3072,1536);
  let dockShadowReady = false;
  // The light and color passes must see the same launch camera.
  function setCamera({ program, uniforms }, seconds, phase) {
    gl.useProgram(program);
    gl.uniform1f(uniforms.phase,phase);
    gl.uniform1f(uniforms.time,seconds);
  }
  return (seconds, textures, phase = 0, berthed = false) => {
    const u = pass.uniforms;
    const docking = phase === 3;
    if (flight || !dockShadowReady) {
      setCamera(shadow.pass,seconds,phase);
      shadow.render(berth?.cast,berth?.lightAndCastGround);
      dockShadowReady = true;
    }
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    setCamera(pass,seconds,phase);
    gl.bindVertexArray(vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,textures.get('yard'));
    gl.uniform1i(u.plate,0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,textures.get('alloy'));
    gl.uniform1i(u.alloy,1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D,textures.get('machinery'));
    gl.uniform1i(u.frame,2);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D,textures.get('hull'));
    gl.uniform1i(u.plating,3);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D,shadow.image);
    gl.uniform1i(u.shadowMap,4);
    if (berth) {
      lights ??= gl.getUniformLocation(pass.program, 'welders[0]');
      gl.uniform4fv(lights,berth.lights(seconds,berthed));
    }
    gl.uniform1f(u.amount,flight ? 1 : 0);
    gl.uniform2f(u.resolution,gl.drawingBufferWidth,gl.drawingBufferHeight);
    drawHull(pass.program,vao,opaque);
    gl.disable(gl.DEPTH_TEST);
    if (docking) {
      gl.bindVertexArray(null);
      return;
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
    gl.drawArrays(gl.TRIANGLES,opaque,additive);
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ZERO);
    gl.bindVertexArray(null);
    berth?.draw(seconds,textures,shadow.image,berthed);
  };
}
