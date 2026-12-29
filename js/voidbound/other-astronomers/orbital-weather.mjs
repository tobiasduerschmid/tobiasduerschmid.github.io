// The sunlit ocean beneath the completed array. Draw the cloud decks in
// planet coordinates so the weather turns with the sea under the camera.
export const orbitalWeather = /* glsl */`
  // Gas is an 80³ tile of two independent turbulent fields. Keep the far
  // cloud bands smooth all the way to the limb at single sample resolution.
  vec2 eddies(vec3 position, float footprint) {
    float mip = max(0., log2(max(.01, 80.*footprint)));
    return textureLod(gas, position, mip).rg-.5;
  }
  // Shear the cloud bands into a cyclone. Keep its calm centre and its
  // windward wall separate so their shadow moves across the ocean below.
  vec3 flow(vec3 p, float grain, out float wall, out float eye) {
    const vec3 pole = vec3(-.208,.458,.864);
    vec3 axis = normalize(pole);
    vec2 bend = eddies(1.75*p+.43,grain*1.75);
    float r = length(p-axis)*(1.+.10*bend.y);
    float twist = 6.35*exp(-r*19.3);
    vec3 q = mix(axis*dot(axis,p),p,cos(twist)) + cross(axis,p)*sin(twist);
    wall = exp(-pow(abs(r-.0115)*195.,2.));
    eye = smoothstep(.0028,.0085,r);
    vec2 waves = eddies(6.7*p+.26,6.7*grain);
    return q+.022*vec3(bend.x,.51*bend.y,-bend.x)+.0068*vec3(waves.x,waves.y,-waves.y);
  }
  // Low maritime cloud streets, broken into towers at the leading edges.
  float bank(vec3 p, float grain) {
    float wall, eye;
    vec3 q = flow(p,grain,wall,eye);
    vec3 strand = q*vec3(.78,1.46,.95);
    vec2 a = eddies(1.28*strand+.187,2.*grain);
    vec2 b = eddies(3.55*strand+.73,5.*grain);
    vec2 c = eddies(8.4*q-.19,9.*grain);
    // The tops of the towers boil up through the sheared layers.
    vec2 d = eddies(p*22.2+.8,13.*grain);
    vec2 e = eddies(p*46.8-.91,28.*grain);
    vec2 g = eddies(p*82.3+.27,51.*grain);
    float front = .55*a.x+.41*b.x+.26*c.x+.22*d.x+.14*e.x+.092*g.x;
    float towers = .27*(.25-abs(b.y))+.20*(.25-abs(c.y))+.14*(.25-abs(e.y));
    return (front+towers+.29*wall+.435)*eye-.47;
  }
  vec3 oceanFromOrbit(vec3 p, vec3 n, vec3 d, float light, float grain, float facing, vec3 rim) {
    vec3 sunward = toPlanet*normalize(sun-n*dot(n,sun)+1e-4);
    vec3 bearing = toPlanet*d;
    // Two altitudes cross the sight line at different points. The sun
    // strikes the cloud tops first and casts the shadow downwind.
    vec3 low = normalize(p-bearing*(.0015/max(.14,facing)));
    float base = bank(low,grain);
    float middle = bank(normalize(low+.0016*sunward),grain);
    float high = bank(normalize(low+.0039*sunward),grain);
    float cover = smoothstep(-.079,.165,base);
    float thick = smoothstep(.01,.33,base);
    float shadow = smoothstep(-.05,.29,bank(normalize(p+.004*sunward),grain));
    float bulge = clamp(.93+1.63*(base-middle)+.78*(base-high),.47,1.22);
    vec3 tops = mix(vec3(.31,.54,.74),vec3(1.,.97,.89),clamp(.23+.77*thick+.35*(base-middle),0.,1.));
    tops *= light*bulge*(.57+.75*thick);
    vec2 currents = eddies(.91*p,grain)+.38*eddies(p*3.7,3.7*grain);
    float glitter = pow(max(dot(n,normalize(sun-d)),0.),23.);
    vec3 water = mix(vec3(.002,.046,.103),vec3(.009,.187,.196),smoothstep(-.43,.54,currents.x));
    water = (water*(1.+.37*currents.y)+vec3(.57,.84,.95)*glitter*.32)*light*(1.-.68*shadow);
    vec3 surface = mix(water,tops,cover*(.63+.36*thick));
    vec3 ice = normalize(p-bearing*(.006/max(.14,facing)));
    float wall, eye;
    vec3 wind = flow(ice,grain,wall,eye)*vec3(1.95,5.6,2.);
    float veil = eddies(wind,5.*grain).g+.41*eddies(3.1*wind,15.*grain).g;
    surface = mix(surface,vec3(.72,.85,.98)*light,.32*smoothstep(.13,.59,veil));
    float path = exp(-12.*facing);
    return mix(surface,vec3(.032,.152,.29)*(.42+light),.58*exp(-5.1*facing)) + rim*.67*path;
  }
`;
