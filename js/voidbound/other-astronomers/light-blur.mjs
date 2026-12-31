// Depth of field. Every point out of focus becomes a round disc, as large as a real lens would make it. Near and far are gathered apart:
// what is sharp never bleeds into the blur behind it, and what is near and blurred lies softly over what is sharp.
import * as T from '../../vendor/three/0.185.1/three.module.min.js';
import { darkened } from './light-corners.mjs';
import { canvas, pass, recoverLight, still } from './light-pass.mjs';

/** Signed radius in picture heights. The lens holds focus distance, strength, radius limit and focus width. */
export const disc = `
  float disc(float metres,vec4 lens) {
    float offset=1.-lens.x/max(metres,.001);
    // Expand the focal range in dioptres. By twice the focus distance
    // the original aperture alone determines the size of every highlight.
    float width=mix(lens.w,1.,smoothstep(.25,.5,abs(offset)));
    return clamp(lens.y*offset/width,-lens.z,lens.z);
  }`;

const halve = `
  in vec2 at; out vec4 light; uniform sampler2D picture,distances,corners_,air_; uniform vec4 lens; uniform float height,shade,watery,haze,exposure;
  ${disc}
  ${darkened}
  ${recoverLight}
  void main(){
    ivec2 p=ivec2(gl_FragCoord.xy)*2;
    vec3 sum=vec3(0.); float all=0.;
    for (int i=0;i<4;i++) {
      vec3 c=texelFetch(picture,p+ivec2(i&1,i>>1),0).rgb;
      if (!finiteLight(c)) continue;
      // Negative light near -4 would also make the highlight weight singular.
      c=max(c,vec3(0.));
      float w=1./(1.+.25*max(c.r,max(c.g,c.b))); sum+=c*w; all+=w;
    }
    if (all>0.) sum/=all;
    else sum=recoverLight(picture,p,texelFetch(picture,p,0).rgb);
    float z=texelFetch(distances,ivec2(gl_FragCoord.xy),0).r;
    if (shade>0.) sum*=darkened(texelFetch(corners_,ivec2(gl_FragCoord.xy),0).r,sum,z,shade,watery,exposure);
    if (haze>0.) sum+=texture(air_,at).rgb;
    light=vec4(sum,disc(z,lens)*height);
  }`;

// The largest near disc in the neighbourhood says how far one has to look for light that lies over this place: first the largest in every
// eight by eight points, then the largest of the cells around, as far as a disc can reach.
const largest = `
  in vec2 at; out vec4 most; uniform sampler2D halved;
  void main(){
    ivec2 p=ivec2(gl_FragCoord.xy)*8, end=textureSize(halved,0)-1; float near=0.;
    for (int i=0;i<16;i++) near=max(near,-texelFetch(halved,min(p+ivec2(i&3,i>>2)*2+1,end),0).a);
    most=vec4(near,0.,0.,1.);
  }`;
const spread = `
  in vec2 at; out vec4 most; uniform sampler2D cells;
  void main(){
    vec2 cell=1./vec2(textureSize(cells,0)); float near=0.;
    for (int y=-3;y<=3;y++) for (int x=-3;x<=3;x++) {
      float r=texture(cells,at+vec2(x,y)*cell).r;
      if (r>(length(vec2(x,y))-1.5)*8.) near=max(near,r);
    }
    most=vec4(near,0.,0.,1.);
  }`;

