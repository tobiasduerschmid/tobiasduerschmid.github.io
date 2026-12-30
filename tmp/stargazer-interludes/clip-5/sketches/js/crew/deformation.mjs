// A change of pose stretches one direction on the skin and can compress
// the perpendicular direction at the same point. Estimate that deformation
// on the mesh. A rigid camera move, turn or nod must give unit stretch.
// See Nagano et al., Skin Microstructure Deformation (SIGGRAPH 2015).
// This analytic slope response is an approximation for the moving player.
export const strainResponse=`
  void deformPores(inout Surface layer,vec3 rest,vec3 moving,float contribution){
    vec3 a=dFdx(rest),b=dFdy(rest);
    vec3 c=dFdx(moving),d=dFdy(moving);
    // Orthogonalize the pixel footprints in the bind pose. Apply exactly
    // the same transform to the current tangents. All lengths in metres.
    float inv=inversesqrt(max(dot(a,a),1.e-15));
    vec3 u=a*inv,tu=c*inv;
    float crossTerm=dot(u,b);
    vec3 v=b-crossTerm*u;
    float vv=dot(v,v);
    float norm=inversesqrt(max(vv,1.e-15));
    v*=norm;
    vec3 tv=(d-crossTerm*tu)*norm;
    float trust=smoothstep(1.e-12,1.e-10,min(vv,dot(a,a)))*contribution;
    // Eigenvalues of the 2x2 right Cauchy-Green tensor. Form the
    // projectors directly to avoid flips where its eigenvalues coincide.
    float m=dot(tu,tu),n=dot(tv,tv);
    float mean=.5*(m+n);
    vec2 twist=vec2(.5*(m-n),dot(tu,tv));
    float radius=length(twist);
    vec2 axis=twist/max(1.e-6,radius);
    vec2 extension=sqrt(clamp(mean+vec2(radius,-radius),vec2(.42),vec2(2.18)))-1.;
    // Compressed ridges stand up. Stretched ridges flatten. The existing
    // surface parametrisation already changes the spacing of the pores.
    vec2 gain=clamp(-1.43*extension,vec2(-.38),vec2(.31))*trust;
    vec2 slope=vec2(dot(layer.slope,u),dot(layer.slope,v));
    vec2 polar=mat2(axis.x,axis.y,axis.y,-axis.x)*slope;
    vec2 adjustment=.5*((gain.x+gain.y)*slope+(gain.x-gain.y)*polar);
    layer.slope+=adjustment.x*u+adjustment.y*v;
    layer.wet-=.19*(gain.x+gain.y);
  }
`;
