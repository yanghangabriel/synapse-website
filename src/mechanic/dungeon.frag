#version 300 es
precision highp float;
in vec3 p, surface, n, color;
in vec2 uv;
in float strength;
flat in int kind;
uniform sampler2D stone;
uniform vec3 eye, rock, gate;
uniform vec2 resolution;
uniform float time, activation, pulse;
out vec4 frag;

float grain(vec2 q) { return texture(stone,q).r; }
float sq(float a) { return a*a; }

// Port of CavePortalVortex, with a gradually igniting rim and dormant face.
vec3 vortex() {
  vec2 q=(p.xy-gate.xy)/vec2(1.23,1.85);
  float r=max(.003,length(q)), angle=atan(q.y,q.x);
  float distortion=sin(angle*5.+r*19.+time*.65)*.12;
  float depth=log(1.+r*4.);
  float spiral=.5+.5*sin(24.*depth+angle*3.+distortion+time*1.46);
  float threads=pow(.5+.5*sin(angle*9.-depth*14.-time*.82),5.);
  float edge=smoothstep(.74,.98,r+distortion*.25);
  float tunnel=smoothstep(.065,.91,r);
  vec3 mist=vec3(.35,.15,.86), rim=vec3(.21,.65,1.);
  vec3 v=mist*tunnel*(.14+.30*spiral+.10*threads)
      +rim*(edge*(.31+.26*threads)+.13*threads*tunnel);
  float energy=smoothstep(.22,1.,activation);
  return vec3(.047,.035,.084) + v*(.29+energy*1.22)
      +rim*edge*activation*.19 + mist*energy*.09;
}

vec4 particle() {
  float d=dot(uv,uv);
  float soft=sq(max(0.,1.-d));
  if(kind==10) return vec4(.025,.015,.022,soft*.74);
  if(kind==11) return vec4(1.,.45,.087,soft*.18+.31*exp(-d*10.));
  if(kind==12) {
    float t=uv.y*.5+.5;
    float mask=1.-smoothstep(.42,1.,abs(uv.x)+t*.5+.145*sin(uv.y*8.+time*7.+p.z*33.));
    float fire=mask*smoothstep(0.,.19,t)*(1.-smoothstep(.55,1.,t));
    return vec4(1.,.34+.6*fire,.055+fire*.49,fire);
  }
  if(kind==13) return vec4(1.,.66,.22,soft*strength);
  if(kind==14) return vec4(.37,.52,1.,soft*strength*.42);
  if(kind==15) return vec4(.6,.83,1.,soft*strength);
  if(kind==16) return vec4(.58,.43,.33,soft*strength*.31);
  if(kind==17) return vec4(.23,.18,.16,step(d,.8)*strength);
  return vec4(.99,.80,.51,soft*strength);
}

vec3 lamp(vec3 pos, vec3 normal, vec3 view, vec3 hue, float shine) {
  vec3 l=pos-p;
  float d=dot(l,l);
  l*=inversesqrt(.0001+d);
  float diffuse=max(0.,dot(l,normal));
  float spec=pow(max(0.,dot(normal,normalize(l+view))),24.)*shine;
  return hue*(.18+.87*diffuse+spec)/(.27+d);
}