const gather = `
  in vec2 at; layout(location=0) out vec4 far; layout(location=1) out vec4 near;
  uniform sampler2D halved,most; uniform vec2 grain;
  ${still}
  void main(){
    vec4 here=texture(halved,at);
    float own=max(here.a,0.), over=texture(most,at).r, reach=max(own,over);
    if (reach<.6) { far=vec4(here.rgb,1.); near=vec4(0.); return; }
    float turn=6.2831853*still(gl_FragCoord.xy);
    vec3 back=here.rgb*.35, front=vec3(0.), beside=vec3(0.); float backs=.35, fronts=0., besides=1e-4;
    float aperture=0.;
    for (int i=0;i<TAPS;i++) {
      float r=sqrt((float(i)+.5)/float(TAPS))*reach, a=float(i)*2.3999632+turn;
      // A clamped highlight can light an entire disc for the single
      // frame it touches the border. Count each texel only over the
      // part of the sampling footprint inside the image.
      vec2 p=at+vec2(cos(a),sin(a))*r*grain;
      vec2 edge=min(p,1.-p)/grain;
      float valid=clamp(.5+min(edge.x,edge.y),0.,1.);
      aperture+=valid;
      vec4 c=textureLod(halved,p,0.);
      // A point behind the focus gives light here when its own disc reaches so far, and never farther than ours, so that edges stay whole.
      float w=valid*clamp(min(c.a,own+1.)-r+1.,0.,1.); back+=c.rgb*w; backs+=w;
      // A small disc spreads its light over less room and counts for more where it does.
      float f=valid*clamp(-c.a-r+1.,0.,1.)*clamp(-c.a-.3,0.,1.); f*=min(12.,reach*reach/max(c.a*c.a,1.)); front+=c.rgb*f; fronts+=f;
      float b=valid*clamp(1.+c.a+.3,0.,1.); beside+=c.rgb*b; besides+=b;
    }
    far=vec4(back/backs,1.);
    // At the edge of a near thing half of the disc is covered. There it hides what is behind it, and from there outwards it fades.
    float cover=clamp(fronts/max(aperture,1.)*2.,0.,1.), inside=smoothstep(.6,1.6,-here.a); vec3 ours=front/max(fronts,1e-4);
    // A thing thinner than its own disc lets one see what is beside it instead of a sharp core.
    // Premultiply before filtering so colour and coverage interpolate together.
    float alpha=max(cover,inside);
    near=vec4(mix(ours,mix(besides>.5?beside/besides:ours,ours,cover),inside)*alpha,alpha);
  }`;

const settle = `
  in vec2 at; layout(location=0) out vec4 far; layout(location=1) out vec4 near; uniform sampler2D a,b,halved,most; uniform vec2 grain;
  void samplePair(vec2 offset){
    vec2 p=at+offset*grain;
    far+=textureLod(a,p,0.);
    near+=textureLod(b,p,0.);
  }
  void main(){
    // The gaps between the points of a large disc are wider, so it is smoothed wider.
    far=vec4(0.); near=vec4(0.);
    // Linear filtering splits each outer tap between adjacent texels, giving 1:2:3:2:1 or 1:2:1 on each axis.
    if (max(abs(texture(halved,at).a),texture(most,at).r)>WIDE) {
      for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) samplePair(vec2(x,y)*(4./3.));
      far/=9.; near/=9.;
    } else {
      for (int y=0;y<=1;y++) for (int x=0;x<=1;x++) samplePair(vec2(x,y)-.5);
      far*=.25; near*=.25;
    }
  }`;

export function blur(master = false) {
  const halved = canvas(), cells = canvas({ format:T.RedFormat, minFilter:T.NearestFilter, magFilter:T.NearestFilter }), most = canvas({ format:T.RedFormat }), rough = canvas({ count:2 }), smooth = canvas({ count:2 });
  const passes = {
    halve:pass(halve, { picture:null, distances:null, corners_:null, air_:null, lens:new T.Vector4(), height:1, shade:0, watery:0, haze:0, exposure:1 }),
    largest:pass(largest, { halved:halved.texture }), spread:pass(spread, { cells:cells.texture }),
    gather:[26, 36, master ? 128 : 56].map(TAPS => pass(gather, { halved:halved.texture, most:most.texture, grain:null }, { TAPS })),
    settle:[4, 7, master ? 14 : 9].map(wide => pass(settle, { a:rough.textures[0], b:rough.textures[1], halved:halved.texture, most:most.texture, grain:null }, { WIDE:wide.toFixed(1) })),
  };
  let grain;
  return {
    halved:halved.texture, far:smooth.textures[0], near:smooth.textures[1],
    resize(width, height) {
      const w = width >> 1, h = height >> 1;
      for (const target of [halved, rough, smooth]) target.setSize(w, h);
      for (const target of [cells, most]) target.setSize(Math.ceil(w/8), Math.ceil(h/8));
      grain = new T.Vector2(1/w, 1/h);
    },
    halve(renderer, values) { passes.halve.draw(renderer, halved, { ...values, height:halved.height }); },
    draw(renderer, level) {
      passes.largest.draw(renderer, cells);
      passes.spread.draw(renderer, most);
      passes.gather[level].draw(renderer, rough, { grain });
      passes.settle[level].draw(renderer, smooth, { grain });
    },
    dispose() { for (const thing of [halved, cells, most, rough, smooth, ...Object.values(passes).flat()]) thing.dispose(); },
  };
}
