// Finishes for the shell. Distances on a mirror are fractions of the height
// of the triangle. On the frame they are fractions of the shell radius. Fade
// each feature at its own projected size, including when seen in a mirror.

export const mirrorFinish = `
#ifdef FILM_DETAIL
// A ground edge under the silvering, a narrow retaining lip, then the glass.
// The stencil pass composites this over an already complete reflection.
vec4 silvering(vec3 footprint, float graze, float closed, float most) {
  float seam = min(bary.x,min(bary.y,bary.z));
  float pixel = max(.00001,seam == bary.x ? footprint.x : seam == bary.y ? footprint.y : footprint.z);
  float polish = smoothstep(44.,240.,1./pixel);
  float glass = smoothstep(75.,410.,1./most);
  float shoulder = 1.-smoothstep(.0055-.6*pixel,.0055+.6*pixel,seam);
  float bevel = exp(-pow(abs(seam-.004)/max(.0011,.65*pixel),2.))*min(1.,.002/pixel);
  float fillet = exp(-pow(abs(seam-.007)/max(.0007,.65*pixel),2.))*min(1.,.0014/pixel);
  vec2 p = vec2(bary.y-bary.z,bary.x*1.73205);
  float finish = .4+.6*n2(p*31.+12.*mine.x);
  vec3 gold = vec3(.92,.53,.18)*finish;
  vec3 rim = (gold*bevel+vec3(.065,.12,.22)*fillet)*(.18+.82*opened);
  float edge = polish*(1.-.55*closed);
  vec4 layer = vec4(rim,.55*shoulder+.2*fillet)*edge;
  if (glass > 0.) {
    // Small differences in coating thickness tint the pane with the angle.
    // A faint meniscus follows the twenty-five individual silvered fields.
    float haze = n2(p*8.+mine.x*11.)+.22*n2(p*47.);
    vec3 hue = .5+.5*cos(vec3(.35,2.3,4.7)+5.5*haze+3.*graze);
    vec3 d = abs(fract(5.*bary+.5)-.5)*.2;
    float groove = min(d.x,min(d.y,d.z));
    float lip = exp(-pow(abs(groove-.0024)/max(.00065,.80*most),2.))*min(1.,.0012/most);
    float fog = .013*(.25+graze)*haze;
    vec3 gleam = fog*(vec3(.23,.48,1.)+.65*hue)+lip*gold*.095;
    layer += vec4(gleam,.02*haze+.16*lip)*glass*(1.-.48*closed);
  }
  return layer;
}
#endif`;

export const bronzeFinish = `
#ifdef FILM_DETAIL
// An inset return folds over each seam in the cladding. The two sides have
// different normals. Its polished side catches the star as a narrow stripe.
void foldedEdge(vec2 to, float foot, inout float tone, inout float shine, inout vec2 leans) {
  float depth = min(to.x,to.y);
  float wide = max(foot*.75,.000070);
  float shoulder = exp(-pow(abs(depth-.00023)/wide,2.))*min(1.,.000105/wide);
  float lip = exp(-pow(abs(depth-.00043)/wide,2.))*min(1.,.000072/wide);
  vec2 edge = to.x < to.y ? vec2(.1,.76) : vec2(.76,.1);
  leans += edge*(.11*lip-.21*shoulder);
  shine += .68*shoulder+.38*lip;
  tone *= 1.+.21*lip-.23*shoulder;
  // Two countersunk fasteners straddle each end of a broad plate. The
  // round caps are proud of a dark washer, flush with the rest of the rim.
  float visible = 1.-smoothstep(.000095,.00034,foot);
  vec2 cap = (to-vec2(.00092,.00097))/.00031;
  float r = length(cap);
  float socket = (1.-smoothstep(.97,1.44,r))*visible;
  float crown = (1.-smoothstep(.53,.88,r))*visible;
  tone *= 1.-.83*socket+1.14*crown;
  shine = mix(shine,1.35,crown);
  leans += .64*cap*crown;
}

// Two scales of hammering break up a long highlight. Light scattered by the
// brushed surface stays warm on the exposed edge and goes blue in shadow.
vec3 burnished(vec3 rgb, vec2 uv, float foot, float d, float edge, float clear_,
               float lets, float polish, float line, float off, float gold) {
  float side = smoothstep(-.54,.42,d);
  float goldFace = max(gold,smoothstep(.1,.6,metal.r));
  float sheen = smoothstep(.13,.91,polish);
  float open_ = clear_*(1.-.86*line);
  float reflected = 1.-smoothstep(.75,1.5,off);
  vec3 sky = vec3(.076,.145,.31)*(.15+.85*edge)*(.36+.64*sheen);
  vec3 flare = vec3(.50,.26,.086)*(.25+.75*edge)*(.16+.84*sheen);
  rgb += open_*(sky*(1.-side)*(.5+.5*opened)+flare*side*lets);
  // Silver highlights over a warm base, with the hue of the metal in the
  // midtones. The shadowed sides of the thick rings get a soft blue return.
  float highlight = smoothstep(.4,4.8,rgb.r)*(.28+.36*goldFace+.24*reflected);
  rgb += vec3(0.,.21,.31)*rgb.r*highlight;
  if (kind > 0) {
    rgb += open_*vec3(.026,.050,.105)*(.55+edge)*(1.-side)*(.6+polish);
    rgb += open_*vec3(.054,.027,.011)*side*(.5+.5*polish)*lets;
  }
  float seen = 1.-smoothstep(.0005,.0036,foot);
  if (seen > 0.) {
    float oxide = n2(uv*vec2(62.,117.));
    float tooth = n2(uv*vec2(350.,650.)+19.);
    float fine = 1.-smoothstep(.00024,.0012,foot);
    float rough = .75*oxide+.25*tooth-.5;
    vec3 patina = mix(vec3(.58,.81,.92),vec3(1.,.93,.73),smoothstep(-.35,.23,rough));
    rgb *= mix(vec3(1.),patina,.72*seen*(1.-goldFace));
    rgb *= 1.+seen*(.65*rough+fine*.46*(tooth-.5));
    // Abrasive strokes along the rim, soft as soon as they fall below a pixel.
    float brushed = 1.-smoothstep(.000045,.00025,foot);
    if (brushed > 0.) {
      float hair = n2(uv*vec2(186.,4940.)+7.);
      float scars = smoothstep(.64,.93,hair)*smoothstep(.4,.83,oxide);
      rgb *= 1.+brushed*(.23*(hair-.5)-.29*scars);
      rgb += open_*lets*vec3(.55,.33,.15)*scars*brushed*(.11+side*sheen);
    }
  }
  return rgb;
}
#endif`;
