// The moment in which the lens itself comes out of the sea: foam rushes past it, for a few pictures there is nothing else, and then the water runs off the glass.
import { canvas, pass } from './light-pass.mjs';
import { cameraAt, flightTime, heightAt } from './launch-path.mjs';
import { engrave } from './surface-detail.mjs';

/** The second in which the lens passes the surface. */
export const crossing = (() => {
  let low = 5, high = 8;
  for (let i = 0; i < 40; i++) { const t = (low + high)/2; if (heightAt(t) + cameraAt(t).eye[1] < 0) low = t; else high = t; }
  return high;
})();

// One turbulent sheet, followed by thin rivulets and separate beads.
// Refract the actual sun, hull and horizon, even when scrubbing backwards.
const lens = /* glsl */`
  in vec2 at; out vec4 color;
  uniform float since; uniform sampler2D ripples, picture;

  vec3 through(vec2 bend,vec3 tint) {
    vec2 q=at+bend;
    vec2 edge=smoothstep(vec2(.0),vec2(.028),.5-abs(q-.5));
    // Attenuate very bright highlights displaced by the water film.
    vec3 c=texture(picture,q).rgb;
    return mix(tint,c/(1.+.16*max(c.r,max(c.g,c.b))),edge.x*edge.y);
  }

  void main(){
    vec2 p=(at-.5)*vec2(1.7778,1.);
    float s=since, t=max(s,0.);
    // The top of the glass clears first. Broad folds bend, then pull
    // apart under gravity. No random seed depends on the frame number.
    vec2 q=p*vec2(.153,.117)+vec2(.37,.21+.51*s);
    vec3 ripple=texture(ripples,q).xyz-.5;
    vec2 cord=q+vec2(.014,.012)*ripple.xy;
    vec3 fine=texture(ripples,cord*1.93+.26).xyz-.5;
    vec3 eddy=texture(ripples,q*4.76+.39).xyz-.5;
    float crest=.65*ripple.z+.25*fine.z+.10*eddy.z;
    float up=at.y+.22*crest+.056*sin(14.*p.x+1.2*sin(7.*p.y));
    float enter=smoothstep(-.15,-.024,s+.026*clamp(up,0.,1.));
    float depart=smoothstep(.008,.096,t-.066*max(0.,1.-up));
    float sheet=mix(enter,1.-depart,step(0.,s));
    // A thin but opaque aerated layer hides the join between the two
    // optical media. Scatter gold on the sunward side of the lens.
    float foam=1.-smoothstep(.016,.069,abs(s)*(1.+.81*crest));
    float light=1.-smoothstep(-.65,.61,p.x+.62*crest);
    vec3 sky=mix(vec3(.075,.18,.27),vec3(.92,.55,.21),light);
    float froth=smoothstep(.008,.29,crest+.31*eddy.y);
    vec3 wash=sky*(.44+1.41*crest+.44*fine.x)+vec3(.05,.081,.14);
    wash+=vec3(.25,.39,.45)*froth+sky*pow(froth,5.);
    vec2 bend=vec2(.083,.116)*(ripple.xy+.41*fine.xy)*sheet;
    vec3 wet=mix(through(bend,wash),wash,max(foam,.21+.47*sheet));
    float opacity=mix(sheet,1.,foam);

    // Fine broken trails stay on the lens while the horizon reappears.
    vec2 uv=p+vec2(.014*sin(8.*p.y+3.*p.x)+.009*sin(15.*p.x-6.*p.y),t*t*1.32);
    vec3 trail=texture(ripples,uv*vec2(.21,.038)+.24).xyz-.5;
    float run=smoothstep(.04,.30,trail.z-.064*at.y);
    float residue=smoothstep(.017,.11,s)*(1.-smoothstep(.14,.56,s));
    float streak=run*residue;
    vec3 stream=through(trail.xy*vec2(.021,.008),sky);
    wet=mix(wet,stream*.96+sky*.048,smoothstep(.0,.16,max(0.,streak-opacity)));
    opacity=max(opacity,.52*streak);

    ${engrave(`
      // Out-of-focus beads have a bright lower rim. Their tiny images
      // move with the horizon and the rocket, rather than glowing in place.
      for(int i=0;i<3;i++){
        float k=float(i), scale=13.+k*k*13.;
        vec2 cell=p*scale+vec2(.33*k,t*t*scale*(1.54-.59*k));
        vec2 id=floor(cell);
        vec3 seed=fract(id.xyx*vec3(.1031,.1030,.0973));
        seed+=dot(seed,seed.yzx+33.33);
        vec3 pick=fract((seed.xxy+seed.yzz)*seed.zyx);
        vec2 d=fract(cell)-.5-(pick.xy-.5)*.66;
        d.y/=1.+t*(1.5-.43*k);
        d/=.038+.105*fract(pick.z*113.);
        float r=length(d), pixel=clamp(fwidth(r),.14,.77);
        float mask=smoothstep(.72,.94,pick.z)*smoothstep(.055,.162,s)*(1.-smoothstep(.22,.57,s));
        mask*=(1.-smoothstep(1.-pixel,1.+pixel,r))*(.22+.61*smoothstep(.0,.59,length(p)));
        float edge=smoothstep(.41,.96,r)*smoothstep(-.15,.45,d.y-d.x);
        vec3 bead=through(-d*.034,sky)*.87+(.018+.43*edge)*sky;
        wet=mix(wet,bead,mask);
        opacity=max(opacity,mask*(.36+.22*edge));
      }
    `)}
    vec4 source=texture(picture,at);
    color=mix(source,vec4(wet,1.),opacity);
  }`;

// The main view has already resolved its multisampled geometry by this
// point. A single extra target exists only during the splash, and neither
// the mirror nor the next frame ever samples an already refracted image.
export function createCrossing(ripples) {
  const target = canvas(), water = pass(lens, { picture:null, ripples, since:0 });
  function draw(renderer, picture, {seconds, duration}) {
    const since = flightTime(seconds, duration) - crossing;
    if (since <= -.17 || since >= .69) {
      if (target.width>16) target.setSize(16,9);
      return picture;
    }
    target.setSize(picture.image.width,picture.image.height);
    water.draw(renderer,target,{picture,since});
    return target.texture;
  }
  return { draw, dispose() { water.dispose(); target.dispose(); } };
}
