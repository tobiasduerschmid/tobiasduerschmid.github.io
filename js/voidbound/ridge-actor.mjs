import { stance, clothLight } from './ridge-stance.mjs';
import { nightCamera, closeUpStart } from './discovery.mjs';
import { landscapeCamera, uploadMesh, beginShot } from './night-camera.mjs';
import { mandibleShader } from '../face-engine/skeleton.mjs';
import { anatomy } from './young-sophia.mjs';
import { lampLight } from './night-materials.mjs';
import { actorUV } from './ridge-atlas.mjs';
import { hairMotion, setHairWind } from './ridge-hair.mjs';
import { observerLife } from './ridge-life.mjs';
import { faceAt } from './ridge-acting.mjs';
import { createStrands, strandVertex, strandFragment } from './ridge-strands.mjs';
import { ridgeGeometry } from './ridge-geometry.mjs';
import { eyeParts, lidVertex, lashVertex, lidFragment } from './ridge-lids.mjs';
import { oralPart, mouthVertex, mouthFragment } from './ridge-mouth.mjs';
import { actUniforms, setActing, faceVertex, faceFragment } from './ridge-face.mjs';
import { faceMiddle } from './young-sophia.mjs';

// The shot has two lenses. Only the close camera resolves facial muscles.
// Action is a function of recording time so a seek and a replay agree.
const acting = `
float ease(float a,float b) { return smoothstep(a,b,story); }
float hold(float a,float b,float c,float d) { return ease(a,b)-ease(c,d); }
// A single interruption in fixation, a held breath, then recognition.
// Quintic easing carries angular velocity and acceleration through the holds.
float arc(float a,float b) {
  float u=clamp((story-a)/(b-a),0.,1.);
  return u*u*u*(10.+u*(6.*u-15.));
}
float breath() {
  return .65*hold(.1,1.42,1.72,3.5)+.48*hold(3.78,5.31,5.44,7.84)
        +arc(9.53,10.97)-arc(11.46,14.19);
}
`;

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 rest;
layout(location=1) in vec3 control;
layout(location=2) in vec3 localPoint;
${mandibleShader}
uniform float phase;
uniform vec3 life;    // pitch, yaw, sway
uniform vec2 glance;
out vec2 st;
out float edge;
out float lidPull;
flat out vec2 gaze;
out vec3 point;
out vec3 surfaceNormal;
flat out float part;
${nightCamera}
${acting}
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

// Rotate about the child's transverse axis, expressed in this lens.
// A single lift through the base of the skull also carries the ear and roots.
// Small turns about the axis of the neck come on top.
mat3 liftHead() {
  float angle=-.034+.048*arc(9.52,10.81)-.011*arc(11.52,13.31)-life.x;
  return turnAbout(normalize(anatomy[1]),life.y)*turnAbout(normalize(anatomy[0]),angle);
}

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
  float inhale = breath();
  mat3 rotation=liftHead();
  vec3 joint=unproject(vec3(1014.,413.,-27.),true);
  vec3 clavicle=vec3(-1.,-4.6,4.2)*inhale;
  vec3 skull=joint+rotation*(p-joint)+clavicle*.32;
  if (part==1.) {
    // A distant star has one direction in the world. Project that ray
    // back into both orbits as the head lifts, using the globe radius
    // in the same calibrated units as the neutral mesh.
    vec3 star=normalize(vec3(-.47,-.55,.76));
    vec3 direction=transpose(rotation)*star;
    gaze=11.6*length(anatomy[0])*(direction-star).xy+glance;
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
  if (part==3. || part==0. || part==10.) skull += rotation*blownHair(st);
  return skull;
}

${stance}
${strandVertex}
${lashVertex}