vec3 shade() {
  if(kind==4) return vortex();
  if(kind==5) return mix(vec3(.52,.39,.24),vec3(.62,.94,1.1),smoothstep(.0,.36,activation));
  if(kind==6) return color*(.54+.36*grain(p.zy*.38)+.2*p.y);
  vec3 view=normalize(eye-p);
  vec3 N=normalize(n);
  if(dot(N,view)<0.) N=-N;
  vec3 axis=abs(N);
  vec3 u=axis.x>axis.z && axis.x>axis.y?vec3(0,0,1):vec3(1,0,0);
  vec3 v=axis.y>max(axis.x,axis.z)?vec3(0,0,1):vec3(0,1,0);
  bool metal=kind==1;
  vec2 q=vec2(dot(surface,u),dot(surface,v))*.28;
  if(kind==2) {
    // Blend three local projections to keep the grain fixed to the rolling facets.
    vec3 weights=pow(abs(normalize(surface)),vec3(3.));
    weights/=dot(weights,vec3(1.));
    vec3 s=surface*.49;
    float grain3=dot(weights,vec3(grain(s.zy),grain(s.xz),grain(s.xy)));
    float fleck=dot(weights,vec3(grain(s.zy*4.3),grain(s.xz*4.3),grain(s.xy*4.3)));
    float grit=dot(weights,vec3(grain(s.zy*13.),grain(s.xz*13.),grain(s.xy*13.)));
    vec3 slate=color*clamp(.94+1.73*(grain3-.5)+1.11*(fleck-.5)+.68*(grit-.5),.3,1.53);
    vec3 key=lamp(vec3(-2.54,3.29,7.82),N,view,vec3(4.23,3.05,2.28),.32);
    vec3 rim=lamp(vec3(2.17,2.7,10.18),N,view,vec3(1.06,1.77,3.47),.32);
    vec3 torch=lamp(vec3(-2.41,2.29,11.26),N,view,vec3(2.8,1.13,.46),.38);
    return slate*(vec3(.32,.32,.393)+key+rim+torch)*(.34+.66*smoothstep(.0,.82,p.y));
  }
  float noise=grain(q);
  float coarse=grain(q*.47+.37);
  float fine=grain(q*3.83);
  float grit=grain(q*11.2);
  float weather=clamp(noise*1.12+coarse*1.04+fine*.95+grit*.81-.97,.36,1.64);
  vec2 pixel=vec2(.0018,0.);
  vec2 bump=vec2(grain(q+pixel)-grain(q-pixel),grain(q+pixel.yx)-grain(q-pixel.yx));
  N=normalize(N+(u*bump.x+v*bump.y)*(metal?.39:1.36));
  vec3 base=color*weather;
  float moss=smoothstep(.51,.75,coarse+.17*(.6-noise)+.1*(1.-uv.x));
  if(kind==0) base=mix(base,base*vec3(.46,.63,.27),moss*clamp(.81-p.y*.23,.25,.87));

  float gloss=metal?4.6:.22+smoothstep(.41,.68,fine)*.56;
  float flicker=.98+.035*sin(time*8.6)+.028*sin(time*13.3);
  vec3 fire=vec3(1.,.475,.16)*flicker;
  vec3 light=vec3(.31,.315,.358)+max(0.,N.y)*vec3(.085,.08,.11);
  if(p.z<6.) {
    light+=lamp(vec3(-1.58,2.165,2.68),N,view,fire*2.73,gloss);
    light+=lamp(vec3(-2.28,1.72,1.6),N,view,vec3(.53,.77,1.25),gloss);
    light+=lamp(vec3(.05,.42,4.05),N,view,vec3(.65,.33,1.29)*smoothstep(2.25,3.24,p.z),gloss);
    light+=lamp(vec3(.36,1.,.3),N,view,vec3(.63,.465,.37),gloss);
    // Narrow cast shadows behind the hanging chain and the window ledge.
    float wall=smoothstep(3.25,3.35,p.z)*smoothstep(.35,.55,p.y);
    light*=1.-.46*wall*exp(-sq((p.x+.63)/.089));
    light*=1.-.54*(1.-smoothstep(-2.44,-1.91,p.x))*(1.-smoothstep(.43,.79,p.y));
    float corner=smoothstep(.0,.33,abs(p.z-3.34)+abs(p.y));
    light*=mix(.31,1.,max(corner,1.-smoothstep(.5,.79,abs(p.x))));
  } else {
    light+=lamp(vec3(-2.41,2.29,11.26),N,view,fire*2.53,gloss);
    light+=lamp(vec3(2.41,2.29,11.26),N,view,fire*2.41,gloss);

    light+=lamp(vec3(-2.2,3.25,7.4),N,view,vec3(2.7,1.84,1.2),gloss);
    light+=lamp(vec3(1.71,2.9,8.6),N,view,vec3(.92,1.31,2.54),gloss);
    light+=lamp(gate-vec3(0,0,.96),N,view,vec3(.62,.85,2.25)*(.29+activation*1.69),gloss);
    float contact=length((p.xz-rock.xz)*vec2(.92,1.));
    light*=mix(.12,1.,smoothstep(.15,1.56,contact+p.y*.48));
    if(kind==3) light+=activation*vec3(.11,.15,.51);
    if(kind==0) light+=vec3(.26,.46,1.23)*activation*exp(-abs(p.x-gate.x)*1.7-abs(p.z-gate.z)*.52);
  }
  float occlusion=uv.x*(.66+.34*smoothstep(.01,.39,p.y+axis.y*.39));
  vec3 result=base*light*occlusion;
  if(metal) result+=vec3(.21,.16,.09)*pow(1.-abs(dot(N,view)),2.);
  return result/(.83+result*.43);
}
void main() {
  if(kind>=10) { frag=particle(); return; }
  vec2 screen=gl_FragCoord.xy/resolution-.5;
  vec3 c=shade();
  float fog=smoothstep(2.,12.,distance(p,eye))*.28;
  c=mix(c,vec3(.28,.23,.36),fog);
  c*=1.-.82*dot(screen,screen);
  c+=pulse*vec3(.31,.13,.54)*dot(screen,screen);
  frag=vec4(c,1.);
}
