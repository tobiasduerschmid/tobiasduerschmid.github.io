import { stance, clothLight } from './ridge-stance.mjs';
import { nightCamera, closeUpStart } from './discovery.mjs';
import { landscapeCamera, uploadMesh, beginShot } from './night-camera.mjs';
import { mandibleShader } from '../face-engine/skeleton.mjs';
import { anatomy } from './young-sophia.mjs';
import { lampLight } from './night-materials.mjs';
import { actorUV } from './ridge-atlas.mjs';
import { ridgeGeometry } from './ridge-geometry.mjs';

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
float lids() { return hold(9.33,9.405,9.442,9.605); }
float notice() { return arc(9.51,10.04)-.66*arc(10.4,11.49); }
float wonder() { return arc(10.69,11.76)-.55*arc(12.07,13.71); }
float delight() { return arc(11.32,12.92); }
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
out vec2 st;
out float edge;
out float eyeHeight;
flat out vec2 gaze;
out vec3 point;
out vec3 surfaceNormal;
flat out float part;
${nightCamera}
${acting}
mat2 turn(float a) {return mat2(cos(a),sin(a),-sin(a),cos(a));}
float pad(vec2 d) {return exp(-dot(d,d));}

vec3 face(vec3 p) {
  float find=notice(), wonderment=wonder(), smile=delight();
  // She checks the dimming, then finds the light again. At contact all
  // other deformation uses the CLOSED position of both lids so the brow
  // and cheek cannot separate their rims. The eye stays still beneath.
  float focus=.07*(1.-ease(9.35,9.45));
  float closure=mix(focus-.058*find-.069*wonderment+.038*smile,1.,lids());
  float travel = control.y*closure;
  p.y += travel*(1.-p.z/focal(true));
  vec2 skin = st+vec2(0.,travel);
  eyeHeight = st.y+control.y*max(0.,closure);
  float farBrow = pad((skin-vec2(851.,191.))/vec2(46.,31.));
  float nearBrow = pad((skin-vec2(999.,194.))/vec2(53.,31.));
  p.y -= (farBrow+nearBrow)*(4.2*find+5.6*wonderment-18.*focus-1.6*smile);
  p.y -= nearBrow*1.85*(arc(9.69,10.49)-arc(11.05,12.18));

  // The zygomatic pull develops after the jaw drops. Let the cheek
  // rise towards the eye and pull each lip corner out from the teeth.
  float cheek = pad((skin-vec2(1010.,359.))/vec2(68.,57.));
  float farLip = pad((skin-vec2(816.,432.))/vec2(22.,30.));
  float nearLip = pad((skin-vec2(938.,440.))/vec2(32.,36.));
  float outside = smoothstep(25.,60.,abs(skin.x-873.));
  p.y -= smile*(3.9*cheek+outside*(4.*farLip+6.8*nearLip));
  p.x += smile*outside*(4.7*nearLip-3.2*farLip);
  p.z += 2.7*cheek*smile;
  float open = -.009+.026*arc(9.69,11.19)-.011*arc(11.89,13.25);
  p += control.z*hingeTravel(localPoint,open,0.,0.);
  return p;
}

// Rotate about the child's transverse axis, expressed in this lens.
// A single lift through the base of the skull also carries the ear and roots.
mat3 liftHead() {
  vec3 axis=normalize(anatomy[0]);
  float angle=-.034+.048*arc(9.52,10.81)-.011*arc(11.52,13.31);
  float c=cos(angle),s=sin(angle);
  mat3 crossAxis=mat3(0.,axis.z,-axis.y, -axis.z,0.,axis.x, axis.y,-axis.x,0.);
  return c*mat3(1.) + (1.-c)*outerProduct(axis,axis) + s*crossAxis;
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
    gaze=11.6*length(anatomy[0])*(direction-star).xy;
  }
  if (part==2.) {
    // Weight turns down the cervical chain. The shoulders only breathe.
    float neck = (1.-smoothstep(538.,651.,st.y))*smoothstep(820.,915.,st.x);
    vec3 shoulder = p+clavicle*(1.-smoothstep(700.,930.,st.y));
    return mix(shoulder,skull,neck);
  }
  if (part==3.) {
    // The ends disappear behind the hood. Keep enough length in that
    // occluded section for the entire range of head and shoulder motion.
    skull.y += 103.*smoothstep(403.,647.,st.y)*(1.-smoothstep(1460.,1535.,st.x));
    float wind = .67*sin(3.2*story)+.33*sin(5.2*story+1.7);
    float s = smoothstep(1332.,1620.,st.x);
    float bend = s*(sin(3.2*story-3.8*s)+.43*sin(4.9*story-4.6*s));
    skull += vec3(5.*wind*s,14.*bend,22.*s*wind);
  }
  return skull;
}

${stance}

void main() {
  st=rest.xy;
  part=control.x;
  eyeHeight=0.;
  gaze=vec2(0.);
  bool close=phase>0.;
  vec3 p=unproject(rest,close);
  surfaceNormal=localPoint;
  if (part<2.) p=face(p);
  p=close?nearPose(p):farPose(p);
  point=p;
  gl_Position=expose(p,close);
  edge=part<2.?localPoint.x:control.z;
}`;

const fragment = `#version 300 es
precision highp float;
in vec2 st;
in float edge;
in float eyeHeight;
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

