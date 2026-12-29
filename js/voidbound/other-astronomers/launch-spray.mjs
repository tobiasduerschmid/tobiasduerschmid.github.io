// Water that is thrown up and falls: the crown that the nose tears out of the sea, what the hull carries along and loses, and the mist of it.
// Sheets and drops follow the same laws: thrown at a certain moment with a certain speed, slowed by the air, pulled down. So every second can be opened directly.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { seaMotion } from '../film-swell.mjs';
import { airOf, skyOf } from './launch-air.mjs';
import { moments, waterRate, gravity } from './launch-path.mjs';
import { starLight, jetSpill } from './launch-sea.mjs';
import { sequence } from './sea.mjs';
import { opticsSize } from './light-fineness.mjs';
import { engrave } from './surface-detail.mjs';

const law = /* glsl */`
  ${seaMotion}
  uniform sampler2D ripples; uniform float seconds, shift; uniform vec3 eye;
  const float nose=${moments.nose.toFixed(4)}, free=${moments.free.toFixed(4)}, rise=${(moments.nose - moments.free).toFixed(4)};
  const float foot=${moments.foot.toFixed(6)}, rate=${waterRate.toFixed(4)};
  float risingHull(float t){ float s=max(t-free,0.)/rise; return -90.+45.*s*s*s; }
  float vesselSpeed(float t){ float s=max(t-free,0.)/rise; return 135.*s*s/rise; }
  float hullAt(float y){ float u=clamp((y+45.)/90.,0.,1.); return 7.25*pow(max(sin(3.14159*pow(u,.80)*.90+.24),0.),.62)*(1.-smoothstep(.93,1.,u)*.8); }
  float ruffle(vec2 q){ return textureLod(ripples,q,0.).z; }
  // Where something is that left the place P with the speed V so many seconds ago, and how fast it is now.
  vec3 thrown(vec3 p,vec3 v,float age,float drag,out vec3 now){
    // Physical seconds for gravity and drag. The projected motion and
    // shutter duration below are measured in screen time.
    age*=rate;
    float e=exp(-drag*age); vec3 fall=vec3(0.,-${gravity.toFixed(2)}/drag,0.);
    now=(fall+(v-fall)*e)*rate; return p+fall*age+(v-fall)*(1.-e)/drag;
  }
  // Sample once at detachment. Airborne drops keep that launch height
  // even when a trough has since moved under them.
  float surfaceAtBirth(vec3 p,float sinceBreach){
    vec2 slope;
    float crest;
    return orbitAt(vec3(p.x,0.,p.z),0.,sinceBreach*rate,slope,crest).y;
  }
  // The crown: thrown up all round the nose. Where the sea was a little thicker it flies farther: those are the fingers.
  void crown(float round_,float born,float loose,out vec3 p,out vec3 v){
    vec2 out_=vec2(cos(round_),sin(round_)); float finger=ruffle(out_*.60+vec2(.1,born*.08)), small=ruffle(out_*2.3+vec2(.5,born*.21)), k=born/.62;
    float up=mix(21.,8.,sqrt(k))*(.13+2.26*finger*finger+.36*small);
    float wide=mix(4.3,7.5,k)*(.43+1.11*small+.34*finger);
    float r=hullAt(-risingHull(nose+born))+.5; p=vec3(out_.x*r,1.6*(1.-k),out_.y*r); v=vec3(out_.x*wide,up,out_.y*wide)*(1.+loose);
    p.y+=surfaceAtBirth(p,born);
  }`;

const lit = /* glsl */`
  ${airOf}
  ${skyOf}
  ${jetSpill}
  // The full vessel stands before the sun of what flies behind it, and lets only a part of the light through.
  float openAt(vec3 p){
    vec2 s=normalize(toSun.xz); float before=dot(p.xz,s), beside=abs(p.x*s.y-p.z*s.x);
    return mix(1.,.10,(1.-smoothstep(5.,9.,beside))*(1.-smoothstep(-3.,3.,before)));
  }
  // Drops send the light of a low sun mostly forwards: seen against it they burn, seen with it they are white and still.
  vec3 sprayLight(vec3 way,float thin,float open_){
    vec3 sun=sunLight*${starLight.toFixed(1)}*sunLeftAt(.02,toSun.y); float c=dot(way,toSun);
    float ahead=.043/pow(1.36-1.2*c,1.5)*mix(.35,2.34,thin)+.029;
    return sun*ahead*open_*vec3(1.,.85,.67)+airAt(vec3(0.,1.,0.))*vec3(.28,.43,.74)+airAt(normalize(vec3(-toSun.x,.25,-toSun.z)))*.24;
  }`;

const blend = { transparent:true, depthWrite:false, blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor, glslVersion:T.GLSL3 };

