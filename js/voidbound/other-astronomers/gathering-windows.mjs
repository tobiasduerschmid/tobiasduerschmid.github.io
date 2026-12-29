// Rooms are cut into the load-bearing shell. Front and back openings
// separate at an oblique angle, leaving a lit sill and a dark reveal.
// All addresses live in the casting, including those on curved bridges.
export const tower=/* glsl */`
  float seed=address();
  float bays=clamp(floor(casting.x*1.32+1.24),2.,6.);
  float rib=8.*panel.x;
  vec2 room=vec2(rib*bays,panel.z*(1.66+.21*noiseOf(vec2(seed,9.)))+.037*seed);
  vec2 pixel=max(fwidth(room),vec2(.0001)),cell=floor(room),p=fract(room)-.5;
  // At some addresses two private floors give way to a tall public hall.
  // Decide it for the whole pair. Neither the upper arch nor the floor
  // below should be cut in half by a change of neighbourhood.
  float hall=step(.822,noiseOf(floor(vec2(rib,room.y*.5))+vec2(.217,1.)*seed));
  float floors=1.-.5*hall;
  cell.y=floor(room.y*floors)/floors;
  p.y=fract(room.y*floors)-.5;
  pixel.y*=floors;
  float blurred=smoothstep(.43,1.14,max(pixel.x,pixel.y));
  float family=noiseOf(floor(cell/vec2(bays,5.))+seed);
  float on=noiseOf(cell+seed);
  float level=noiseOf(vec2(seed,cell.y));
  float shop=smoothstep(.63,.92,level)*(1.-hall);
  float tall=max(hall,smoothstep(.45,.89,noiseOf(vec2(seed,cell.x)))*(1.-shop));
  float nearRib=abs(fract(rib+.5)-.5);
  float upright=grille(rib+.5,.052,pixel.x/bays);
  float rail=grille(p.y+.989,.026*floors,pixel.y);
  // A projecting deck shades the wall below. On the other side, warm
  // light scattered by the glazed walkway reaches the foot of the wall.
  vec3 reach=(levels-panel.y)*(panel.z/max(.001,panel.y))/casting.x;
  vec3 nearest=abs(reach);
  float shelf=nearest.x<nearest.y?reach.x:reach.y;
  if(nearest.z<abs(shelf)) shelf=reach.z;
  float reflected=exp(-4.1*abs(shelf));
  float shadow=exp(-2.8*max(0.,shelf))*smoothstep(-.11,.083,shelf);
  // Glazed shopfronts, little pairs of windows, and the taller arches
  // of the light rooms share one floor pitch between adjacent columns.
  float width=mix(.175,.308,family)+.073*shop-.025*tall;
  float height=mix(.17,.10,family)+.088*shop+.138*tall;
  float arch=pow(max(0.,p.y)/height,2.);
  width*=1.-.58*clamp(arch,0.,1.)*(1.-shop)*(1.-blurred);
  float surround=slit(p.x,width+.058,pixel.x)*slit(p.y,height+.053,pixel.y);
  float cut=slit(p.x,width,pixel.x)*slit(p.y,height,pixel.y);
  vec2 depth=vec2(dot(view,right),dot(view,up))/max(.34,front);
  vec2 back=p-.081*depth;
  // Intersect the reveal with the pane before filtering. Multiplying two
  // coverages loses light when both edges cross the same pixel.
  vec2 outer=vec2(width,height), inner=outer-vec2(.026,.021);
  vec2 lo=max(-outer,.081*depth-inner), hi=min(outer,.081*depth+inner);
  vec2 shift=p-(hi+lo)*.5, opening=max(vec2(0.),(hi-lo)*.5);
  float through=slit(shift.x,opening.x,pixel.x)*slit(shift.y,opening.y,pixel.y);
  float split=slit(back.x,.024,pixel.x)*max(.83*hall,smoothstep(.34,.71,family));
  float bar=slit(back.y-height*.47,.014*floors,pixel.y);
  bar+=slit(back.y+height*.22,.012,pixel.y)*hall;
  float pane=through*(1.-.69*split)*(1.-.48*bar);
  float sill=slit(p.y+height+.02,.022,pixel.y)*slit(p.x,width+.05,pixel.x);
  float frame=surround-cut;
  // Fall away into seams as the walls narrow high in the spire.
  float rooms=smoothstep(.118,.452,casting.w)*smoothstep(.04,.59,front)*(1.-upright);
  float shelter=mix(.49,1.,smoothstep(.01,.29,nearRib));
  float seam=grille(rib*2.+.5,.03,pixel.x*2./bays);
  access=(.87+.11*family+.39*rail)*shelter*(1.-.85*rooms*cut);
  access*=1.-.72*shadow;
  rubbed=.68*upright+.36*rail+.48*panel.w+.39*frame+.51*sill+.55*seam;
  vec3 white=mix(vec3(1.,.75,.369),vec3(.52,.86,1.),tint);
  vec3 window=mix(light,white,.18+.51*family+.25*level);
  float occupied=smoothstep(.38,.73,on+.152*(family-.5)+.115*shop+.168*hall);
  float warmth=.24+1.15*on*on+.29*shop;
  float inside=(.42+.58*smoothstep(-height,.08,back.y))*(.58+.63*patina.b+.14*patina.r);
  float lit=pane*occupied*warmth*inside;
  // Once the opening and its frame occupy one pixel, keep the integrated
  // flux of the district. A distant window cannot blink as it crosses it.
  vec3 average=.046*mix(light,white,.43);
  glow=rooms*mix(window*lit,average,blurred);
  glow+=rooms*window*(.092*sill+.027*surround+.041*frame)*(.07+occupied)*(1.-blurred);
  glow+=light*(.021*rail+.013*upright)*(.19+.7*panel.w+.4*shop);
  glow+=vec3(.006,.024,.042)*rooms*(cut-pane*.52)*(.3+.7*front);
  glow+=.044*reflected*light*(1.-.70*cut)*(.64+.55*patina.r);
  #ifdef CLOSE
    // A polished lip catches the opposite bank even in a dark apartment.
    // The narrow stone reveal casts its shadow on the side away from it.
    float jamb=slit(abs(p.x)-width-.023,.024,pixel.x)*slit(p.y,height+.02,pixel.y);
    float side=dot(right,normalize(-world));
    float reflectedBank=.5+.5*clamp(side*p.x*4.,-1.,1.);
    float cap=slit(p.y-height-.044+.068*p.x*p.x,.011,pixel.y)*slit(p.x,width+.105,pixel.x);
    float trim=(.8*jamb*reflectedBank+.8*cap)*(1.-blurred)*rooms;
    glow+=trim*(.040*window+.014*vec3(.29,.62,1.));
    float relief=grille(rib*3.,.047,3.*pixel.x/bays);
    access*=1.-.18*relief*(1.-surround);
    rubbed+=.54*trim;
  #endif
`;

