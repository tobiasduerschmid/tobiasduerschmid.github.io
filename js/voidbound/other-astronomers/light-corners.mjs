// The distance of everything, at half the size, and from it how much of the open light reaches each place (ground truth ambient occlusion, two slices).
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { canvas, pass, still } from './light-pass.mjs';

/** What is left of light C where OPEN of its surroundings is open. Lit places keep more: the sun does not come from everywhere. */
export const darkened = `
  float darkened(float open,vec3 c,float metres,float shade,float watery,float exposure) {
    float bright=max(c.r,max(c.g,c.b))*exposure;
    return mix(1.,open,shade*(1.-.62*smoothstep(.12,1.1,bright))*exp(-metres*watery));
  }`;

const measure = `
  in vec2 at; out float metres; uniform highp sampler2D depth; uniform vec2 range; uniform float flat_;
  void main(){
    float d=texelFetch(depth,ivec2(gl_FragCoord.xy)*2,0).r;
    metres=flat_>.5?mix(range.x,range.y,d):range.x*range.y/(range.y-d*(range.y-range.x));
  }`;

const look = `
  in vec2 at; out vec4 result;
  uniform sampler2D distances; uniform vec2 opening, grain; uniform float reach;
  ${still}
  vec3 place(vec2 p) { return vec3((p*2.-1.)*opening,-1.)*textureLod(distances,p,0.).r; }
  float open(float h,float n,float c,float s) { return .25*(c+2.*h*s-cos(2.*h-n)); }
  void main(){
    vec3 p=place(at); float z=-p.z;
    float r=reach/(2.*opening.y*z); // of the height of the picture
    r=min(r,.16);
    if (r<grain.y*1.5) { result=vec4(1.,z,0.,1.); return; }
    vec3 e=place(at+vec2(grain.x,0.))-p, w=p-place(at-vec2(grain.x,0.)), u=place(at+vec2(0.,grain.y))-p, d=p-place(at-vec2(0.,grain.y));
    vec3 n=normalize(cross(abs(e.z)<abs(w.z)?e:w,abs(u.z)<abs(d.z)?u:d)), v=normalize(-p);
    p+=n*z*.0012;
    float turn=still(gl_FragCoord.xy), shift=still(gl_FragCoord.yx+vec2(17.,41.)), seen=0.;
    for (int k=0;k<SLICES;k++) {
      float a=3.1415927/float(SLICES)*(float(k)+turn); vec3 dir=vec3(cos(a),sin(a),0.);
      vec3 side=dir-v*dot(dir,v), axis=normalize(cross(side,v)), m=n-axis*dot(n,axis);
      float size=length(m)+1e-5, cn=clamp(dot(m,v)/size,-1.,1.), angle=sign(dot(side,m))*acos(cn), sn=sin(angle);
      float low0=cos(angle+1.5707963), low1=cos(angle-1.5707963), h0=low0, h1=low1;
      for (int i=0;i<STEPS;i++) {
        float x=(float(i)+shift)/float(STEPS); vec2 step_=dir.xy*vec2(opening.y/opening.x,1.)*(x*sqrt(x)*r+grain.y*1.2);
        vec3 f=place(at+step_)-p, b=place(at-step_)-p; float lf=length(f), lb=length(b);
        h0=max(h0,mix(low0,dot(f,v)/lf,clamp(1.6-1.6*lf*lf/(reach*reach),0.,1.)));
        h1=max(h1,mix(low1,dot(b,v)/lb,clamp(1.6-1.6*lb*lb/(reach*reach),0.,1.)));
      }
      seen+=size*(open(-acos(clamp(h1,-1.,1.)),angle,cn,sn)+open(acos(clamp(h0,-1.,1.)),angle,cn,sn));
    }
    result=vec4(clamp(seen/float(SLICES),0.,1.),z,0.,1.);
  }`;

const smooth_ = `
  in vec2 at; out vec4 result; uniform sampler2D rough; uniform vec2 along;
  void main(){
    vec2 here=texture(rough,at).rg; float sum=here.r, all=1.;
    for (int i=-3;i<=3;i++) {
      if (i==0) continue;
      vec2 there=texture(rough,at+along*float(i)).rg;
      float w=exp(-float(i*i)*.12-abs(there.g-here.g)/(.012*here.g+.004));
      sum+=there.r*w; all+=w;
    }
    result=vec4(sum/all,here.g,0.,1.);
  }`;

export function corners(master = false) {
  const distances = canvas({ type:T.FloatType, format:T.RedFormat, minFilter:T.NearestFilter, magFilter:T.NearestFilter });
  const first = canvas({ format:T.RGFormat }), second = canvas({ format:T.RGFormat });
  const meter = pass(measure, { depth:null, range:new T.Vector2(), flat_:0 });
  const looking = [1, master ? 5 : 2].map(SLICES => pass(look, { distances:distances.texture, opening:new T.Vector2(), grain:new T.Vector2(), reach:1 }, { SLICES, STEPS:master ? 9 : 4 }));
  const even = pass(smooth_, { rough:null, along:new T.Vector2() });
  return {
    distances:distances.texture, texture:first.texture,
    resize(width, height) { for (const target of [distances, first, second]) target.setSize(width >> 1, height >> 1); },
    measure(renderer, depth, camera) {
      meter.draw(renderer, distances, { depth, range:new T.Vector2(camera.near, camera.far), flat_:camera.isOrthographicCamera ? 1 : 0 });
    },
    draw(renderer, opening, reach, level) {
      const grain = new T.Vector2(1/first.width, 1/first.height);
      looking[level > 1 ? 1 : 0].draw(renderer, first, { opening, reach, grain });
      even.draw(renderer, second, { rough:first.texture, along:new T.Vector2(grain.x, 0) });
      even.draw(renderer, first, { rough:second.texture, along:new T.Vector2(0, grain.y) });
    },
    dispose() { for (const thing of [distances, first, second, meter, ...looking, even]) thing.dispose(); },
  };
}
