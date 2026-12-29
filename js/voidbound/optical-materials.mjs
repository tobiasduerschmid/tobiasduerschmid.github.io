import { barrel, column, finder, finishes } from './optical-instruments.mjs';
import { wornView } from './worn-surface.mjs';

// Compile distance to the nearest band in model units, including bands
// just past the ends of the tube. Flat end faces have their own finish.
function bandGap({start,end,bands}) {
  return bands.filter(d=>d>=start-24 && d<=end+24)
    .map(d=>`abs(t*${end-start}.-${d-start}.)`)
    .reduce((a,b)=>`min(${a},${b})`);
}

// Where a wide part of the head sits on a narrow one, the narrow one stands
// in its shade.
function ledges({parts}) {
  return parts.slice(1).flatMap(([y,r],i)=>{
    const [above,wide,height]=parts[i];
    if (r===wide) return [];
    const [edge,side]=wide>r ? [above+height,1] : [y,-1];
    return `shade*=1.-.62*step(0.,${side}.*(y-(${edge}.)))*exp2(-sq((y-(${edge}.))/${wide>r ? 6 : 3}.));`;
  }).join('\n  ');
}

// S turns once around a shaft, T runs from shoulder to shoulder. Filter
// periodic marks by their area within one pixel so camera travel doesn't
// turn a fine knurl or a scale into a moving interference pattern.
export const engraving = `
float engraving(float x, float duty) {
  float span=max(fwidth(x),.0001);
  float a=x+.5*(duty-span), b=a+span;
  return (duty*(floor(b)-floor(a))+min(fract(b),duty)-min(fract(a),duty))/span;
}
`;

