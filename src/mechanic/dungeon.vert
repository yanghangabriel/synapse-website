#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 tint;
layout(location=3) in float material;
layout(location=4) in vec2 detail;
uniform vec3 eye, rock, gate;
uniform vec4 rotation;
uniform vec2 angles;
uniform float aspect, focal, time, activation, roll;
out vec3 p, surface, n, color;
out vec2 uv;
flat out int kind;
out float strength;

vec3 rotateRock(vec3 v) {
  vec2 axis = rotation.xy;
  float along = dot(axis,v.xz);
  float delta = (rotation.w-1.)*along + rotation.z*v.y;
  v.xz += delta*axis;
  v.y = rotation.w*v.y - rotation.z*along;
  return v;
}

void main() {
  vec3 forward = vec3(sin(angles.x)*cos(angles.y),sin(angles.y),cos(angles.x)*cos(angles.y));
  vec3 right = vec3(cos(angles.x),0.,-sin(angles.x));
  vec3 up = cross(forward,right);
  kind=int(material);
  p=position; n=normal; surface=p; color=tint; uv=detail; strength=1.;
  if(kind==2) {
    p=rock+rotateRock(position);
    n=rotateRock(normal);
  }
  if(kind>=10) {
    float seed=normal.z;
    float a=seed*251.;
    float f=fract(seed+time*.69);
    if(kind==10) {
      p.xz+=detail*normal.xy;
    } else {
      if(kind==12) {
        p.x+=sin(a+time*8.)*.035*(detail.y+1.);
        p.y+=.05*sin(time*10.+a)*(detail.y+1.);
      }
      if(kind==13) {
        p+=vec3(.13*sin(a+f*3.),f*.93,.12*cos(a)) ;
        strength=sin(f*3.14159);
      }
      if(kind==14) strength=activation;
      if(kind==15) {
        f=fract(seed+time*.23);
        a+=f*2.;
        p=gate+vec3(cos(a)*1.66,sin(a)*2.06,-.54)*(1.-f);
        strength=sin(f*3.14159)*activation;
      }
      if(kind==16 || kind==17) {
        f=fract(seed+roll*(kind==16?5.:8.));
        p=rock+vec3(.5*cos(a)+.64*f,-rock.y+.048,.44*sin(a)+.46);
        p.y+=kind==16?f*.39:1.1*f*(1.-f);
        strength=sin(f*3.14159)*smoothstep(0.,.04,roll)*(1.-smoothstep(.9,1.,roll));
      }
      if(kind==18) {
        p.y+=.12*sin(time*.64+a);
        p.x+=.08*cos(time*.42+a);
        strength=.37+.24*sin(a+time*1.4);
      }
      p+=(right*normal.x*detail.x + up*normal.y*detail.y);
    }
  }
  vec3 delta = p-eye;
  float z=dot(delta,forward);
  gl_Position=vec4(dot(delta,right)*focal/aspect,dot(delta,up)*focal,z*1.0025-.05006,z);
}
