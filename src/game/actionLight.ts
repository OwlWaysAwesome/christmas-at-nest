import * as T from 'three';

const colors = {
  heart: '#ff8799',
  glint: '#ffdc83',
  frost: '#a2eeff',
  warmth: '#ffaf52',
  dance: '#dfbaff',
};
type Motif = keyof typeof colors;

// One short-lived cluster of camera-facing flecks. Depth testing keeps them
// anchored to the meeting point, including behind the swing and the lodge.
export function actionLight(parent: T.Object3D) {
  const material = new T.ShaderMaterial({
    uniforms: { age: { value: 2 }, tint: { value: new T.Color() }, shape: { value: 0 } },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: /* glsl */ `
      uniform float age,shape;
      varying vec2 xy;
      varying float fade;
      void main(){
        float i=float(gl_InstanceID);
        float t=clamp(age-i*.064,0.,1.);
        float k=sin(t*3.14159);
        xy=uv*2.-1.;
        fade=k*.9;
        vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
        float a=i*2.4;
        float r=(.09+.31*t)*min(1.,i);
        p.xy+=vec2(cos(a)*r+.045*sin(6.*t+a),.06+.58*t+.55*sin(a)*r);
        if(shape==2.) p.xy+=vec2(.19*cos(a)*t,.14*sin(a)*t);
        p.xy+=position.xy*k*(shape==1.?.215:.156)*(1.-i*.046);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 tint;
      uniform float shape;
      varying vec2 xy;
      varying float fade;
      void main(){
        vec2 p=xy;
        float d=length(p);
        float f;
        if(shape==1.){
          p.y+=.07-abs(p.x)*.57;
          f=1.-smoothstep(.51,.61,length(vec2(p.x,p.y*.95)));
        }else if(shape==3.){
          f=1.-smoothstep(.12,.42,length(vec2(p.x,p.y*.56)));
        }else{
          f=1.-smoothstep(.68,.93,sqrt(abs(p.x))+sqrt(abs(p.y)));
        }
        gl_FragColor=vec4(mix(tint,vec3(1.),.42*f),fade*(f+.23*exp(-4.*d*d)));
        #include <colorspace_fragment>
      }`,
  });
  const flecks = new T.InstancedMesh(new T.PlaneGeometry(), material, 7);
  flecks.name = 'Gesture lights';
  flecks.visible = false;
  flecks.frustumCulled = false;
  parent.add(flecks);
  return {
    show(kind: Motif, point: T.Vector3) {
      const u = material.uniforms;
      u.age.value = 0;
      u.tint.value.set(colors[kind]);
      u.shape.value = kind === 'heart' ? 1 : kind === 'frost' ? 2 : kind === 'warmth' ? 3 : 0;
      flecks.position.copy(point);
      flecks.count = kind === 'heart' ? 3 : kind === 'warmth' ? 4 : 7;
      flecks.visible = true;
    },
    update(dt: number, reduced: boolean) {
      if (!flecks.visible) return;
      material.uniforms.age.value += dt;
      if (reduced || material.uniforms.age.value > 1.42) flecks.visible = false;
    },
  };
}
