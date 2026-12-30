import * as T from 'three';
import { postSites } from './layout';
import { terrainHeightAt } from '../world/env';
import { shop } from '../../server/cafe.mjs';

// Integrate scattered light along the view ray inside each finite lamp volume.
// The proxy bounds the fragment cost. No full-screen postprocess or depth copies.
const bounds = new T.BoxGeometry(2, 1, 2).translate(0, -0.5, 0);
function lightVolume(
  group: T.Group,
  x: number,
  y: number,
  z: number,
  width: number,
  length: number,
  color: number,
  lean = 0,
) {
  const uniforms = {
    tint: { value: new T.Color(color) },
    density: { value: 0.15 },
    clock: { value: 0 },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: /* glsl */ `
    varying vec3 at;
    varying vec3 origin;
    void main(){
      at=position;
      origin=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader: /* glsl */ `
    varying vec3 at;
    varying vec3 origin;
    uniform vec3 tint;
    uniform float clock;
    uniform float density;
    void main(){
      vec3 dir=normalize(at-origin);
      vec3 hit=(vec3(sign(dir.x),dir.y<0.?-1.:0.,sign(dir.z))-at)/(dir+vec3(.000001));
      float len=max(0.,min(hit.x,min(hit.y,hit.z)));
      float integral=0.;
      for(int i=0;i<10;i++){
        vec3 p=at+dir*len*(float(i)+.5)*.1;
        float depth=-p.y;
        float r=.105+depth*.86;
        float u=dot(p.xz,p.xz)/(r*r);
        float haze=.9+.1*sin(11.*p.x+6.*p.z+clock);
        integral+=max(0.,1.-u)*haze*(1.-smoothstep(.55,1.,depth))/(.36+depth);
      }
      gl_FragColor=vec4(tint,density*integral*len*.1);
    }`,
  });
  const light = new T.Mesh(bounds, material);
  light.position.set(x, y, z);
  light.scale.set(width, length, width);
  light.rotation.x = lean;
  group.add(light);
  return light;
}
export function volumes(parent: T.Group) {
  const exterior = new T.Group(),
    cafe = new T.Group(),
    hall = new T.Group();
  parent.add(exterior, cafe, hall);
  for (const [x, z] of postSites)
    lightVolume(
      exterior,
      x + (x < 0 ? 0.61 : -0.61),
      terrainHeightAt(x, z) + 1.88,
      z,
      1.27,
      1.94,
      0xffb25a,
    );
  for (const s of [-1, 1]) {
    lightVolume(exterior, shop.x + s * 1.34, 2.48, shop.z + 4.58, 1.15, 2.4, 0xffb75e, -0.18);
    lightVolume(exterior, s * 3.28, 3.52, -11, 1.75, 3.5, 0xffb764, -0.24);
    lightVolume(cafe, shop.x + s * 3.36, shop.floor + 2.88, shop.z + 1.88, 1.19, 2.31, 0xffb765);
    lightVolume(hall, s * 3.5, 3.07, -17.6, 1.6, 2.76, 0xffaf54);
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  return (p: T.Vector3, indoor: boolean, atCafe: boolean, time: number) => {
    exterior.visible = !indoor && !atCafe;
    hall.visible = indoor;
    cafe.visible = atCafe;
    for (const group of [exterior, cafe, hall]) {
      if (!group.visible) continue;
      for (const item of group.children) {
        const d = item.position.distanceTo(p);
        item.visible = d < 25;
        if (!item.visible) continue;
        const u = (item as T.Mesh<T.BoxGeometry, T.ShaderMaterial>).material.uniforms;
        u.clock.value = reduced.matches ? 0 : time * 0.67;
        u.density.value =
          (group === exterior ? 0.245 : 0.134) * (1 - T.MathUtils.smoothstep(d, 15, 25));
      }
    }
  };
}