export const gallery=/* glsl */`
  float h=panel.y;
  float sector=panel.x*8.;
  float count=clamp(floor(casting.x*1.56+1.1),2.,6.);
  float room=sector*count;
  float pixel=max(.0001,fwidth(room)), high=max(.0001,fwidth(h));
  float cell=floor(room), bay=fract(room)-.5;
  float family=noiseOf(vec2(address(),cell));
  float pillars=grille(room+.5,.078,pixel);
  float beam=grille(sector+.5,.04,pixel/count);
  float glass=slit(h-.533,.174,high);
  float vault=slit(h-.512,.188-.097*pow(abs(bay)*2.,3.),high);
  float shutter=grille(room-.064*dot(view,right)/max(.32,front),.373,pixel);
  float crossing=slit(h-.57,.021,high);
  float cornice=slit(h-.276,.016,high)+slit(h-.798,.021,high);
  float doorway=glass*vault*(1.-pillars)*(1.-.88*beam)*(.2+.8*shutter);
  access=(.55+.5*smoothstep(.085,.78,h))*(1.-.76*doorway);
  rubbed=.94*panel.w+.47*pillars*glass+.56*cornice;
  vec3 trim=mix(light,vec3(1.,.75,.396),.43);
  float inside=.045+.477*smoothstep(.22,.73,family);
  inside*=(.55+.77*smoothstep(.32,.62,h))*(.76+.33*patina.r);
  glow=trim*(doorway*inside*(1.-.72*crossing)+.12*cornice*(1.-.81*beam));
  glow+=light*.028*glass*(.54+.46*front);
  float rail=slit(h-.428,.047,high);
  float bars=grille(room*3.,.108,pixel*3.);
  glow*=1.-.65*bars*rail;
  glow+=trim*cornice*grille(room*2.,.126,pixel*2.)*.163;
  rubbed+=rail*bars+.21*crossing;
`;