export const opticalShader = `
${engraving}
${wornView}
vec3 lens(vec3 r, float edge) {
  vec2 p=2.*st-1.;
  float radius=length(p);
  // A shallow curved element sees the twilight horizon and the pale
  // zenith at different angles. The iris remains recessed in its rim.
  vec2 dir=p+.33*r.xy;
  float sky=smoothstep(-.24,.51,dir.y);
  float arc=win(vec2(dir.x*1.7,(dir.y+.35-.4*sq(dir.x))*8.));
  float glint=win((dir-vec2(.33,.34))*vec2(9.,13.));
  float crescent=win(vec2(11.*(radius-.74),1.7*(p.x-.42)))*smoothstep(.1,.57,p.y);
  vec3 coating=mix(vec3(.015,.023,.06),vec3(.081,.194,.308),sky);
  coating+=arc*vec3(.16,.125,.084)+glint*vec3(.56,.79,.95)+crescent*vec3(.16,.32,.47);
#ifdef FILM_DETAIL
  if (filmDetail()>0.) {
    // The second surface reflects an inverted, dimmer image of the
    // horizon. At oblique angles the coating shifts from teal to violet.
    float ghost=win((dir+vec2(.27,.29))*vec2(8.,13.));
    float rim=win(vec2(14.*(radius-.86),p.x+1.));
    coating*=vec3(.72,.86,1.)+.24*radius*vec3(1.,.13,.25);
    coating+=vec3(.066,.23,.195)*ghost+vec3(.24,.12,.37)*rim;
  }
#endif
  return coating*(1.-.74*smoothstep(.7,.98,radius))+.18*edge*vec3(.5,.8,1.);
}

// How far a finish has come off, for a share of it from 0 to 1. The edge of
// a flake stays one pixel wide at any distance.
float flaked(vec4 marks,float share) {
  float limit=.8-.5*share, soft=.02+fwidth(marks.a);
  return smoothstep(limit-soft,limit+soft,marks.a);
}

// The legs are plain: satin metal below, matt dark enamel above, and brass
// rings. Tone changes only along them and over a long way, so that nothing on
// these thin shapes can read as a pattern.
vec3 tripod(vec3 n, vec3 r, vec3 key, vec3 fill, vec3 moon, vec3 amber, vec3 ambient) {
  // A pixel may straddle a large arc of a thin tube. Broaden the
  // specular lobe by the variance of the normal across that pixel and
  // conserve its energy as the viewing distance changes.
  vec3 dx=dFdx(n), dy=dFdy(n);
  float variance=(dot(dx,dx)+dot(dy,dy))/12.;
  float shininess=kind==${finishes.brace}. ? 9. : kind==${finishes.carbon}. ? 7. : 15.;
  float weight=1./(1.+shininess*variance);
  vec3 v=-reflect(r,n);
  float sky=highlight(dot(n,normalize(v+key)),shininess*weight);
  float glow=highlight(dot(n,normalize(v+fill)),shininess*weight);
  // The sky fills the upper hemisphere. Its broad reflection survives
  // even at a distance where a bright point reflection disappears.
  vec3 skylight=moon*(.09-.078*weight*r.y);
  vec3 sheen=skylight+weight*(.32*moon*sky+.39*amber*glow);
  vec3 surface=ambient*vec3(.63,.69,.76)+sheen;
  float tone=textureLod(worn,vec2(.3,local.y/1100.),5.).g;
  float ends=1.-smoothstep(0.,.3,min(st.y,1.-st.y));
  // At grazing incidence the bars reflect the dark surroundings.
  // Average that reflection over the curvature inside the pixel too.
  float facingEye=abs(dot(n,v));
  vec3 horizon=vec3(.083,.129,.19);
  if (kind==${finishes.carbon}.) {
    // The clamp slides over the lower end and has rubbed it a little.
    float rubbed=smoothstep(.7,.95,st.y);
    surface=ambient*(vec3(.13,.15,.19)+.05*tone+.05*rubbed)+.4*sheen+.12*skylight;
    horizon*=.6;
  } else if (kind==${finishes.ferrule}.) {
    surface=ambient*vec3(.78,.49,.26)+.12*amber+sheen*vec3(.76,.55,.31);
    surface*=1.-.3*ends;
    horizon=vec3(.16,.11,.074);
  } else if (kind==${finishes.clamp}.) {
    surface=.18*ambient+.38*sheen;
    surface*=1.-.2*ends;
    horizon*=.74;
  }
  // Dried earth from many nights outside darkens the feet.
  float soil=smoothstep(318.,388.,local.y+40.*(tone-.3));
  surface=mix(surface,ambient*vec3(.27,.215,.16),.75*soil);
  surface=mix(horizon*(1.-.5*soil),surface,smoothstep(.0,.78,facingEye));
  // The legs meet under the wide head.
  return surface*mix(.42,1.,smoothstep(78.,122.,local.y));
}

float fromColumn() { return length(local.xz-vec2(${column.axis.join('.,')}.)); }
bool onHead() { return fromColumn()<65. && local.y>-56.; }
// Light that reaches the head between the tube above and the legs below.
float headShade() {
  // Knobs and levers stand clear of it.
  if (fromColumn()>34.) return 1.;
  float y=local.y, shade=mix(.5,1.,smoothstep(-56.,-14.,y));
  ${ledges(column)}
  return shade;
}

// Marks of the lathe run around a part and pull each reflection out across
// them: into a line along a shaft, into two opposite fans on a flat face.
bool flatFace() { return dot(fwidth(facing),vec3(1.))<1e-4; }
float turned(vec3 n,vec3 v,vec3 l) {
  vec3 h=normalize(v+l);
  if (flatFace()) {
    vec2 disc=st-.5;
    float across=dot(disc,vec2(-h.x,h.y))/max(.001,length(disc)*length(h.xy));
    return .75*pow(abs(across),7.);
  }
  return pow(max(0.,dot(normalize(n.xz),normalize(h.xz))),22.);
}

vec3 telescope(vec3 n, vec3 r, float edge, vec3 key, vec3 fill) {
  float s=st.x, t=st.y;
  bool tube=kind==3. || kind==${finishes.hood}. || kind==${finishes.barrel}. || kind==${finishes.finder}.;
  bool leg=kind==${finishes.carbon}. || (kind<=${finishes.strut}. && kind>=${finishes.ferrule}.);
  bool head=!tube && !leg && onHead();
  vec3 moon=vec3(.43,.68,1.);
  vec3 amber=vec3(1.,.53,.19);
  float top=smoothstep(-.13,.36,-n.y);
  float blue=max(0.,dot(n,key)), warm=max(0.,dot(n,fill));
  float pool=clamp(1.2*sqrt(illuminance(local)),.16,1.);
  vec3 sky=mix(amber*(.26+pool*warm),moon,top);
  vec3 ambient=moon*(.18+.41*blue)+amber*pool*(.10+.55*warm);
  if (leg) return tripod(n,r,key,fill,moon,amber*pool,ambient);
  vec4 marks=wear(st,local,tube,head);
  float haze=marks.g, grain=marks.b-.5;
  // No tube is perfectly round. The reflections waver along it.
  r.y+=.13*(haze-.3)+.02*grain;
  // Broad reflections of the sky and grass, narrow highlights on
  // polished bevels. Warmth falls away on the far side of the tube.
  float sheen=highlight(dot(r,key),26.);
  float strip=highlight(1.-abs(r.y+.72),7.);
  float glint=highlight(dot(r,fill),16.);
  vec3 specular=moon*(.42*sheen+.31*strip)+amber*(.89*glint*pool);
  specular+=sky*(.74*pow(edge,3.)+.36*highlight(n.y,8.)*pool);
  vec3 albedo=vec3(.115,.13,.15);
  // The reflected horizon runs along the tube. Widen thin strokes
  // by the normal footprint so grazing highlights travel smoothly.
  float horizon=r.y-.085*r.x+.11;
  float width=sqrt(.011+sq(.38*fwidth(horizon)));
  float line=exp2(-sq(horizon/width))*.105/width;
  specular+=line*vec3(.39,.32,.28)+moon*.085*max(0.,-r.y);
  // Dust hides in plain view and shows where the light grazes it.
  float graze=sq(edge)+.5*sheen+.5*glint+.35*line;
  vec3 dust=haze*graze*(.16*moon+.2*amber*pool*warm);
  float ends=1.-smoothstep(0.,.3,min(t,1.-t));
  vec3 bare=vec3(.62,.64,.66);
  float polish=.58, scuffs=marks.r*.5, flake=0.;
  if (tube) {
    // Pearl enamel with recessed rings around the dew shield.
    albedo=vec3(.76,.81,.84)*(1.+.07*grain);
    polish=.86;
    float gap=99.;
    if (kind==${finishes.barrel}.) gap=.75*${bandGap(barrel)};
    if (kind==${finishes.finder}.) gap=1.6*${bandGap(finder)};
    if (kind==${finishes.hood}.) gap=115.*min(t,1.-t);
    float shadow=mix(.58,1.,smoothstep(4.,17.,gap));
    // Dirt gathers along the bands, where a cloth does not reach.
    float dirt=clamp(.7*(haze-.12)+.9*haze*exp2(-gap/16.),0.,.75);
    albedo*=mix(vec3(1.),vec3(.52,.47,.40),dirt);
    // The bands have been moved, and the enamel broke along them.
    flake=.45*flaked(marks,.3*exp2(-sq((gap-6.)/7.)));
    scuffs=.45*marks.r;
    bare=vec3(.19,.18,.18);
    albedo*=shadow;
    specular*=shadow;
    // Dew settles first on what faces the open sky.
    float dew=smoothstep(.1,.75,-n.y)*smoothstep(.25,.6,marks.a+.4*t);
    dust+=dew*moon*.055;
    specular*=1.-.4*dew;
    if (kind==${finishes.hood}.) {
      float trim=engraving(4.*t,.095);
      albedo=mix(albedo,vec3(.17,.21,.24),trim);
    }
  } else if (kind==1. || kind==${finishes.drawtube}.) {
    albedo=vec3(.60,.66,.76)*(1.+.3*grain);
    polish=1.14;
    if (kind==${finishes.drawtube}.) {
      float index=engraving(20.*t,.33)*engraving(4.*s,.50);
      albedo*=1.-.73*index;
    }
  } else if (kind==2. || kind==${finishes.dial}.) {
    // Old brass: brown in the corners and in patches, bright on the edges
    // that cloth and fingers reach.
    float tarnish=clamp((head ? .6 : 1.5)*(haze-.16)+.5*ends-.75*edge,0.,1.);
    albedo=mix(vec3(.93,.59,.29),vec3(.36,.265,.155),tarnish)*(1.+.35*grain);
    polish=1.34-.85*tarnish;
    bare=vec3(1.,.72,.40);
    specular*=vec3(1.,.81,.56);
    specular+=amber*(.105+.16*edge+.23*top*blue)*(1.-.6*tarnish);
    if (kind==${finishes.dial}.) {
      float major=engraving(12.*s,.14), minor=engraving(48.*s,.32);
      float tick=max(major,minor*(1.-smoothstep(.36,.47,t)));
      albedo=mix(vec3(.08,.093,.11),vec3(1.,.96,.87)*(1.-.5*haze),tick);
      specular+=.32*tick*(1.-.6*haze);
      polish=.42;
    }
  } else if (kind==${finishes.grip}.) {
    float knurl=engraving(s*22.,.41);
    albedo*=.7+knurl*.93;
    // Dust stays between the ribs, hands keep their crests smooth.
    albedo+=vec3(.12,.105,.085)*haze*(1.-knurl);
    polish=.18+.55*knurl*(1.-.5*haze);
  } else {
    // Black paint, grey with dust and worn through on the edges.
    albedo+=.12*haze;
    flake=.8*flaked(marks,.1+.5*ends);
  }
  if (head) {
    // The far side of the head turns away from the lamp and the last light.
    vec3 v=-reflect(r,n);
    float side=mix(.34,1.,smoothstep(-.75,.35,-n.x+.3*n.z));
    bool disc=flatFace();
    ambient*=side*(disc ? .55 : 1.);
    vec3 streaks=.55*moon*turned(n,v,key)+.85*amber*pool*turned(n,v,fill);
    specular=(disc ? .3 : .5)*specular*side+streaks*(kind==1. ? 1. : kind==2. ? .8 : disc ? .6 : .35)*mix(vec3(1.),albedo*1.3,disc ? .2 : .6);
    if (kind==1.) albedo*=.55;
    scuffs*=.2;
  }
  polish*=1.18-.75*haze+.25*grain;
  albedo=mix(albedo,bare,flake);
  vec3 surface=albedo*ambient+specular*polish+dust;
#ifdef FILM_DETAIL
  if (filmDetail()>0.) {
    // The boundary of the reflected hills runs across the enamel
    // and the turning brass. Average the narrow edge when the band
    // spans only a few pixels. On a moving camera this is essential.
    float ridge=horizon+.036*sin(12.*r.x+3.*r.z)+.014*sin(24.*r.z);
    float soft=.023+.67*fwidth(ridge);
    float lastLight=exp2(-sq(ridge/soft))*.023/soft;
    float dawn=smoothstep(-.2,.8,-r.x);
    float smoothMetal=clamp(.85*polish+.4*edge-.28*haze,.0,1.);
    vec3 horizonLight=mix(vec3(.17,.29,.45),vec3(.75,.33,.096),dawn);
    surface+=smoothMetal*lastLight*horizonLight*(.4+.75*albedo);
    surface*=1.-.26*smoothMetal*smoothstep(-soft,soft,ridge)*exp2(-sq((ridge-.1)/.23));
    if (tube) {
      // A cold sky lends a blue edge to the clear finish; the small
      // lamp registers as a separate, warm line rolling around it.
      float sheen=highlight(dot(r,fill),95.)/(1.+25.*sq(fwidth(r.y)));
      surface+=amber*pool*sheen*(.48-.24*haze)+.09*moon*sq(edge);
      surface*=1.+.085*grain-.13*haze;
    }
    if (kind==2. || kind==1.) {
      float cuts=engraving(27.*t+.06*haze,.23);
      float bevel=1.-smoothstep(.01,.17,min(t,1.-t));
      surface*=.96+grain*.15+.065*cuts-.19*bevel*(1.-edge);
      surface+=bevel*sky*(.15+.14*edge)*albedo;
    }
  }
#endif
  // A scratch turns some light towards the eye from wherever it comes.
  // Through the enamel it shows the dark ground.
  vec3 cut=tube ? vec3(.2,.21,.23)*ambient+.25*specular : bare*(ambient+.45*sky*(.35+top))+.4*specular;
  surface=mix(surface,cut,scuffs);
  return head ? surface*headShade() : surface;
}
`;
