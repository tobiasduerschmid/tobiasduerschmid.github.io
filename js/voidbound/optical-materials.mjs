import { barrel, finder, finishes } from './optical-instruments.mjs';

// Compile distance to the nearest band in model units, including bands
// just past the ends of the tube. Flat end faces have their own finish.
function bandGap({start,end,bands}) {
  return bands.filter(d=>d>=start-24 && d<=end+24)
    .map(d=>`abs(t*${end-start}.-${d-start}.)`)
    .reduce((a,b)=>`min(${a},${b})`);
}

// S turns once around a shaft, T runs from shoulder to shoulder. Filter
// periodic marks by their area within one pixel so camera travel doesn't
// turn a fine knurl or a scale into a moving interference pattern.
export const opticalShader = `
float engraving(float x, float duty) {
  float span=max(fwidth(x),.0001);
  float a=x+.5*(duty-span), b=a+span;
  return (duty*(floor(b)-floor(a))+min(fract(b),duty)-min(fract(a),duty))/span;
}

vec3 lens(vec3 r, float edge) {
  vec2 p=2.*st-1.;
  float radius=length(p);
  if (phase==2.) {
    float earth=highlight(dot(r,normalize(vec3(.67,-.53,.62))),6.);
    return vec3(.018,.034,.065)+vec3(.135,.29,.47)*earth*(1.-radius);
  }
  // A shallow curved element sees the twilight horizon and the pale
  // zenith at different angles. The iris remains recessed in its rim.
  vec2 dir=p+.33*r.xy;
  float sky=smoothstep(-.24,.51,dir.y);
  float arc=win(vec2(dir.x*1.7,(dir.y+.35-.4*sq(dir.x))*8.));
  float glint=win((dir-vec2(.33,.34))*vec2(9.,13.));
  float crescent=win(vec2(11.*(radius-.74),1.7*(p.x-.42)))*smoothstep(.1,.57,p.y);
  vec3 coating=mix(vec3(.015,.023,.06),vec3(.081,.194,.308),sky);
  coating+=arc*vec3(.16,.125,.084)+glint*vec3(.56,.79,.95)+crescent*vec3(.16,.32,.47);
  return coating*(1.-.74*smoothstep(.7,.98,radius))+.18*edge*vec3(.5,.8,1.);
}

// Keep each diagonal tow of carbon fibre below the pixel Nyquist limit.
// Multiplying two sharp line patterns creates a second, faster frequency.
float tow(float cycles) {
  float density=length(vec2(dFdx(cycles),dFdy(cycles)));
  return cos(6.2831853*cycles)*(1.-smoothstep(.12,.49,density));
}

vec3 tripod(vec3 n, vec3 r, vec3 key, vec3 fill, vec3 moon, vec3 amber,
            vec3 ambient, float flecks) {
  // A pixel may straddle a large arc of a thin tube. Broaden the
  // specular lobe by the variance of the normal across that pixel and
  // conserve its energy as the viewing distance changes.
  vec3 dx=dFdx(n), dy=dFdy(n);
  float variance=(dot(dx,dx)+dot(dy,dy))/12.;
  float shininess=kind==${finishes.brace}. ? 9. : 15.;
  float weight=1./(1.+shininess*variance);
  vec3 v=-reflect(r,n);
  float sky=highlight(dot(n,normalize(v+key)),shininess*weight);
  float glow=highlight(dot(n,normalize(v+fill)),shininess*weight);
  // The sky fills the upper hemisphere. Its broad reflection survives
  // even at a distance where a bright point reflection disappears.
  vec3 skylight=moon*(.09-.078*weight*r.y);
  vec3 sheen=skylight+weight*(.32*moon*sky+.39*amber*glow);
  vec3 surface=ambient*vec3(.63,.69,.76)+sheen;
  // At grazing incidence the bars reflect the dark surroundings.
  // Average that reflection over the curvature inside the pixel too.
  float facingEye=abs(dot(n,v));
  vec3 horizon=vec3(.083,.129,.19);
  if (kind==${finishes.carbon}.) {
    float braid=tow(7.*st.x-28.*st.y)+tow(7.*st.x+28.*st.y);
    surface=ambient*(vec3(.15,.18,.24)+.055*braid)+.36*sheen+.26*skylight;
    horizon*=.67;
  } else if (kind==${finishes.ferrule}.) {
    surface=ambient*vec3(.90,.56,.29)+.15*amber+sheen*vec3(.76,.55,.31);
    horizon=vec3(.19,.13,.085);
  } else if (kind==${finishes.clamp}.) {
    surface=.20*ambient+.38*sheen;
    horizon*=.74;
  }
  surface=mix(horizon,surface,smoothstep(.0,.78,facingEye));
  return surface*(1.+.47*flecks);
}

vec3 telescope(vec3 n, vec3 r, float edge, vec3 key, vec3 fill, float grain, float rough) {
  float s=st.x, t=st.y;
  float flecks=clamp(.85*(grain-.52)+.41*(rough-.34),-.32,.23);
  vec3 moon=vec3(.43,.68,1.);
  vec3 amber=vec3(1.,.53,.19);
  float top=smoothstep(-.13,.36,-n.y);
  float blue=max(0.,dot(n,key)), warm=max(0.,dot(n,fill));
  float pool=clamp(1.2*sqrt(illuminance(local)),.16,1.);
  vec3 sky=mix(amber*(.26+pool*warm),moon,top);
  vec3 ambient=moon*(.18+.41*blue)+amber*pool*(.10+.55*warm);
  if (kind==${finishes.carbon}. || (kind<=${finishes.strut}. && kind>=${finishes.ferrule}.)) {
    return tripod(n,r,key,fill,moon,amber*pool,ambient,flecks);
  }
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
  float polish=.58;
  if (kind==3. || kind==${finishes.hood}. || kind==${finishes.barrel}. || kind==${finishes.finder}.) {
    // Pearl enamel with recessed rings around the dew shield.
    albedo=vec3(.76,.81,.84);
    flecks*=.72;
    polish=.82;
    float shade=1.;
    if (kind==${finishes.barrel}.) shade=smoothstep(6.,23.,${bandGap(barrel)});
    if (kind==${finishes.finder}.) shade=smoothstep(4.,11.,${bandGap(finder)});
    if (kind==${finishes.hood}.) shade=smoothstep(.06,.2,min(t,1.-t));
    float shadow=mix(.64,1.,shade);
    albedo*=shadow;
    specular*=shadow;
    if (kind==${finishes.hood}.) {
      float trim=engraving(4.*t,.095);
      albedo=mix(albedo,vec3(.17,.21,.24),trim);
    }
  } else if (kind==1. || kind==${finishes.drawtube}.) {
    albedo=vec3(.64,.70,.81);
    polish=1.14;
    if (kind==${finishes.drawtube}.) {
      float index=engraving(20.*t,.33)*engraving(4.*s,.50);
      albedo*=1.-.73*index;
    }
  } else if (kind==2. || kind==${finishes.dial}.) {
    albedo=vec3(.93,.59,.29);
    polish=1.34;
    specular*=vec3(1.,.81,.56);
    specular+=amber*(.105+.16*edge+.23*top*blue);
    if (kind==${finishes.dial}.) {
      float major=engraving(12.*s,.14), minor=engraving(48.*s,.32);
      float tick=max(major,minor*(1.-smoothstep(.36,.47,t)));
      albedo=mix(vec3(.08,.093,.11),vec3(1.,.96,.87),tick);
      specular+=.32*tick;
      polish=.42;
    }
  } else if (kind==${finishes.grip}.) {
    float knurl=engraving(s*22.,.41);
    albedo*=.7+knurl*.93;
    polish=.18+.55*knurl;
  }
  return (albedo*ambient+specular*polish)*(1.+flecks);
}

vec3 panels(vec3 light, vec3 r, float grain) {
  vec2 cell=st*vec2(11.,8.);
  float vertical=engraving(cell.x,.069), across=engraving(cell.y,.078);
  float wiring=engraving(cell.x*4.,.044);
  float line=1.-(1.-vertical)*(1.-across);
  float frost=texture(basalt,st*.46).r;
  float sky=smoothstep(-.85,.12,r.y+.41*r.x);
  vec3 glass=mix(vec3(.007,.021,.082),vec3(.073,.153,.34),sky);
  glass*=.54+.52*grain+.72*frost;
  return mix(glass+.14*wiring+.22*light,vec3(.52,.59,.68),line);
}

vec3 mirror(vec3 light, vec3 r) {
  // The reflected horizon changes across each curved segment, with
  // discrete slopes at the joins. The narrow bevel catches direct sun.
  vec2 segment=local.xy-(st-.5)*1.319;
  vec2 slope=r.xy-.173*segment-.19*(st-.5);
  float band=slope.y+.47*slope.x-.23+.04*sin(segment.x*3.);
  float glint=exp2(-sq((band-.15)*12.));
  float horizon=smoothstep(-.27,.38,band);
  vec3 gold=mix(vec3(.32,.105,.018),vec3(.93,.62,.211),horizon);
  gold+=vec3(.12,.095,.073)*sin(6.6*band);
  float d=abs(st.y-.5)+max(0.,abs(st.x-.5)-.25)*1.732;
  float feather=max(.009,.55*fwidth(d));
  float seam=smoothstep(.413-feather,.413+feather,d);
  float bevel=smoothstep(.427-feather,.427+feather,d);
  vec3 face=gold+glint*vec3(.74,.68,.47)+.13*light;
  return mix(face,mix(vec3(.21,.105,.03),vec3(.99,.8,.43),bevel),seam);
}`;
