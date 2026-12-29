import { boardView } from './desk-camera.mjs';
import { plateZoom } from './telescope-pose.mjs';

function finishPrint(gl) {
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
}

// Copy a picture from the film's own buffer into a texture.
export function develop(gl,limit,draw) {
  const width=Math.min(limit,gl.drawingBufferWidth);
  const height=Math.floor(width*9/16);
  gl.viewport(0,0,width,height);
  draw(width);
  const print=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,print);
  gl.copyTexImage2D(gl.TEXTURE_2D,0,gl.RGB,0,0,width,height,0);
  finishPrint(gl);
  return print;
}
export function exposeShot(gl,pass,width) {
  return develop(gl,width,()=>{
    gl.useProgram(pass.program);
    gl.drawArrays(gl.TRIANGLES,0,3);
  });
}

export const stars = `
// Keep a star the size of a point on every screen.
vec3 field(vec2 q,float cell,float seed,float pitch) {
  vec2 id=floor(q/cell);
  vec4 v=fract((id.xyxy+seed)*vec4(.1031,.1030,.0973,.1099));
  v+=dot(v,v.wzxy+33.33);
  vec4 chance=fract((v.xxyz+v.yzzw)*v.zywx);
  // Most places hold nothing that the eye could see.
  if(chance.x<.6) return vec3(0.);
  vec2 d=q-(id+.5+.7*(chance.yz-.5))*cell;
  float width=max(.85*pitch,.55+.55*pow(chance.x,24.));
  float light=pow(chance.x,9.)*exp(-dot(d,d)/(width*width));
  return mix(vec3(.62,.78,1.),vec3(1.,.82,.62),chance.w*chance.w)*light;
}
// The part of the farthest layer that the flight can reach, with that star
// as its origin.
const vec4 deepFrame=vec4(-470.,-235.,1756.,988.);
`;

// The old remnant that hangs around that star, far behind it. BACK is the way from
// the star on the farthest layer. The telescope hangs upside down over Earth, so
// the remnant stands the other way round than in the other pictures.
export const remnantBehind = `
uniform sampler2D space;
// On paper it is fainter. This is its size there when the flight takes over.
const float printedRemnant=.72, printedScale=1.279;
vec3 remnant(vec2 back) {
  vec2 st=vec2(.5325,.491)+vec2(-back.x,back.y)/vec2(2500.,1061.);
  vec3 veil=texture(space,1.-abs(1.-abs(st))).rgb;
  // It thins out before the picture ends.
  return .9*(1.-smoothstep(.80,1.02,st.y))*veil*sqrt(veil);
}
`;