/** Single drops and tufts of drops, drawn out along their way as a lens sees them that is open for a fiftieth of a second. */
function drops(count, {uniforms,ocean}) {
  const random = sequence(911), shape = new T.InstancedBufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  for (const name of ['own', 'more']) shape.setAttribute(name, new T.InstancedBufferAttribute(Float32Array.from({ length:count*4 }, random), 4));
  shape.instanceCount = count;
  const mesh = new T.Mesh(shape, new T.ShaderMaterial({
    ...blend, uniforms, defines:ocean.defines,
    vertexShader:`
      in vec4 own, more; out vec2 at; out vec4 look; out vec3 way, where;
      ${law}
      void main(){
        vec3 p, v, now; float born, drag, size, faint=1., tuft=step(.62,more.w);
        if(own.x<.50){
          born=.62*own.y*own.y-.03; crown(own.z*6.28318,max(born,0.),(more.x-.5)*.34,p,v); v.xz+=(more.yz-.5)*2.5; born+=nose;
        } else if(own.x<.68){
          // Along the hull while it slides out of the sea.
          born=mix(nose,foot,own.y); float a=own.z*6.28318, r=hullAt(-risingHull(born))+.25; vec2 o=vec2(cos(a),sin(a)); float f=ruffle(o*.8+born*.3);
          p=vec3(o.x*r,.4,o.y*r); p.y+=surfaceAtBirth(p,born-nose); v=vec3(o.x,0.,o.y)*(1.+4.6*more.x*more.x)+vec3(0.,(3.+14.*f*more.y),0.);
        } else {
          // What the hull has carried up and loses again, in strands.
          born=mix(nose+.06,foot,own.y); float a=(floor(own.z*46.)+.5+(more.x-.5)*.5)/46.*6.28318, high=risingHull(born), rel=mix(max(-44.,-high),43.5,pow(more.y,1.5)), r=hullAt(rel)+.12; vec2 o=vec2(cos(a),sin(a));
          p=vec3(o.x*r,high+rel,o.y*r); float s=vesselSpeed(born)/rate; v=vec3(o.x,0.,o.y)*(.37+1.5*more.z*more.z)+vec3(0.,s*(.93-.30*more.z),0.); faint=.49*exp(-(born-nose)*1.1);
        }
        float age=seconds-born; drag=mix(.25,1.5,pow(fract(own.w*7.3),2.)); size=mix(.026+.07*own.w*own.w,.093+.64*own.w*own.w,tuft)*(1.+age*mix(.1,1.6,tuft));
        p=thrown(p,v,max(age,0.),drag*.55,now);
        vec3 seen=p-vec3(0.,shift,0.); vec4 e=viewMatrix*vec4(seen,1.); vec3 ev=mat3(viewMatrix)*now; float z=-e.z;
        vec2 along=ev.xy-e.xy/z*ev.z*-1.; float fast=length(along), wide=max(size,z*.00075); along=fast>.1?along/fast:vec2(0.,1.);
        float stretch=wide+min(fast,60.)*.011; at=position.xy; vec2 q=along*position.y*stretch+vec2(along.y,-along.x)*position.x*wide;
        e.xy+=q; gl_Position=projectionMatrix*e;
        way=normalize(p-eye); where=p; float thin=(size*size)/(wide*wide)*wide/stretch;
        look=vec4(faint*mix(min(1.,thin*1.6),.173*wide/stretch*exp(-age*.88),tuft)*step(0.,age)*smoothstep(-.3,.3,p.y)*(1.-smoothstep(1.7,2.6,age)),tuft,own.w*37.,own.z*19.);
        if(age<0.||look.x<.002) gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader:`
      in vec2 at; in vec4 look; in vec3 way, where; out vec4 color; uniform sampler2D ripples;
      ${lit}
      void main(){
        float r=dot(at,at), a=max(1.-r,0.); a*=a;
        float torn=texture(ripples,at*vec2(.11,.05)+look.zw*.1).z; a*=mix(1.,smoothstep(.25,.8,torn+.25*(1.-r)),look.y);
        a*=look.x; vec3 glow=sprayLight(way,mix(1.,.3,look.y),openAt(where))+lightFromJet(where);
        color=vec4(glow*a*mix(1.35,1.,look.y),a);
        ${engrave(`
          // One side of a stretched drop reflects dawn, the other refracts it.
          float focused=(1.-look.y)*(1.-smoothstep(.3,1.,length(fwidth(at))));
          float crescent=exp(-47.*(r-.62)*(r-.62))*max(.06,at.y-at.x);
          vec3 glint=sunLight*sunLeftAt(.02,toSun.y)*openAt(where);
          color.rgb+=glint*focused*look.x*(.64*crescent+.21*exp(-r*5.));
        `)}
      }`,
  }));
  return mesh;
}

/** A thin skin of water between the drops: the crown while it is still whole, and what runs down the hull. It tears where it gets thin. */
function sheet(kind, {uniforms,ocean}) {
  const around = opticsSize(320,896), along = opticsSize(60,200), shape = new T.PlaneGeometry(1, 1, around, along);
  return new T.Mesh(shape, new T.ShaderMaterial({
    ...blend, uniforms, side:T.DoubleSide,
    vertexShader:`
      out vec3 place; out vec4 sheet; ${law}
      void main(){
        float round_=uv.x*6.28318; vec3 p, v, now;
        #ifdef CROWN
          float born=.62*uv.y*uv.y, age=max(seconds-nose-born,0.); crown(round_,born,0.,p,v); p=thrown(p,v,age,.22,now);
          // The water tears into droplets as it stretches. Fade both free
          // edges of the sheet before its last row can hang in mid-air.
          float ends=smoothstep(.0,.18,uv.y)*(1.-smoothstep(.71,1.,uv.y));
          float intact=smoothstep(0.,.035,age)*(1.-smoothstep(.16,.59,age));
          sheet=vec4(uv.x*3.,born*1.6,age*(1.+2.4*(1.-uv.y)),ends*intact);
        #else
          // The part of the hull that is out of the water, and how long it has been out.
          float high=risingHull(min(seconds,foot)), low=max(-44.,-high), rel=mix(low,44.6,uv.y), out_=max(seconds-(free+rise*pow(max(90.-rel,0.)/45.,.33333)),0.);
          vec2 o=vec2(cos(round_),sin(round_)); float f=ruffle(o*.7+vec2(0.,rel*.004));
          p=vec3(o.x,0.,o.y)*(hullAt(rel)*1.02+.22+out_*(.4+2.8*f*f)); p.y=high+rel-min(out_*out_*3.,9.)*f;
          // When the stern clears the surface, the last wet film detaches.
          float age=max(seconds-foot,0.);
          p=thrown(p,vec3(0.,vesselSpeed(foot)*.84/rate,0.),age,.25,now);
          float film=(1.-smoothstep(40.,44.,rel))*(1.-smoothstep(0.,.13,age));
          sheet=vec4(uv.x*7.,rel*.018+out_*.9,.62+out_*1.5,film);
        #endif
        place=p; gl_Position=projectionMatrix*viewMatrix*vec4(p-vec3(0.,shift,0.),1.);
      }`,
    fragmentShader:`
      in vec3 place; in vec4 sheet; out vec4 color; uniform sampler2D ripples; uniform vec3 eye;
      ${lit}
      void main(){
        vec3 way=normalize(place-eye), n=normalize(cross(dFdx(place),dFdy(place))); if(dot(n,way)>0.) n=-n;
        vec3 a=texture(ripples,sheet.xy*vec2(1.,.55)).xyz, b=texture(ripples,sheet.xy*vec2(3.1,1.2)+.3).xyz, c=texture(ripples,sheet.xy*vec2(9.,2.7)+.6).xyz;
        float thick=a.z*.55+b.z*.33+c.z*.2;
        #ifdef CROWN
          // Break long fingers at a world scale even when the original
          // patch of water has been pulled several metres across.
          float web=texture(ripples,place.xz*.071+place.y*vec2(.037,-.061)).z;
          thick+=.43*(web-.5);
        #endif
        float holes=smoothstep(.10,.34,thick-.22-.30*sheet.z)*sheet.w*smoothstep(-.4,.5,place.y);
        if(holes<.004) discard;
        n=normalize(n+.8*vec3(a.x-.5+c.x-.5,b.y-.5,a.y-.5+c.y-.5)); float facing=clamp(dot(n,-way),0.,1.), f=.02+.98*pow(1.-facing,5.);
        vec3 bright=reflect(way,n), sun=sunLight*${starLight.toFixed(1)}*sunLeftAt(.02,toSun.y);
        vec3 through=refract(way,n,.8); float ahead=pow(max(dot(normalize(way+n*.35),toSun),0.),6.);
        float white=smoothstep(.42,.75,c.z+.25*b.z)*.6;
        vec3 water=vec3(.05,.24,.18)*(airAt(vec3(0.,1.,0.))*1.1+sun*.10)+sun*vec3(.85,.80,.55)*ahead*.22*openAt(place)+airAt(normalize(vec3(bright.x,max(bright.y,.03),bright.z)))*f+sun*pow(max(dot(bright,toSun),0.),90.)*1.5;
        vec3 light=mix(water,sprayLight(way,.3,openAt(place)),white); float cover=holes*mix(.42+.5*f,.85,white);
        ${engrave(`
          float torn=holes*(1.-smoothstep(.09,.77,holes));
          vec3 bend=airAt(normalize(vec3(through.x,max(through.y,.02),through.z)));
          light+=bend*(1.-f)*.19+sun*openAt(place)*torn*(.15+.55*a.z);
        `)}
        color=vec4((light+lightFromJet(place)*(.2+.8*white))*cover,cover);
      }`,
    defines:kind === 'crown' ? { ...ocean.defines,CROWN:1 } : ocean.defines,
  }));
}

const many = opticsSize(64000,93600);

export function createSpray(sea) {
  const root = new T.Group(), parts = [sheet('hull', sea), sheet('crown', sea), drops(many, sea)];
  parts.forEach((part, i) => { part.frustumCulled = false; part.renderOrder = 7 + i*.1; });
  root.add(...parts);
  return { root, update(t, fineness) { parts[2].geometry.instanceCount = [.15, .28, 1][fineness]*many;
    parts[0].visible = fineness > 1; root.visible = t > moments.nose - .1 && t < moments.nose + 3.6; parts[1].visible = t < moments.nose + 1.25; } };
}
