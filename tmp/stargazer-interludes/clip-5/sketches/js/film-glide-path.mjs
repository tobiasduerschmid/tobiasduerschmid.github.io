// Timings relative to 193 seconds. Below water the long lower tail lobe beats
// through the surface before the pectoral fins finish opening.
const {sin,cos,exp,max,min}=Math;
const lift=-1.86, splash=2.31;
const smooth=(a,b,x)=>{const f=max(0,min(1,(x-a)/(b-a)));return f*f*(3-2*f);};
const X=t=>-1.42+2.08*t;
const Z=t=>-3.35+.52*t-.221*t*t;
export const contacts=[lift,splash].map(t=>[X(t),Z(t),t]);

export function flightPath(t) {
  const progress=(t-lift)/(splash-lift);
  const u=min(1,max(progress,0));
  const v=1-2*progress;
  const opening=smooth(lift-.03,lift+.61,t)*(1-smooth(splash-.64,splash+.06,t));
  const air=4*progress*(1-progress);
  const height=1.263, duration=splash-lift;
  const altitude=height*air+.154*sin(2*Math.PI*progress);
  const pitch=(4*height*v+.308*Math.PI*cos(2*Math.PI*progress))/duration+.148*opening;
  const turn= .52-.442*t;
  const bank=.48+.41*sin(5.31*u+.32)+.047*sin(t*4)-.14*smooth(.69,.97,u);
  return {
    position:[X(t),max(-.7,altitude),Z(t)],nose:[2.08,pitch,turn],up:[.031,1,-bank],
    length:1.21, fold:1-opening,flex:1.19-1.01*opening,phase:7.43*t-1.26,
    visible:t>lift-.47&&t<splash+.51
  };
}

// A thin ribbon of excited plankton, triggered by the lower lobe and each
// landing. Amplitude is continuous at contact and decays into the swell.
export function trailAt(t) {
  const chase=lift-.063, follow=splash+.018, leave=max(t-follow,0);
  const before=t<0;
  const clock=before ? min(t,chase) : follow+leave;
  return [X(clock),Z(clock),clock,before?exp(-max(t-chase,0)*2.07):smooth(splash-.19,follow,t)*exp(-leave*1.67)];
}
