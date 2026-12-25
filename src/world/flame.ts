import * as T from 'three';

// Integrate the light through a small turbulent volume in object space.
// No screen-space quads or rotating cutouts when viewed from the bridge.
export function createBonfireFlameMesh() {
  const material = new T.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uWarmth: { value: 1 } },
    transparent: true,
    depthWrite: false,
    side: T.FrontSide,
    vertexShader: /* glsl */ `
   varying vec3 vPos, vRay;
   void main(){
     vPos=position;
     vRay=position-(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
    fragmentShader: /* glsl */ `
   varying vec3 vPos,vRay;
   uniform float uTime,uWarmth;
   float hash(vec3 p){
     p=fract(p*.1031);
     p+=dot(p,p.yzx+33.33);
     return fract((p.x+p.y)*p.z);
   }
   float noise(vec3 p){
     vec3 i=floor(p),f=fract(p);
     f=f*f*(3.-2.*f);
     vec3 x=vec3(1,0,0),y=x.zxy,z=x.yzx;
     return mix(mix(mix(hash(i),hash(i+x),f.x),mix(hash(i+y),hash(i+y+x),f.x),f.y),
        mix(mix(hash(i+z),hash(i+z+x),f.x),mix(hash(i+y+z),hash(i+y+z+x),f.x),f.y),f.z);
   }
   void main(){
    vec3 rd=normalize(vRay);
    vec3 q=vPos+rd*(.14*hash(floor(gl_FragCoord.xyz)));
    vec4 sum=vec4(0.);
    for(int i=0;i<24;i++){
      float h=q.y/(2.52+.33*min(2.,uWarmth));
      if(h>0. && h<1.){
       vec3 flow=q*2.2-vec3(.45,uTime*2.7,.25);
       float n=noise(flow)*.78+noise(flow*2.12+uTime*.55)*.22;
       float r=length(q.xz+vec2(sin(h*8.-uTime*3.),cos(h*7.+uTime*2.3))*h*.24);
       float heat=(.85-r-.93*h)+(n-.48)*1.21;
       float opacity=smoothstep(.014,.36,heat)*smoothstep(.0,.14,h)*(1.-smoothstep(.65,.99,h));
       vec3 tint=mix(vec3(2.2,.17,.012),vec3(3.1,1.07,.08),smoothstep(.06,.49,heat));
       tint=mix(tint,vec3(4.2,2.72,.87),smoothstep(.48,.82,heat));
       float a=opacity*.51*(1.-sum.a);
       sum+=vec4(tint*a,a);
      }
      q+=rd*.14;
      if(sum.a>.989)break;
    }
    if(sum.a<.003)discard;
    gl_FragColor=vec4(sum.rgb/sum.a,sum.a);
   }`,
  });
  const mesh = new T.Mesh(new T.CylinderGeometry(1.53, 1.53, 3.35, 16).translate(0, 1.675, 0), material);
  mesh.renderOrder = 4;
  return { mesh, material };
}