// The farthest layer only grows during the flight. Draw it once per visit.
export const deepSkyShot = `
uniform sampler2D clouds;
${stars}
float galaxy(vec2 q,vec2 centre,float angle,vec2 size) {
  vec2 d=rotate(angle)*(q-centre)/size;
  return exp(-2.*sqrt(dot(d,d)+.02));
}
void main() {
  vec2 back=deepFrame.xy+vec2(uv.x,1.-uv.y)*deepFrame.zw;
  float pitch=fwidth(back.x);
  // A soft stretch of the Milky Way, well below that star. The coarse
  // levels of the cloud texture have no weather left in them.
  vec2 band=rotate(.42)*(back-vec2(190.,390.));
  float cloud=textureLod(clouds,back*.00043+vec2(.31,.17),4.6).r+.5*textureLod(clouds,back.yx*.0011+vec2(.12,.63),4.2).r;
  // Dust: long clouds, broken up by finer filaments that leave them at an
  // angle. A third pattern makes a few edges crisp and most of them soft.
  float bend=textureLod(clouds,band*.0013+vec2(.54,.09),5.).r;
  vec2 dust=band+vec2(70.,46.)*(bend-.3);
  float lane=textureLod(clouds,dust*vec2(.00055,.0019)+vec2(.72,.44),4.4).r;
  float filament=textureLod(clouds,rotate(-.5)*dust*vec2(.0021,.0037)+vec2(.23,.81),3.6).r;
  float soft=mix(.10,.55,smoothstep(.12,.42,bend));
  lane=smoothstep(-soft,soft,lane+.38*(filament-.3)-.30);
  float middleLane=exp(-band.y*band.y/7000.);
  float glow=exp(-band.y*band.y/46000.)*(.45+.75*cloud)*(1.-.72*middleLane*lane);
  vec3 sky=vec3(.008,.012,.024)+mix(vec3(.060,.080,.130),vec3(.135,.112,.120),middleLane)*glow;
  sky+=.55*(1.+.8*glow)*field(back+vec2(431.,77.),17.,29.,pitch);
  sky+=glow*(.5*field(back+vec2(91.,53.),8.,41.,pitch)+.35*field(back+vec2(17.,253.),5.,43.,pitch));
  sky+=vec3(.34,.27,.21)*galaxy(back,vec2(560.,60.),.6,vec2(13.,4.5));
  sky+=vec3(.20,.24,.33)*galaxy(back,vec2(-190.,250.),-.35,vec2(9.,5.));
  sky+=vec3(.26,.21,.18)*galaxy(back,vec2(845.,300.),1.2,vec2(8.,2.8));
  // Hide the steps between the few levels of a dark sky.
  sky+=(hash(gl_FragCoord.xy)-.5)/255.;
  color=vec4(sky,1.);
}`;

// The finished photograph for the desk, without that star. The flight takes
// the same two parts and lets them drift apart.
export const earthly = `
uniform sampler2D telescopeSky;
const vec2 imageSize=printScale*gate;
const vec2 starQ=starAt*printScale;
vec2 inPrint(vec2 q) { return vec2(.5)+q/vec2(imageSize.x,-imageSize.y); }
// The negative keeps its crop if the camera changes level mid-shot.
#ifdef FILM_DETAIL
const float telescopeZoom=${plateZoom};
vec2 onNegative(vec2 st) { return vec2(1.,0.)+telescopeZoom*(st-vec2(1.,0.)); }
#else
const float telescopeZoom=1.;
vec2 onNegative(vec2 st) { return st; }
#endif
float beyondEarth(vec3 earth) {
  return 1.-smoothstep(.0,.10,max(earth.r,max(earth.g,earth.b)));
}
// That star has its own light. Leave out the Sun the yard's sky has there.
vec3 behind(vec2 far,float level) {
  vec2 st=inPrint(starQ+far);
  vec2 edge=smoothstep(vec2(0.),vec2(.05),st)*smoothstep(vec2(1.),vec2(.95),st);
  return edge.x*edge.y*smoothstep(27.,64.,length(far))*textureLod(telescopeSky,st,level).rgb;
}
`;
export const printShot = `
uniform sampler2D spaceTelescope;
${boardView}
${earthly}
${remnantBehind}
void main() {
  vec2 q=(pixel()-gate*.5)*printScale;
#ifdef FILM_DETAIL
  // Develop from the full negative. Mixing two mip levels here blurs the
  // fine labels twice, first in the print and again as it lies on the desk.
  vec2 p=onNegative(uv);
  vec2 halfStep=.25*telescopeZoom/vec2(textureSize(spaceTelescope,0));
  vec2 other=vec2(halfStep.x,-halfStep.y);
  vec4 craft=.25*(textureLod(spaceTelescope,p+halfStep,0.)+textureLod(spaceTelescope,p-halfStep,0.)
                 +textureLod(spaceTelescope,p+other,0.)+textureLod(spaceTelescope,p-other,0.));
#else
  vec4 craft=texture(spaceTelescope,uv);
#endif
  vec3 sky=behind(q-starQ,0.);
  // Earth stands before the remnant.
  sky+=beyondEarth(sky)*printedRemnant*remnant((q-starQ)*printedScale/printScale);
  color=vec4(sky*(1.-craft.a)+craft.rgb,1.);
}`;
