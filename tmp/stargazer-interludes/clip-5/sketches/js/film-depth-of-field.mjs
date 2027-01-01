// Depth of field of clip 5, from clip 4's light-blur.mjs. Every point out of focus becomes a round disc, as large as a real lens would make it.
// Near and far are gathered apart: what is sharp never bleeds into the blur behind it, and what is near and blurred lies softly over what is sharp.
// What is different here is the outline of a sharp thing before a soft background, where one point of the picture holds light of both:
//   halve    takes the colour of the background only from points that hold nothing but background, if need be a few points away from the line
//   gather   leaves out what is sharp
//   settle   carries the soft background one cell under the outline, so that reading between two cells never finds the sharp thing
//   behind   (used by whirl-lens.mjs) puts the sharp thing's share of a point over the soft background
// Blended hairs write no distance. In scenes that say look.matte they lower the alpha of the picture instead (film-hair-matte.mjs):
// 1 is the scene as the distances know it, 0 a point all covered by hair that is in focus.
import * as T from '/three/three.module.js';
import { strengthOf } from './film-optics.mjs';
import { darkened } from './light-corners.mjs';
import { canvas, pass, recoverLight, still } from './light-pass.mjs';

/** The lens as the shaders want it: distance of focus, strength, largest radius as a part of the height of the picture.
 * camera.userData.head, for portraits: a head is a hand deep, and its ears and hair stay all but as sharp as its eyes although the room melts.
 * It says at which share of the distance of focus the blur has reached half of what the bare lens would give; in thousandths it
 * stands before the point of the third number. 0, as everywhere else: the bare lens. */
export function lensOf(camera) {
  const focus = Math.max(camera.userData.focus ?? 1, .02);
  return new T.Vector3(focus, strengthOf(camera.userData.aperture ?? 0, focus), .036 + Math.round(1000*(camera.userData.head ?? 0)));
}
/** The radius of the disc at METRES as disc() below gives it, without its largest value: for whoever has to know it outside the shaders. */
export function radiusAt(lens, metres) {
  const away = 1 - lens.x/Math.max(metres, .001), head = Math.floor(lens.z)*.001;
  return lens.y*(head ? away*Math.abs(away)/(Math.abs(away) + head) : away);
}

/** Radius of the disc as a part of the height of the picture: x the distance of focus, y the strength, z the largest radius. Below 0: nearer than the focus. */
export const disc = `
  float disc(float metres,vec3 lens) {
    if (lens.z<1.) return clamp(lens.y*(1.-lens.x/max(metres,.001)),-lens.z,lens.z);
    float away=1.-lens.x/max(metres,.001), most=fract(lens.z);
    return clamp(lens.y*away*abs(away)/(abs(away)+floor(lens.z)*.001),-most,most);
  }`;

const metres = `
  float metresAt(ivec2 p) {
    float d=texelFetch(depth,p,0).r;
    return flat_>.5?mix(range.x,range.y,d):range.x*range.y/(range.y-d*(range.y-range.x));
  }
  // Whether a point whose disc is OTHER belongs to the background of a cell whose disc is WIDE: only what is all but sharp stands out from it.
  // A thing that is itself a little soft, a thin beam for instance, would break into dashes.
  float soft(float other,float wide) {
    float edge=min(.0011,.5*wide);
    return smoothstep(.45*edge,edge,other);
  }
  // Hair that has a distance of its own is soft by that distance. The mark counts where the distance is that of the room behind, by the
  // radius of the disc as a part of the height of the picture (one point of a picture 1944 high is .00051).
  float marked(vec4 c,float radius) {
    return matte<.5?0.:clamp(1.-c.a,0.,1.)*smoothstep(.0011,.0019,radius);
  }`;