void main() {
  vec2 q = st;
  if (part==2.) {
    // Skin above the first neck row is hidden in the capture. Continue
    // the throat material under the jaw so a nod cannot expose a ghost.
    float jaw = 573.-.0013*pow(max(0.,st.x-929.),2.);
    // The hair at the nape continues under the ear. Sample the
    // return of that lock without picking up the ear a second time.
    float nape = 520.-.0038*(st.x-1166.)*(st.x-1166.);
    q.y += max(0.,jaw-st.y)*(1.-smoothstep(984.,1052.,st.x));
    q.y += 1.52*max(0.,nape-st.y)*smoothstep(1110.,1147.,st.x);
  }
  if (part==1.) {
    q.y = eyeHeight;
    vec2 iris = st.x<915.?vec2(841.,251.):vec2(991.,259.);
    q -= gaze*(1.-smoothstep(13.,29.,length(q-iris)));
  }
  vec2 uv=materialUV(q,part,vec2(textureSize(plate,0)));
  vec4 sampleColor=texture(plate,uv);
  float alpha=sampleColor.a;
  vec3 rgb=sampleColor.rgb/max(alpha,.001);
  if (phase>0.) {
    if (part==1.) {
      vec2 delta=q-(st.x<915.?vec2(836.,248.):vec2(984.,257.));
      vec3 light = vec3(.48,.73,1.);
      float glint = .15+.2*notice()+.28*wonder()+.35*matchEye();
      rgb += light*glint*(spot(delta/2.)+.23*spot(delta/5.));
      rgb += light*.21*matchEye()*spot(delta/vec2(8.,1.2));
    }
    if (part==3. || part==0.) {
      // Preserve the fine, backlit hairs on the windward edge.
      float back = smoothstep(401.,577.,st.y);
      float fringe = smoothstep(1303.,1338.,st.x-92.*back);
      float lit = smoothstep(.002,.092,rgb.r-rgb.b*.59);
      if (part==3.) {
        alpha *= 1.-smoothstep(735.,780.,st.y)*smoothstep(1460.,1530.,st.x);
        alpha *= smoothstep(228.,278.,st.y);
      }
      alpha *= mix(1.,lit,fringe);
    }
    if (part==0.) {
      // Separate the fine strands on the blue side from the distant
      // valley without cutting through the moonlit cheek.
      float crown = 38.+.00179*(st.x-1045.)*(st.x-1045.);
      float flyaways = smoothstep(.007,.078,rgb.r-rgb.b*.32);
      alpha *= mix(flyaways,1.,smoothstep(crown-8.,crown+21.,st.y))*smoothstep(0.,12.,st.y);
      float underEar = smoothstep(993.,1110.,st.x)*(1.-smoothstep(1226.,1306.,st.x));
      alpha *= 1.-underEar*smoothstep(519.,526.,st.y);
      float temple = 806.-32.*smoothstep(202.,336.,st.y)+25.*smoothstep(430.,521.,st.y);
      float core = smoothstep(temple-19.,temple+4.,st.x);
      float strand = smoothstep(-.012,.046,rgb.r-.69*rgb.b);
      float skin = smoothstep(.24,.39,rgb.r);
      float fine = max(strand,skin)*smoothstep(712.,777.,st.x);
      alpha *= mix(fine,1.,core)*smoothstep(0.,.25,edge);
    }
    // A soft return from below the eyepiece reaches the left cheek
    // and collar. Preserve the cool skylight across the brow and eyes.
    vec3 bounce=vec3(1.,.41,.095)*flame()*spot((point.xy-vec2(-176.,135.))/vec2(213.,230.));
    rgb+=(1.-rgb)*bounce*(.034+.35*rgb.r);
    rgb *= 1.+vec3(1.45,.85,.47)*spot((st-vec2(1120.,589.))/vec2(183.,228.))*(flame()-.965);
  } else {
    if (part==9.) {
      float coat = smoothstep(.015,.072,rgb.r-rgb.b);
      alpha *= (1.-coat)*(1.-smoothstep(.065,.225,rgb.b));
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
    return {vao:uploadMesh(gl,mesh),count:mesh.indices.length};
  }
  const wide=prepare(false), close=prepare(true);
  return (story,seconds,textures) => {
    const closeUp=story>=closeUpStart;
    const model=closeUp ? close : wide;
    const actor=closeUp ? 'wonder' : 'stargazing';
    const phase=closeUp ? 1 : 0;
    landscape(story,seconds,phase,textures);
    beginShot(gl,pass,story,seconds,phase,textures,[actor]);
    const u=pass.uniforms;
    if (phase) gl.uniformMatrix3fv(u.anatomy ??= gl.getUniformLocation(pass.program,'anatomy'),false,anatomy);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    if (phase) gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(model.vao);
    gl.drawElements(gl.TRIANGLES,model.count,gl.UNSIGNED_SHORT,0);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ZERO);
  };
}
