// The dark between things that touch or stand close to each other. It takes the place of light-corners.mjs in clip 4's lens and goes the same way (ground truth ambient occlusion): from each point one looks along a few lines over the surfaces around it and
// adds up how much of the sky above it is open. Here most looks are close to the point, where things touch. All of it is done at half the size, and archive-soft.mjs brings it to the full size, sharp along every edge.
import { Vector2, FloatType, NearestFilter, RedFormat, RGFormat } from '../../vendor/three/0.185.1/three.module.min.js';
import { canvas, pass, still } from '../other-astronomers/light-pass.mjs';

const measure = `
  in vec2 at; out float far_; uniform highp sampler2D depth; uniform vec2 range;
  void main() { float d=texelFetch(depth,ivec2(gl_FragCoord.xy)*2,0).r; far_=range.x*range.y/(range.y-d*(range.y-range.x)); }`;
const look = `
  in vec2 at; out vec4 result; uniform sampler2D distances; uniform vec2 opening, grain; uniform float reach;
  ${still}
  vec3 place(vec2 p) { return vec3((p*2.-1.)*opening,-1.)*textureLod(distances,p,0.).r; }
  float open(float h,float n,float c,float s) { return .25*(c+2.*h*s-cos(2.*h-n)); }
  void main(){
    vec3 p=place(at); float z=-p.z;
    // How far one looks, as a part of the height of the picture.
    float r=min(reach/(2.*opening.y*z),.16);
    if (r<grain.y*1.5) { result=vec4(1.,z,0.,1.); return; }
    vec3 e=place(at+vec2(grain.x,0.))-p, w=p-place(at-vec2(grain.x,0.)), u=place(at+vec2(0.,grain.y))-p, d=p-place(at-vec2(0.,grain.y));
    vec3 n=normalize(cross(abs(e.z)<abs(w.z)?e:w,abs(u.z)<abs(d.z)?u:d)), v=normalize(-p);
    p+=n*z*.0010;
    float turn=still(gl_FragCoord.xy), shift=still(gl_FragCoord.yx+vec2(17.,41.)), seen=0.;
    for (int k=0;k<SLICES;k++) {
      float a=3.1415927/float(SLICES)*(float(k)+turn); vec3 dir=vec3(cos(a),sin(a),0.);
      vec3 side=dir-v*dot(dir,v), axis=normalize(cross(side,v)), m=n-axis*dot(n,axis);
      float size=length(m)+1e-5, cn=clamp(dot(m,v)/size,-1.,1.), angle=sign(dot(side,m))*acos(cn), sn=sin(angle);
      float low0=cos(angle+1.5707963), low1=cos(angle-1.5707963), h0=low0, h1=low1;
      for (int i=0;i<STEPS;i++) {
        // The steps grow, so most of them are close to the point, where things touch.
        float x=(float(i)+shift)/float(STEPS), away=x*x*r+grain.y*1.1; vec2 step_=dir.xy*vec2(opening.y/opening.x,1.)*away;
        vec3 f=place(at+step_)-p, b=place(at-step_)-p; float lf=length(f), lb=length(b);
        h0=max(h0,mix(low0,dot(f,v)/lf,clamp(1.6-1.6*lf*lf/(reach*reach),0.,1.)));
        h1=max(h1,mix(low1,dot(b,v)/lb,clamp(1.6-1.6*lb*lb/(reach*reach),0.,1.)));
      }
      seen+=size*(open(-acos(clamp(h1,-1.,1.)),angle,cn,sn)+open(acos(clamp(h0,-1.,1.)),angle,cn,sn));
    }
    result=vec4(clamp(seen/float(SLICES),0.,1.),z,0.,1.);
  }`;
const even = `
  in vec2 at; out vec4 result; uniform sampler2D rough; uniform vec2 along;
  void main(){
    vec2 here=textureLod(rough,at,0.).rg; float sum=here.r, all=1., leans=textureLod(rough,at+along,0.).g-textureLod(rough,at-along,0.).g; leans=clamp(leans*.5,-.02*here.g,.02*here.g);
    for (int i=-3;i<=3;i++) {
      if (i==0) continue;
      vec2 there=textureLod(rough,at+along*float(i),0.).rg; float w=exp(-float(i*i)*.12-abs(there.g-here.g-leans*float(i))/(.006*here.g+.002));
      sum+=there.r*w; all+=w;
    }
    result=vec4(sum/all,here.g,0.,1.);
  }`;

/** In clip 4's form, for lens.mjs. `distances` are those of everything at half the size, which the gas needs, too. */
export function corners() {
  const distances = canvas({ type:FloatType, format:RedFormat, minFilter:NearestFilter, magFilter:NearestFilter }), first = canvas({ format:RGFormat }), second = canvas({ format:RGFormat }), meter = pass(measure, { depth:null, range:null });
  const looking = [[1, 4], [2, 4], [2, 6]].map(([SLICES, STEPS]) => pass(look, { distances:distances.texture, opening:null, grain:null, reach:1 }, { SLICES, STEPS })), evens = pass(even, { rough:null, along:null });
  let seen;
  return {
    distances:distances.texture, texture:first.texture, passes:() => [meter, ...looking, evens],
    resize(width, height) { for (const target of [distances, first, second]) target.setSize(width >> 1, height >> 1); },
    measure(renderer, depth, camera) {
      seen = { depth, range:new Vector2(camera.near, camera.far) };
      meter.draw(renderer, distances, seen);
    },
    draw(renderer, opening, reach, level) {
      const grain = new Vector2(1/first.width, 1/first.height);
      looking[level].draw(renderer, first, { opening, reach, grain });
      evens.draw(renderer, second, { rough:first.texture, along:new Vector2(grain.x, 0) });
      evens.draw(renderer, first, { rough:second.texture, along:new Vector2(0, grain.y) });
    },
    dispose() { for (const thing of [distances, first, second, meter, ...looking, evens]) thing.dispose(); },
  };
}
