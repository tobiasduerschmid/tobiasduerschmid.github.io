import { nightCamera, closeUpStart } from './discovery.mjs';
import { createAir } from './night-air.mjs';
import { landscapeCamera, uploadMesh, beginShot } from './night-camera.mjs';
import { mandibleShader } from '../face-engine/skeleton.mjs';
import { anatomy, faceMiddle } from './young-sophia.mjs';
import { lampLight } from './night-materials.mjs';
import { actorUV } from './ridge-atlas.mjs';
import { hairMotion, setHairWind } from './ridge-hair.mjs';
import { observerLife } from './ridge-life.mjs';
import { faceAt, bodyAt } from './ridge-acting.mjs';
import { headPose, clavicle, eyeLights } from './ridge-aim.mjs';
import { createStrands, strandVertex, strandFragment } from './ridge-strands.mjs';
import { ridgeGeometry } from './ridge-geometry.mjs';
import { eyeParts, lidVertex, lashVertex, lashHandOver, lidFragment } from './ridge-lids.mjs';
import { oralPart, mouthVertex, mouthFragment } from './ridge-mouth.mjs';
import { actUniforms, setActing, faceVertex, faceFragment } from './ridge-face.mjs';
import { createHillFigure } from './hill-figure.mjs';

// Young Sophia from the front. From behind she is drawn by hill-figure.mjs.
// All acting is a function of recording time, so a seek and a replay agree.

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 rest;
layout(location=1) in vec3 control;
layout(location=2) in vec3 localPoint;
${mandibleShader}
uniform vec3 life;    // pitch, yaw, sway
uniform vec4 body;    // head, breath, lift, find: see bodyAt
uniform mat3 headTurn;
uniform vec3 headShift;
uniform vec2 glance;  // how far both irises have moved
out vec2 st;
out float edge;
flat out vec2 gaze;
out vec3 point;
out vec3 surfaceNormal;
flat out float part;
${nightCamera}
${hairMotion}
mat2 turn(float a) {return mat2(cos(a),sin(a),-sin(a),cos(a));}
mat3 turnAbout(vec3 axis,float angle) {
  float c=cos(angle),s=sin(angle);
  mat3 crossAxis=mat3(0.,axis.z,-axis.y, -axis.z,0.,axis.x, axis.y,-axis.x,0.);
  return c*mat3(1.) + (1.-c)*outerProduct(axis,axis) + s*crossAxis;
}
${actUniforms}
${lidVertex}
${faceVertex}
${mouthVertex}

vec3 nearPose(vec3 p) {
  // The rim and the underlap need the same depth as well as the same
  // motion. Otherwise a turn splits a lock or shears the skin at the ear.
  if (part==2. || part==0.) {
    float nape = smoothstep(956.,1075.,st.x)*smoothstep(395.,512.,st.y)
               * (1.-smoothstep(546.,642.,st.y));
    p = mix(p,unproject(vec3(st,part==0.?67.:64.),true),nape);
  }
  if (part==3. || part==0.) {
    float roots = smoothstep(1250.,1320.,st.x)*(1.-smoothstep(373.,453.,st.y));
    p = mix(p,unproject(vec3(st,part==0.?49.:46.),true),roots);
  }
  // The weight on her legs carries head and shoulders alike. So near, half
  // of it is enough, or the shoulders outrun the breath.
  p.x += .5*life.z;
  vec3 clavicle=vec3(${clavicle.map(v => v.toFixed(1))})*body.y;
  vec3 skull=headTurn*p+headShift;
  if (part==1.) {
    gaze=glance;
    // In a blink the eye dips towards the nose and is back before the lid.
    gaze+=closing*closing*vec2(eyeAt(st.x)==0?.7:-.7,1.1);
  }
  if (part==2.) {
    // Weight turns down the cervical chain. The shoulders only breathe.
    float neck = (1.-smoothstep(538.,651.,st.y))*smoothstep(820.,915.,st.x);
    vec3 shoulder = p+clavicle*(1.-smoothstep(700.,930.,st.y));
    return mix(shoulder,skull,neck);
  }
  if (part==3. || part==10.) {
    // The ends disappear behind the hood. Keep enough length in that
    // occluded section for the entire range of head and shoulder motion.
    skull.y += 60.*smoothstep(403.,647.,st.y);
  }
  if (part==3. || part==0. || part==10.) skull += headTurn*blownHair(st);
  return skull;
}

// A point of the lid, its rim or its lashes, where the lid is now. The brow
// above can pull on it as it does on the skin there.
vec3 lidPlace(vec3 p,int eye) { return vec3(turnLid(p,eye,lidTurn[eye]).xy,control.z)+underLap(); }
vec3 onFace(vec3 place) {
  vec3 p=unproject(place,true);
  p.xy+=muscles(place.xy,0.)*(1.-p.z/focal(true));
  return nearPose(p);
}

${strandVertex}
${lashHandOver}
${lashVertex}