export const lantern=/* glsl */`
  // Segmented seaglass of the small observatories. Bronze ribs disappear
  // into a collar at each end. The inner lens is visible through the panes.
  float t=panel.y, u=8.*panel.x;
  float pixel=max(.0001,fwidth(u)), high=max(.0001,fwidth(t));
  float arch=fract(u)-.5;
  float pane=grille(u,.387,pixel)*slit(t-.51,.278-.19*arch*arch,high);
  float ring=slit(t-.214,.021,high)+slit(t-.794,.018,high);
  float lip=slit(t-.478,.02,high);
  float weld=grille(u+.5,.086,pixel);
  float core=exp(-51.*(t-.603)*(t-.603))*front*front;
  float braid=grille(u+2.2*t,.025,pixel+2.2*high)+grille(u-2.2*t,.024,pixel+2.2*high);
  float drop=pow(max(0.,front),4.)*(.58+.52*patina.b);
  float inner=pane*(.033+.072*front+.652*core+.13*drop)*(1.-.90*lip)*(1.-.58*braid);
  access=.91-.68*inner;
  rubbed=.89*panel.w+.68*ring+.73*weld+.91*lip+.51*braid;
  vec3 pearl=mix(vec3(1.,.29,.082),vec3(.034,.716,.88),smoothstep(.27,.83,tint));
  vec3 milk=mix(pearl,vec3(1.,.89,.61),.023+.54*core);
  glow=milk*inner*(.63+.58*patina.r)+light*.163*ring*(1.-weld);
  glow+=mix(amber,milk,.41)*.167*lip*grille(u*2.,.216,pixel*2.);
  // Look through the curved cover towards the vertical axis. The inner
  // focusing ring is set back behind the mullions, so it moves against
  // them as the camera crosses the trench. Below it sit the copper coils.
  vec2 sight=normalize(view.xz);
  float chord=dot(barrel,vec2(-sight.y,sight.x));
  float height=max(.15,panel.z/max(t,.01));
  float deep=t-.61*view.y*dot(barrel,sight)*casting.x/height;
  float bent=chord-.65*(deep-.61);
  float lens=length(vec2((deep-.604)*5.62,bent*2.67));
  float lensPixel=max(.001,fwidth(lens));
  float halo=slit(lens-.79,.10,lensPixel);
  float dark=slit(lens-.59,.102,lensPixel);
  float centre=exp(-lens*lens*2.3);
  float gleam=pow(max(0.,dot(reflect(-view,n),normalize(vec3(-.69,.38,.71)))),12.);
  float coil=deep*26.+.49*chord*chord+.27*chord;
  float winding=grille(coil,.18,max(.0001,fwidth(coil)))*slit(deep-.352,.074,high);
  winding*=1.-smoothstep(.23,.56,abs(chord));
  float wire=slit(abs(chord)-.545,.034,fwidth(chord));
  glow*=1.-.28*dark-.27*wire;
  glow+=pane*(.27*halo*pearl+.269*centre*vec3(1.,.801,.561)+.34*gleam*vec3(.59,.84,1.));
  glow+=pane*(.108*wire+.113*winding)*(.3+.7*front)*vec3(.991,.517,.152);
  glow+=amber*(.028+.049*patina.b)*ring;
`;

export const cabin=/* glsl */`
  float h=panel.y, t=panel.x;
  float pixel=fwidth(t), high=fwidth(h);
  float cabin=slit(t-.5,.338,pixel);
  float glass=cabin*slit(h-.067,.395,high);
  float ribs=grille(t*7.,.062,pixel*7.);
  float sill=slit(h+.409,.037,high);
  float collar=slit(abs(t-.5)-.385,.036,pixel);
  float keel=slit(h+.675,.117,high)*cabin;
  float bow=slit(t-.855,.087,pixel)*panel.z;
  vec3 pearl=vec3(.224,.712,.79);
  rubbed=collar+.58*ribs+.75*sill;
  access=(1.-.83*glass)*(.36+.76*panel.w);
  glow=pearl*(.049+.104*front)*panel.w;
  glow+=vec3(1.,.606,.257)*glass*(1.-.78*ribs)*(.79+1.17*front);
  glow+=vec3(.046,.843,1.)*(keel*1.53+.16*collar+.25*sill);
  glow+=vec3(.45,.97,1.)*bow*slit(h,.47,high)*1.86;
`;

export const route=/* glsl */`
  float t=panel.y, u=4.*panel.x;
  float along=panel.z*2.34;
  float pixel=max(.0001,fwidth(u)), lengthOf=max(.0001,fwidth(along));
  float flute=grille(u,.148,pixel);
  float seam=grille(u+.5,.094,pixel);
  float joint=clamp((casting.w-1.)*5.,0.,1.);
  float toe=slit(t-.946,.022,fwidth(t));
  float room=noiseOf(vec2(floor(along),address()));
  float glass=grille(along,.374,lengthOf);
  float shine=max(panel.w,0.)*flute*(.056+.294*glass*room);
  float wide=smoothstep(.022,.076,casting.x);
  access=(.90-.33*flute+.06*seam)*(.72+.28*wide);
  rubbed=.81*joint+.51*seam+.7*toe;
  glow=light*(shine+.026*joint+.059*toe+.019*flute)*(.32+.68*wide);
  // At the exposed end a fluted brass socket holds a small navigational
  // light. Its glow returns down one side of the polished needle.
  float aerial=max(-panel.w,0.);
  float pixelT=fwidth(t);
  float lens=slit(t-.943,.015,pixelT);
  float edge=slit(abs(t-.943)-.024,.006,pixelT);
  float channel=grille(u,.065,pixel);
  float base=smoothstep(.12,.31,t)*(1.-smoothstep(.79,.96,t));
  vec3 clear=mix(light,vec3(.86,.93,1.),.18+.25*front);
  rubbed+=aerial*(.77*edge+.54*channel);
  glow+=aerial*clear*(lens*(.053+.463*front*front)*(1.-.83*seam)+.032*edge);
  glow+=aerial*light*(.018+.047*channel+.117*joint)*base*(.51+front*.56);
`;