void main() {
  part=control.x;
  bool strand=part==10., close=phase>0., onLid=part>=${eyeParts.lid}.;
  st=strand?localPoint.yz:rest.xy;
  gaze=vec2(0.);
  lidPull=part==0. && st.y<${faceMiddle}.?control.y:0.;
  int eye=eyeAt(st.x);
  closing=clamp(lidTurn[eye]/shutTurn,0.,1.);
  surfaceNormal=localPoint;
  vec3 place=onLid?vec3(turnLid(rest,eye,lidTurn[eye]).xy,control.z):rest;
  covered=onLid?turnLid(rest,eye,shutTurn).xy:st;
  vec3 p=strand?strandPoint(close):unproject(place,close);
  if (part==0. && close) {
    p.xy+=lidDrag(lidPull)*(1.-p.z/focal(true));
    p=softTissue(p,control.y);
  }
  if (part==2. && close) p=throat(p);
  lipsNow=part==${oralPart}.?lipsOver(localPoint.xy,rest.x):vec2(0.);
  p=close?nearPose(p):farPose(p);
  point=p;
  gl_Position=expose(p,close);
  edge=strand || onLid?control.y:control.z;
  if (strand) widen(close);
  if (part>=${eyeParts.lash}.) {
    vec3 further=turnLid(rest+2.*normalize(localPoint),eye,lidTurn[eye]);
    lashRibbon(expose(nearPose(unproject(vec3(further.xy,control.z),close)),close));
  }
  gl_Position=offset(gl_Position);
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 st;
in float edge;
in float lidPull;
flat in vec2 gaze;
in vec3 point;
in vec3 surfaceNormal;
flat in float part;
out vec4 color;
uniform sampler2D plate;
uniform float phase;
${nightCamera}
${acting}
${lampLight}
float spot(vec2 d) {return exp(-dot(d,d));}
${actorUV}
${clothLight}
${strandFragment}
${lidFragment}
${actUniforms}
${mouthFragment}
${faceFragment}

void main() {
  if (part==10. || part>=${eyeParts.lash}.) {
    color=part==10. ? strandColour(phase>0.) : lashColour();
    return;
  }
  vec2 q = st;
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
    q.y += 1.52*max(0.,nape-st.y)*smoothstep(1110.,1147.,st.x);
  }
  if (part==1.) {
    vec2 iris = st.x<915.?vec2(841.,251.):vec2(991.,259.);
    q -= gaze*(1.-smoothstep(13.,29.,length(q-iris)));
    // The painting shows the rim of the lid above this height. The
    // eyeball goes on behind it.
    q.y = max(q.y,surfaceNormal.x+1.6);
  }
  vec2 uv=materialUV(q,part,vec2(textureSize(plate,0)));
  vec4 sampleColor=texture(plate,uv);
  float alpha=sampleColor.a;
  vec3 rgb=sampleColor.rgb/max(alpha,.001);
  if (part==${eyeParts.lid}.) rgb=lidColour(edge);
  if (part==1.) rgb*=lidShade(st.y,surfaceNormal.xy);
  float border=surfaceNormal.x;
  if (part==0. && lidPull>0.) {
    vec4 brink=underBrow(vec4(rgb,1.),border);
    rgb=brink.rgb;
    alpha*=brink.a;
  }
  if (part==0. && phase>0.) {
    if (st.y>${faceMiddle}.) alpha*=lipEdge(border);
    else if (lidPull<0.) alpha*=smoothstep(0.,1.2,border);
    rgb=reliefLight(besideCorner(rgb));
  }
  if (part==2. && phase>0.) rgb=throatLight(rgb,buried);
  if (part==${oralPart}.) rgb=inMouth(rgb,st.y,surfaceNormal.xy);
  if (phase>0.) {
    if (part==1.) {
      vec2 delta=q-(st.x<915.?vec2(836.,248.):vec2(984.,257.));
      vec3 light = vec3(.48,.73,1.);
      // The white highlight in the painting is the star. It fades with it.
      vec3 bright = max(vec3(0.),rgb-vec3(.07,.16,.3));
      rgb -= bright*.8*max(0.,1.-act.star)*spot(delta/9.);
      float glint = .1+.45*act.star+.25*matchEye();
      rgb += light*glint*(spot(delta/2.)+.23*spot(delta/5.));
      rgb += light*.21*matchEye()*spot(delta/vec2(8.,1.2));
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
  } else {
    if (part==9.) {
      // The painting shows her coat between the lowest locks. Beyond the
      // edge of the coat, a warm pixel is the light on her hair.
      float hem = 1070.+.42*max(0.,st.y-350.);
      float coat = smoothstep(.015,.072,rgb.r-rgb.b)*(1.-smoothstep(hem,hem+6.,st.x));
      alpha *= 1.-coat;
      // The two highest locks were painted with a shine as pale as the
      // sky. Against the Milky Way her hair has to stay dark.
      rgb *= mix(1.,.36,smoothstep(.08,.3,rgb.b));
    }
    rgb=wideLight(rgb);
  }
  if (alpha<.003) discard;
  color=vec4(rgb,alpha);
}`;

export function createObserver(gl,compile,compact) {
  const landscape=landscapeCamera(gl,compile,compact);
  const pass=compile(gl,fragment,vertex);
  function prepare(close) {
    const mesh=ridgeGeometry(close,compact);
    return {vao:uploadMesh(gl,mesh),ranges:mesh.ranges,strands:createStrands(gl,close,compact)};
  }
  const wide=prepare(false), close=prepare(true);
  return (story,seconds,textures,aside,again) => {
    const closeUp=story>=closeUpStart;
    const model=closeUp ? close : wide;
    const actor=closeUp ? 'wonder' : 'stargazing';
    const phase=closeUp ? 1 : 0;
    landscape(story,seconds,phase,textures,aside,again);
    beginShot(gl,pass,story,seconds,phase,textures,[actor],aside);
    const u=pass.uniforms;
    setHairWind(gl,pass,story);
    const { pitch,yaw,sway,glance }=observerLife(story);
    gl.uniform3f(u.life ??= gl.getUniformLocation(pass.program,'life'),pitch,yaw,sway);
    if (phase) {
      gl.uniformMatrix3fv(u.anatomy ??= gl.getUniformLocation(pass.program,'anatomy'),false,anatomy);
      const { act,gaze,lidTurn,lowerLid }=faceAt(story);
      setActing(gl,pass,act);
      gl.uniform2f(u.glance ??= gl.getUniformLocation(pass.program,'glance'),glance[0]+gaze[0],glance[1]+gaze[1]);
      gl.uniform2fv(u.lidTurn ??= gl.getUniformLocation(pass.program,'lidTurn'),lidTurn);
      gl.uniform3fv(u.lowerLid ??= gl.getUniformLocation(pass.program,'lowerLid'),lowerLid);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    if (phase) gl.clear(gl.DEPTH_BUFFER_BIT);
    const draw=name => {
      const { start,count }=model.ranges[name];
      gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,2*start);
    };
    gl.bindVertexArray(model.vao);
    draw('back');
    model.strands(pass,story);
    if (phase) {
      gl.bindVertexArray(model.vao);
      draw('coat');
      // Lids and teeth lie behind the skin around them. No depth decides
      // here, only the order.
      gl.disable(gl.DEPTH_TEST);
      draw('openings');
      gl.enable(gl.DEPTH_TEST);
      draw('skin');
      gl.disable(gl.DEPTH_TEST);
      draw('lashes');
    }
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ZERO);
  };
}