void main() {
  part=control.x;
  bool strand=part==10., onLid=part>=${eyeParts.lid}.;
  gaze=vec2(0.);
  int eye=eyeAt(rest.x);
  closing=clamp(lidTurn[eye]/shutTurn,0.,1.);
  meeting=lidsMeet(eye);
  surfaceNormal=localPoint;
  vec3 place=onLid?lidPlace(rest,eye):rest;
  // The skin of a lid is read where it is now, everything else where the
  // painting has it.
  st=strand?localPoint.yz:part==${eyeParts.lid}.?place.xy:rest.xy;
  covered=part==${eyeParts.lid}.?turnLid(rest,eye,shutTurn).xy:st;
  vec3 p=strand?strandPoint():unproject(place,true);
  if (part==0.) {
    if (st.y<${faceMiddle}.) p.xy+=lowerLidMove(control.y)*(1.-p.z/focal(true));
    p=softTissue(p,control.y);
  }
  if (part==2.) p=throat(p);
  lipsNow=part==${oralPart}.?lipsOver(localPoint.xy,rest.x):vec4(0.);
  p=onLid?onFace(place):nearPose(p);
  point=p;
  gl_Position=expose(p,true);
  edge=strand || onLid?control.y:control.z;
  if (strand) widen();
  if (part>=${eyeParts.lash}.) lashRibbon(expose(onFace(lidPlace(rest+2.*normalize(localPoint),eye)),true));
  gl_Position=offset(gl_Position);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 st;
in float edge;
flat in vec2 gaze;
in vec3 point;
in vec3 surfaceNormal;
flat in float part;
out vec4 color;
uniform sampler2D plate;
uniform float count;  // how far the star has dimmed, 0 to 1
${nightCamera}
${lampLight}
float spot(vec2 d) {return exp(-dot(d,d));}
${actorUV}
${strandFragment}
${lashHandOver}
${lidFragment}
${actUniforms}
${mouthFragment}
${faceFragment}

void main() {
  if (part==10. || part>=${eyeParts.lash}.) {
    color=part==10. ? strandColour() : lashColour();
    return;
  }
  vec2 q = st, dx = dFdx(st), dy = dFdy(st);
  vec2 onBall = st;
  float buried = -99.;
  if (part==2.) {
    // Skin above the first neck row is hidden in the capture. Continue
    // the throat material under the jaw so a nod cannot expose a ghost.
    float jaw = 573.-.0013*pow(max(0.,st.x-929.),2.);
    // The hair at the nape continues under the ear. Sample the
    // return of that lock without picking up the ear a second time.
    float nape = 520.-.0038*(st.x-1166.)*(st.x-1166.);
    buried = (jaw-st.y)*(1.-smoothstep(984.,1052.,st.x));
    q.y += max(0.,buried);
    // The lock beside the throat leans, so it goes on slanting.
    q.x -= .55*max(0.,buried)*(1.-smoothstep(826.,843.,st.x));
    q.y += 1.52*max(0.,nape-st.y)*smoothstep(1110.,1147.,st.x);
  }
  if (part==1.) {
    // Towards the corners and the lower lid the painted eyeball rests, or
    // its turn would pull painted skin into the eye.
    vec2 iris = st.x<915.?vec2(841.,251.):vec2(991.,259.);
    q -= gaze*(1.-smoothstep(13.,29.,length(q-iris)))*smoothstep(0.,6.,surfaceNormal.y-q.y);
    onBall = q;
    // The painting shows the rim of the lid above this height. The
    // eyeball goes on behind it.
    q.y = max(q.y,min(surfaceNormal.x+1.6,surfaceNormal.y-1.2));
  }
  vec2 uv=materialUV(q,part,vec2(textureSize(plate,0)));
  vec4 sampleColor=texture(plate,uv);
  float alpha=sampleColor.a;
  vec3 rgb=sampleColor.rgb/max(alpha,.001);
  if (part==${eyeParts.lid}.) rgb=lidGrain(rgb,dx,dy);
  if (part==${eyeParts.fringe}.) alpha*=fringeCover(edge,surfaceNormal.x);
  // The rims of shut lids lie on each other.
  if (part==${eyeParts.rim}.) alpha*=1.-meeting;
  if (part==1.) {
    rgb*=lidShade(st.y,surfaceNormal.xy);
    alpha=1.;
  }
  float border=surfaceNormal.x;
  if (part==0.) alpha*=st.y>${faceMiddle}. ? lipEdge(border) : smoothstep(0.,1.,border);
  if ((part==0. || part==${eyeParts.lid}.)) rgb=reliefLight(rgb);
  if (part==2.) {
    alpha*=lockEnd();
    rgb=throatLight(rgb,buried);
  }
  if (part==${oralPart}.) rgb=inMouth(rgb,surfaceNormal.xy,dx,dy);
  if (part==1.) {
    float star=1.-.8*count;
    vec2 delta=q-(st.x<915.?${eyeLights.map(place => `vec2(${place.map(v => v.toFixed(1))})`).join(':')});
    vec3 light = vec3(.48,.73,1.);
    // The white highlight in the painting is the star. It fades with it, and
    // gives way to a round point with fine rays, as the next shot shows it.
    float match = matchEye();
    vec3 bright = max(vec3(0.),rgb-vec3(.07,.16,.3));
    rgb -= bright*mix(.8*(1.-star),.96,match)*spot(delta/9.);
    rgb += light*(.1+.45*star)*(spot(delta/2.)+.23*spot(delta/5.));
    delta += onBall-q;
    float rays = spot(delta/vec2(14.,.6))+.7*spot(delta/vec2(.6,10.));
    vec3 spark = vec3(.86,.97,1.)*(1.3*spot(delta/2.1)+.3*spot(delta/5.5)+.3*rays);
    // Towards the rim of the lid the ball turns away from the light.
    spark *= smoothstep(0.,7.,st.y-surfaceNormal.x);
    rgb += (1.-rgb)*(1.-exp(-match*star*spark));
  }
  if (part==0.) {
    alpha *= smoothstep(0.,12.,st.y);
    float underEar = smoothstep(993.,1110.,st.x)*(1.-smoothstep(1226.,1306.,st.x));
    alpha *= 1.-underEar*smoothstep(519.,526.,st.y);
    alpha *= 1.-smoothstep(548.,576.,st.y)*(1.-smoothstep(790.,812.,st.x));
  }
  // A soft return from below the eyepiece reaches the left cheek
  // and collar. Preserve the cool skylight across the brow and eyes.
  vec3 bounce=vec3(1.,.41,.095)*flame()*spot((point.xy-vec2(-176.,135.))/vec2(213.,230.));
  rgb+=(1.-rgb)*bounce*(.034+.35*rgb.r);
  rgb *= 1.+vec3(1.45,.85,.47)*spot((st-vec2(1120.,589.))/vec2(183.,228.))*(flame()-.965);
  if (alpha<.003) discard;
  color=vec4(rgb,alpha);
}`;

export function createObserver(gl,compile,compact) {
  const airNow=createAir();
  const landscape=landscapeCamera(gl,compile,compact);
  const pass=compile(gl,fragment,vertex);
  const mesh=ridgeGeometry(compact), vao=uploadMesh(gl,mesh), strands=createStrands(gl,compact);
  const figure=createHillFigure(gl,compile,compact);

  function fromBehind(story,seconds,count,textures,aside,again,fine) {
    const air=airNow(story,seconds);
    if (!again) figure.prepare(story,air);
    landscape(story,seconds,count,0,textures,aside,again,air,fine);
    figure.draw(story,air,aside);
  }

  function fromFront(story,seconds,count,textures,aside,again) {
    landscape(story,seconds,count,1,textures,aside,again);
    beginShot(gl,pass,story,seconds,1,textures,['wonder'],aside);
    const u=pass.uniforms;
    setHairWind(gl,pass,story);
    const { pitch,yaw,sway }=observerLife(story), { head,breath,lift,find }=bodyAt(story);
    gl.uniform3f(u.life ??= gl.getUniformLocation(pass.program,'life'),pitch,yaw,sway);
    gl.uniform4f(u.body ??= gl.getUniformLocation(pass.program,'body'),head,breath,lift,find);
    gl.uniform1f(u.count ??= gl.getUniformLocation(pass.program,'count'),count);
    const { turn,shift,gaze }=headPose(story);
    gl.uniformMatrix3fv(u.headTurn ??= gl.getUniformLocation(pass.program,'headTurn'),false,turn);
    gl.uniform3f(u.headShift ??= gl.getUniformLocation(pass.program,'headShift'),...shift);
    gl.uniformMatrix3fv(u.anatomy ??= gl.getUniformLocation(pass.program,'anatomy'),false,anatomy);
    const { act,lidTurn,lowerLid }=faceAt(story);
    setActing(gl,pass,act);
    gl.uniform2f(u.glance ??= gl.getUniformLocation(pass.program,'glance'),...gaze);
    gl.uniform2fv(u.lidTurn ??= gl.getUniformLocation(pass.program,'lidTurn'),lidTurn);
    gl.uniform3fv(u.lowerLid ??= gl.getUniformLocation(pass.program,'lowerLid'),lowerLid);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const draw=name => {
      const range=mesh.ranges[name];
      gl.drawElements(gl.TRIANGLES,range.count,gl.UNSIGNED_SHORT,2*range.start);
    };
    gl.bindVertexArray(vao);
    draw('back');
    strands(pass,story);
    gl.bindVertexArray(vao);
    draw('coat');
    // Lids and teeth lie behind the skin around them. No depth decides
    // here, only the order.
    gl.disable(gl.DEPTH_TEST);
    draw('openings');
    gl.enable(gl.DEPTH_TEST);
    draw('skin');
    gl.disable(gl.DEPTH_TEST);
    draw('lashes');
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ZERO);
  }

  const observe=(story,...shot) => (story>=closeUpStart ? fromFront : fromBehind)(story,...shot);
  // The programs that the first picture does not use yet.
  observe.later=[pass,...landscape.later];
  return observe;
}
