varying vec3 skin;
void tiger(inout vec3 c){
  vec3 p=skin;
  float y=p.y+.082;
  float z=p.z;
  float speckle=texture2D(oceanMap,vec2(z,y)*3.).a;
  float grain=texture2D(oceanMap,vec2(z,y)*17.).a;
  float side=abs(p.x);
  float bands=sin(z*62.+2.8*sin(z*12.)+sin(z*26.)*.8+y*6.+.7*sin(31.*y+z*3.)+.45*speckle);
  float taper=smoothstep(-.058,.095,y+.048*cos(z*29.));
  float stripes=smoothstep(.97-taper*.8,1.,bands)*taper;
  stripes*=smoothstep(-.65,-.42,z)*(1.-smoothstep(.4,.67,z))*(1.-smoothstep(.21,.34,side));
  c*=1.-.78*stripes;
  c*=.8+.33*grain;
  c+=vec3(.18,.18,.16)*(1.-smoothstep(-.092,-.062,y+.009*speckle))*(1.-smoothstep(.2,.32,side));
  for(int i=0;i<5;i++){
   float u=float(i);
   float slit=abs(z-.444-u*.025+1.76*y*y+.125*y+.012*y*sin(clockTime*3.+u*.3)+.001*grain);
   c*=1.-.71*(1.-smoothstep(.0007,.0064,slit))*(1.-smoothstep(.052,.103,abs(y-.003)+u*.004))*smoothstep(.16,.19,side);
  }
  float eye=length(vec2(z-.777,y-.015));
  if(side>.117){
    c=mix(c,vec3(.24,.21,.14),1.-smoothstep(.016,.021,eye));
    c=mix(c,vec3(.003,.006,.009),1.-smoothstep(.013,.016,eye));
    c+=vec3(.88)*(1.-smoothstep(.001,.004,length(vec2(z-.783,y-.021))));
  }
}
