// High mare's tails lit from underneath. The camera ascends through a clear
// patch in the middle. Rays meet the cloud shell in kilometres, so separate
// parts of the bank slide behind one another as the viewpoint rises.
export const dawnSky = /* glsl */`
  float threads(vec3 q, float footprint) {
    float sum=0., amplitude=.67;
    for (int i=0;i<6;i++) {
      float weight=1.-smoothstep(.45,1.93,footprint);
      if (weight<=0.) break;
      sum+=amplitude*weight*(textureLod(gas,q,0.).r-.5);
      q=2.13*q.yzx+vec3(.151,.618,.33);
      footprint*=2.13;
      amplitude*=.58;
    }
    return sum;
  }

  vec3 dawn(vec3 way, vec3 sky) {
    float height=1.-smoothstep(1.7,6.,high);
    float altitude=max(0.,way.y-horizon(high));
    if (altitude<.001 || height<=0.) return sky;
    float across=length(way-toSun);
    float crown=height*smoothstep(.003,.28,altitude);
    // Cold shade above the warm horizon. Keep the original disk and
    // its halo clear of the darkening at the top of the frame.
    vec3 dusk=sky*mix(vec3(1.,.80,.79),vec3(.31,.40,.80),smoothstep(.03,.38,altitude));
    vec3 base=mix(sky,dusk,height*smoothstep(.014,.15,across));
    base+=height*vec3(.20,.039,.022)*exp(-26.*abs(.088-altitude));
    float flight=toShell(6.7,way.y,true);
    vec2 sea=way.xz*flight+.001*eye.xz;
    vec3 q=vec3(sea.x*.0043,sea.y*.0083,.37)+vec3(.325,.207,.242);
    float grain=max(.0001,pixel*flight*.83/max(altitude,.067));
    vec2 curl=vec2(textureLod(gas,q*1.32,0.).r,textureLod(gas,q.zxy+.49,0.).r)-.5;
    q.xy+=.023*curl;
    float ruffle = threads(sea.xyx*vec3(.009,.016,.002)+.485,grain*1.9);
    float cloud=threads(q,grain)*.74+ruffle*.38;
    float shadow=.78*threads(q+vec3(.0016,-.0042,.0024),grain)+.18*ruffle;
    float light=smoothstep(-.07,.27,cloud-shadow);
    // There is a gap round the sun, with broken fire along the edge.
    float fringe=smoothstep(.022,.18,across);
    float area=smoothstep(.008,.063,altitude)*smoothstep(6.,16.,length(sea));
    float density=smoothstep(-.103,.34,cloud+.12*curl.x-.23*(1.-fringe));
    float lining=light*(1.-smoothstep(.061,.41,cloud));
    vec3 shade=mix(vec3(.21,.048,.044),vec3(.035,.045,.096),smoothstep(.025,.35,altitude));
    vec3 red=vec3(1.,.32,.105)*(.43+.81*exp(-3.*across));
    vec3 vapour=shade+red*(.27*light+.91*lining+.25*(1.-density));
    float veil=area*height*mix(.29,.91,fringe)*density;
    return mix(base,vapour,veil)+crown*vec3(.018,.010,.041)*(1.-veil);
  }
`;
