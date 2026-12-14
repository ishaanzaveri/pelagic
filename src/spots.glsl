varying vec3 skin;
// Follow the back down the flanks, keeping the dots in rest coordinates.
void spots(inout vec3 c) {
  float z=skin.z;
  float h=skin.y+.16*z+.07;
  float mask=smoothstep(-.093,-.018,h);
  vec2 uv=vec2(z+.05*h,abs(skin.x)-h*.72);
  uv*=vec2(17.,19.);
  uv+=.12*sin(uv.yx*1.36);
  vec2 cell=floor(uv);
  vec2 jitter=fract(sin(vec2(dot(cell,vec2(14.17,11.63)),dot(cell,vec2(21.79,61.39))))*3257.5);
  vec2 delta=fract(uv)-.5+(jitter-.5)*.38;
  float r=length(delta);
  float spot=1.-smoothstep(.08,.16+jitter.y*.08,r);
  float stripe=1.-smoothstep(.025,.13,abs(fract(uv.x*.25)-.5));
  c=mix(c,c*.71+vec3(.014,.030,.045),mask);
  c+=vec3(.6,.61,.5)*mask*(.85*spot+.105*stripe);
}