const halve = `
  in vec2 at; out vec4 light; uniform sampler2D picture,distances,corners_,air_; uniform highp sampler2D depth;
  uniform vec3 lens; uniform vec2 range; uniform float height,shade,watery,haze,exposure,flat_,matte;
  ${disc}
  ${metres}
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
    float z=texelFetch(distances,ivec2(gl_FragCoord.xy),0).r, wide=disc(z,lens)*height;
    if (wide>.6) {
      // How much of each point of the four by four round this cell is the background.
      ivec2 last=textureSize(depth,0)-1; float back[16]; vec2 away=vec2(0.); float least=1.;
      for (int i=0;i<16;i++) {
        ivec2 o=ivec2(i&3,i>>2)-1, q=clamp(p+o,ivec2(0),last);
        float b=soft(disc(metresAt(q),lens),wide/height);
        if (matte>.5) b*=1.-marked(texelFetch(picture,q,0),wide/height);
        back[i]=b; least=min(least,b); away-=(vec2(o)-.5)*(1.-b);
      }
      if (least<.98) {
        vec3 clean=vec3(0.); float share=0.;
        for (int i=0;i<4;i++) {
          int k=5+(i&1)+4*(i>>1);
          // A point beside the line holds light of both, whatever its distance says.
          float w=back[k]*min(min(back[k-1],back[k+1]),min(back[k-4],back[k+4])); w*=w; w*=w;
          vec3 c=texelFetch(picture,min(p+ivec2(i&1,i>>1),last),0).rgb;
          if (!finiteLight(c)) continue;
          c=max(c,vec3(0.)); w/=1.+.25*max(c.r,max(c.g,c.b));
          clean+=c*w; share+=w;
        }
        if (dot(away,away)>.02) {
          vec2 to=normalize(away);
          for (int i=0;i<3;i++) {
            ivec2 q=clamp(p+ivec2(round(to*(2.5+1.7*float(i))+.5)),ivec2(0),last);
            vec4 c=texelFetch(picture,q,0);
            if (!finiteLight(c.rgb)) continue;
            float b=soft(disc(metresAt(q),lens),wide/height);
            b*=1.-marked(c,wide/height);
            b*=b; b*=b; c.rgb=max(c.rgb,vec3(0.));
            float w=.06*b/(1.+.25*max(c.r,max(c.g,c.b))); clean+=c.rgb*w; share+=w;
          }
        }
        // Where hardly anything but hair is to be seen the cell gives no light to the background, yet takes the background's light:
        // so that a lamp behind the hair is not sharp where the hair is thin. A thousand more than its radius says so.
        if (share>.002) sum=clean/share; else wide+=1000.;
      }
    }
    if (shade>0.) sum*=darkened(texelFetch(corners_,ivec2(gl_FragCoord.xy),0).r,sum,z,shade,watery,exposure);
    if (haze>0.) sum+=texture(air_,at).rgb;
    light=vec4(sum,wide);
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
    bool hidden=here.a>500.;
    float own=hidden?here.a-1000.:max(here.a,0.), over=texture(most,at).r, reach=max(own,over);
    if (reach<.6) { far=vec4(here.rgb,1.); near=vec4(0.); return; }
    float turn=6.2831853*still(gl_FragCoord.xy);
    float backs=hidden?.002:.35; vec3 back=here.rgb*backs, front=vec3(0.), beside=vec3(0.); float fronts=0., besides=1e-4;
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
      // What is all but sharp gives none to a wide disc: it would glow round its own outline.
      float w=valid*clamp(min(c.a,own+1.)-r+1.,0.,1.)*mix(1.,clamp(c.a-.6,0.,1.),clamp(own-1.5,0.,1.))*step(c.a,100.); back+=c.rgb*w; backs+=w;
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

// In portraits the discs are so wide that a star falls between the points that gather() reads, and its disc comes out ribbed like a fingerprint.
// So every soft cell first takes in what lies around it within a sixth of its own disc: a star then is as wide as the gaps.
const prepare = `
  in vec2 at; out vec4 light; uniform sampler2D halved; uniform vec2 grain;
  ${still}
  void main(){
    vec4 here=texture(halved,at); light=here;
    if (here.a<8.||here.a>500.) return;
    float turn=6.2831853*still(gl_FragCoord.xy+vec2(17.,5.)); vec3 sum=here.rgb; float all=1.;
    for (int i=0;i<12;i++) {
      float r=sqrt((float(i)+.5)/12.)*here.a*.17, a=float(i)*2.3999632+turn;
      vec4 c=textureLod(halved,at+vec2(cos(a),sin(a))*r*grain,0.);
      float w=smoothstep(.4,.8,c.a/here.a)*step(c.a,100.); sum+=c.rgb*w; all+=w;
    }
    light=vec4(sum/all,here.a);
  }`;

const settle = `
  in vec2 at; layout(location=0) out vec4 far; layout(location=1) out vec4 near; uniform sampler2D a,b,halved,most; uniform vec2 grain;
  float own=0.,shares=0.;
  vec4 fars[9]; float discs[9]; int many=0;
  void samplePair(vec2 offset){
    vec2 p=at+offset*grain;
    fars[many]=textureLod(a,p,0.); discs[many]=min(textureLod(halved,p,0.).a,40.); own=max(own,discs[many]); many++;
    near+=textureLod(b,p,0.);
  }
  void main(){
    // The gaps between the points of a large disc are wider, so it is smoothed wider.
    far=vec4(0.); near=vec4(0.);
    float here=mod(texture(halved,at).a+500.,1000.)-500.;
    // Linear filtering splits each outer tap between adjacent texels, giving 1:2:3:2:1 or 1:2:1 on each axis.
    if (max(abs(here),texture(most,at).r)>WIDE) {
      for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) samplePair(vec2(x,y)*(4./3.));
      near/=9.;
    } else {
      for (int y=0;y<=1;y++) for (int x=0;x<=1;x++) samplePair(vec2(x,y)-.5);
      near*=.25;
    }
    // A sharp cell beside a soft one takes the soft one's light, and a soft one none from a sharp one.
    for (int i=0;i<many;i++) {
      float share=mix(1.,clamp(discs[i]-.6,.001,1.),clamp(own-1.5,0.,1.));
      far+=fars[i]*share; shares+=share;
    }
    far/=shares;
  }`;

/** For the last step: light C of a point at Z metres, whose own disc is R points wide, with the soft background put behind what is sharp in it.
 * SHADE and AIR are what darkness in corners and the air have made of C, so that the points beside it are read alike. */
export const behind = `
  ${metres}
  vec3 behind(vec3 c,float r,ivec2 p,vec3 shade,vec3 air) {
    float takes=smoothstep(.7,2.2,r);
    if (takes<=0.) return c;
    vec3 soft=texture(far,at).rgb, result=mix(c,soft,takes);
    if (matte>.5) {
      float hair=marked(texelFetch(picture,p,0),r/size.y);
      if (hair>.004) {
        // c = hair + (1-hair) of the sharp background. Take that away and put the soft one there. What the background looks like
        // here say the points round about that hold the least hair.
        vec3 bare=vec3(0.); float all=0.;
        ivec2 last=textureSize(picture,0)-1;
        for (int i=0;i<8;i++) {
          int k=i<4?i:i+1; ivec2 q=clamp(p+(ivec2(k%3,k/3)-1)*(1+(i&1)),ivec2(0),last);
          vec4 v=texelFetch(picture,q,0);
          if (!finiteLight(v.rgb)) continue;
          float w=clamp(v.a,0.,1.)*smoothstep(.2,.5,disc(metresAt(q),lens)*size.y/r); w*=w; w=w*w*w+1e-5;
          // What is brighter than hair can be is a lamp behind it, dimmed there by its own share of hair.
          v.rgb=max(v.rgb,vec3(0.)); v.rgb/=mix(1.,clamp(v.a,.2,1.),smoothstep(.3,.8,max(v.r,max(v.g,v.b))*exposure));
          bare+=v.rgb*w; all+=w;
        }
        vec3 over=max(c+(1.-hair)*(soft-(bare/max(all,1e-5)*shade+air)),(1.-hair)*soft);
        over=min(over,(1.-hair)*soft+hair*.7/exposure);
        result=mix(result,mix(c,over,takes),smoothstep(0.,.1,hair));
        return result;
      }
    }
    // The last points of a sharp thing hold some of its light although the distance says background.
    ivec2 last=textureSize(depth,0)-1; float held=0.; vec3 low=soft, high=soft;
    for (int i=0;i<4;i++) {
      ivec2 q=clamp(p+ivec2(i<2?2*i-1:0,i<2?0:2*i-5),ivec2(0),last);
      float n=abs(disc(metresAt(q),lens)*size.y), sharp=(1.-smoothstep(.7,2.2,n))*step(n,.35*r);
      if (sharp<=0.) continue;
      vec3 beside=recoverLight(picture,q,texelFetch(picture,q,0).rgb)*shade+air;
      low=min(low,mix(soft,beside,sharp)); high=max(high,mix(soft,beside,sharp)); held=max(held,sharp);
    }
    if (held>0.) result=mix(result,clamp(c,low,high),held);
    return result;
  }`;

export function blur(master = false) {
  const halved = canvas(), cells = canvas({ format:T.RedFormat, minFilter:T.NearestFilter, magFilter:T.NearestFilter }), most = canvas({ format:T.RedFormat }), ready = canvas(), rough = canvas({ count:2 }), smooth = canvas({ count:2 });
  const passes = {
    halve:pass(halve, { picture:null, distances:null, corners_:null, air_:null, depth:null, range:null, flat_:0, matte:0, lens:new T.Vector3(), height:1, shade:0, watery:0, haze:0, exposure:1 }),
    prepare:pass(prepare, { halved:halved.texture, grain:null }),
    largest:pass(largest, { halved:halved.texture }), spread:pass(spread, { cells:cells.texture }),
    gather:[26, 36, master ? 128 : 56].map(TAPS => pass(gather, { halved:halved.texture, most:most.texture, grain:null }, { TAPS })),
    settle:[4, 7, master ? 14 : 9].map(wide => pass(settle, { a:rough.textures[0], b:rough.textures[1], halved:halved.texture, most:most.texture, grain:null }, { WIDE:wide.toFixed(1) })),
  };
  let grain, portrait;
  return {
    halved:halved.texture, far:smooth.textures[0], near:smooth.textures[1],
    resize(width, height) {
      const w = width >> 1, h = height >> 1;
      for (const target of [halved, ready, rough, smooth]) target.setSize(w, h);
      for (const target of [cells, most]) target.setSize(Math.ceil(w/8), Math.ceil(h/8));
      grain = new T.Vector2(1/w, 1/h);
    },
    halve(renderer, values) { portrait = values.lens.z >= 1; passes.halve.draw(renderer, halved, { ...values, height:halved.height }); },
    draw(renderer, level) {
      passes.largest.draw(renderer, cells);
      passes.spread.draw(renderer, most);
      if (portrait) passes.prepare.draw(renderer, ready, { grain });
      passes.gather[level].draw(renderer, rough, { grain, halved:portrait ? ready.texture : halved.texture });
      passes.settle[level].draw(renderer, smooth, { grain });
    },
    dispose() { for (const thing of [halved, ready, cells, most, rough, smooth, ...Object.values(passes).flat()]) thing.dispose(); },
  };
}
