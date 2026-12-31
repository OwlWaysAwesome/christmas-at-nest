import { festival } from './cup/passport';
import * as T from 'three';
import { showSeconds } from '../../server/lookout.mjs';

export const duration = showSeconds;
export const finale = 22;
type Shape = 'peony' | 'ring' | 'willow' | 'star' | 'palm';
export type Shell = {
  at: number;
  x: number;
  y: number;
  z: number;
  radius: number;
  shape: Shape;
  color: T.Color;
};

// Times mark ignition of each burst. Rockets leave the village before that beat.
export function score(palette: string[]) {
  const shells: Shell[] = [];
  const amber = '#ffab38',
    rose = '#ff416f',
    ice = '#41eaff',
    lilac = '#9961ff',
    mint = '#52ffae';
  function shell(
    at: number,
    x: number,
    y: number,
    z: number,
    radius: number,
    color: string,
    shape: Shape = 'peony',
  ) {
    shells.push({ at, x, y, z, radius, color: new T.Color(color), shape });
  }
  // The first gold comet is visible from under the pavilion.
  shell(2.75, 0, 21, -35, 12, amber);
  for (const side of [-1, 1]) {
    shell(4.05 + side * 0.18, side * 14, 24, -31, 11, side > 0 ? rose : ice, 'ring');
    shell(5.35 + side * 0.13, side * 25, 18, -26, 8, amber, 'palm');
  }
  shell(5.9, 0, 30, -35, 18, palette[0] || lilac);
  shell(6.05, 0, 29, -35, 7, amber, 'star');

  // Chase across the rooftops in the colors visitors left on the tree.
  for (let i = 0; i < 11; i++) {
    const x = i - 5;
    shell(
      7.2 + i * 0.31,
      x * 5.7,
      18 + Math.cos(x * 0.55) * 5,
      -22 - Math.abs(x) * 2,
      7.25,
      i % 2 === 0 && palette.length
        ? palette[(i / 2) % palette.length]
        : [rose, amber, mint, ice, lilac][i % 5],
      i % 2 ? 'palm' : 'peony',
    );
  }
  for (const side of [-1, 1]) {
    shell(10.8 + side * 0.24, side * 18, 28, -36, 14, side > 0 ? mint : rose);
    shell(11.22 + side * 0.24, side * 18, 28, -36, 8, amber, 'ring');
  }
  shell(12.14, 0, 31, -31, 20, amber, 'willow');
  shell(12.44, 0, 31, -30, 12, ice);
  for (const side of [-1, 1]) {
    shell(12.84, side * 23, 22, -26, 8.5, side > 0 ? lilac : rose, 'palm');
    shell(13.28, side * 28, 31, -32, 9.5, side > 0 ? mint : lilac);
  }

  // A slower falling curtain, then a fan of ascending pairs.
  for (let i = 0; i < 5; i++) {
    const x = i - 2;
    shell(14.1 + Math.abs(x) * 0.24, x * 12, 25 - Math.abs(x) * 1.8, -28, 9, amber, 'willow');
  }
  for (let i = 0; i < 5; i++)
    for (const side of [-1, 1]) {
      shell(
        16.2 + i * 0.32,
        side * (30 - 4.8 * i),
        17 + 3.5 * i,
        -36,
        6 + i * 0.85,
        [ice, lilac, rose, mint, amber][i],
        'ring',
      );
    }

  // Twin curtains of gold rain frame a second, higher crown above the lodge.
  for (const side of [-1, 1]) {
    shell(18.32, side * 29, 31, -27, 15, side > 0 ? ice : rose);
    shell(18.8, side * 31, 34, -35, 11, amber, 'willow');
    shell(19.66, side * 22, 17, -26, 6, side > 0 ? rose : ice, 'ring');
    shell(20.55, side * 26, 29, -29, 11, amber, 'palm');
    shell(20.75, side * 17, 43, -33, 11, side > 0 ? ice : mint);
    shell(21.12, side * 32, 34, -32, 16, side > 0 ? lilac : rose);
    shell(21.42, side * 33, 34, -32, 16, amber, 'willow');
  }
  for (let i = -4; i <= 4; i++)
    shell(20.8 + Math.abs(i) * 0.16, i * 6.5, 14 + Math.abs(i) * 0.8, -31, 4.8, amber, 'palm');
  shell(18.48, 0, 29, -32, 16, lilac, 'ring');
  shell(18.74, 0, 30, -33, 12, mint);
  shell(19.35, 0, 29, -31, 9, amber, 'star');
  shell(20.62, 0, 34, -39, 18, rose, 'ring');
  if (festival()) {
    shell(21.32, 0, 46, -33, 9, ice, 'star');
  } else {
    shell(21.05, 0, 29, -33, 15, ice);
    shell(21.34, 0, 31, -33, 19, amber, 'willow');
    shell(21.85, 0, 26, -25, 7, amber);
  }
  return shells.sort((a, b) => a.at - b.at);
}

// One instanced strip per comet. Sample its earlier positions along the tail,
// so the trail follows the same drag and gravity as the burning head.
export function makeDisplay(shells: Shell[], mobile: boolean) {
  const strips: number[] = [],
    sparks: number[] = [];
  let seed = 873;
  function rand() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const gold = new T.Color('#ffb643'),
    silver = new T.Color('#fff5dd');
  function particle(
    arr: number[],
    s: Shell,
    vx: number,
    vy: number,
    vz: number,
    color: T.Color,
    at: number,
    life: number,
    size: number,
    kind: number,
    phase: number,
  ) {
    arr.push(s.x, s.y, s.z, vx, vy, vz, color.r, color.g, color.b, at, life, size, kind, phase);
  }
  for (const s of shells) {
    const { at, radius: r, shape } = s;
    const willow = shape === 'willow',
      palm = shape === 'palm';
    const ascent = 0.65 + s.y * 0.026;
    particle(strips, s, 0, 0, 0, gold, at - ascent, ascent, 0.115, 1, rand());
    particle(sparks, s, 0, 0, 0, gold, at - ascent, ascent, 0.96, 1, rand());
    particle(sparks, s, 0, 0, 0, s.color, at, 0.83, r * 2.7, 2, rand());
    particle(sparks, s, 0, 0, 0, silver, at, 0.31, r * 0.62, 3, rand());
    const n = palm ? 32 : Math.floor((mobile ? 8 : 12) * r);
    for (let i = 0; i < n; i++) {
      const theta = i * 2.39996323;
      const h = 1 - (2 * (i + 0.5)) / n,
        spread = Math.sqrt(1 - h * h);
      let vx = Math.sin(theta) * spread,
        vy = h,
        vz = Math.cos(theta) * spread;
      if (shape === 'ring' || shape === 'star') {
        const a = (i / n) * Math.PI * 2;
        const edge = shape === 'star' ? 0.68 + 0.32 * Math.cos(5 * a) : 1;
        vx = Math.sin(a) * edge;
        vy = Math.cos(a) * edge;
        vz = 0.15 * Math.sin(a * 2);
      } else if (palm) {
        vx = Math.sin(theta) * 0.88;
        vy = 0.34 + rand() * 0.86;
        vz = Math.cos(theta) * 0.72;
      } else if (willow) vy = 0.1 + h * 0.78;
      const speed = r * (shape === 'ring' || shape === 'star' ? 1 : 0.8 + rand() * 0.35);
      vx *= speed;
      vy *= speed;
      vz *= speed;
      const color = i % 7 === 0 ? silver : i % 5 === 0 ? gold : s.color;
      const life = (willow ? 4.25 : palm ? 2.55 : 2.43) * (0.75 + rand() * 0.33);
      const kind = willow ? 4 : 0,
        phase = rand();
      particle(strips, s, vx, vy, vz, color, at, life, palm ? 0.17 : 0.113, kind, phase);
      particle(sparks, s, vx, vy, vz, color, at, life, palm ? 1.2 : 1.03, kind, phase);
      // Flecks break off the bright spokes, drifting down after the tail burns out.
      for (let j = 0; j < (mobile ? 2 : 5); j++) {
        const f = 0.28 + rand() * 0.72;
        particle(
          sparks,
          s,
          vx * f + rand() - 0.5,
          vy * f + rand() - 0.5,
          vz * f,
          color,
          at,
          life * (1 + rand() * 0.32),
          0.24 + rand() * 0.29,
          5,
          rand(),
        );
      }
    }
  }
  // The same point buffer draws a brief constellation over the lodge. Each
  // numeral rises out of a separate burst, holds, then falls away as embers.
  if (festival()) {
    const two = [
      [0, 1],
      [0.6, 0],
      [3.4, 0],
      [4, 1],
      [4, 2.1],
      [0, 5.2],
      [0, 6],
      [4, 6],
    ];
    const zero = [
      [0, 1],
      [0.8, 0],
      [3.2, 0],
      [4, 1],
      [4, 5],
      [3.2, 6],
      [0.8, 6],
      [0, 5],
      [0, 1],
    ];
    const seven = [
      [0, 0],
      [4, 0],
      [4, 0.7],
      [1.2, 6],
    ];
    [two, zero, two, seven].forEach((points, index) => {
      for (let j = 1; j < points.length; j++) {
        const [ax, ay] = points[j - 1],
          [bx, by] = points[j];
        const n = Math.ceil(Math.hypot(bx - ax, by - ay) * 3.6);
        for (let k = 0; k < n; k++) {
          const x = (ax + ((bx - ax) * k) / n - 2) * 1.44;
          const y = (3 - ay - ((by - ay) * k) / n) * 1.44;
          const at = 20.72 + 0.12 * index + rand() * 0.22;
          const shell: Shell = {
            x: (index - 1.5) * 8.45,
            y: 23,
            z: -19,
            at,
            radius: 1,
            shape: 'star',
            color: gold,
          };
          particle(
            sparks,
            shell,
            x,
            y,
            0,
            rand() < 0.24 ? silver : gold,
            at,
            24.9 - at,
            1.11,
            6,
            rand(),
          );
        }
      }
    });
  }
  const uniforms = { age: { value: 0 }, aspect: { value: 1 }, height: { value: 1 } };
  const path = `
    uniform float age, aspect, height;
    attribute vec3 origin, velocity, tint;
    attribute vec2 timing;
    attribute vec3 style;
    varying vec3 color;
    varying float power;
    float kind, phase, life, t, narrow;
    vec3 location(float dt){
      vec3 center = origin;
      float scale=1.-.29*narrow;
      center.x *= 1.-.46*narrow;
      // Stack the uppermost shells higher in portrait.
      if(origin.y>40.) center.y+=narrow*17.;
      if(kind==6.){
        float settle=smoothstep(.0,.86,dt);
        float drop=max(dt-life+.95,0.);
        center.x=origin.x*scale;
        return center+velocity*scale*settle+vec3((phase-.5)*drop*2.,-3.*drop*drop+.06*sin(phase*52.+dt*3.),0.);
      }
      if(kind==1.){
        float k=clamp(dt/life,0.,1.);
        vec3 launch=vec3(center.x*.62,4.,-15.);
        return mix(launch,center,k)+vec3(sin(k*3.14)*.28,k*(1.-k)*13.,0.);
      }
      float drag=kind==4. ? .94 : 1.72;
      vec3 offset=velocity*(1.-exp(-drag*max(0.,dt)))*scale;
      offset.y-=dt*dt*(kind==4.?1.35:1.85);
      offset.x+=.12*dt*dt+.09*sin(dt*5.+phase*32.)*dt;
      return center+offset;
    }
    bool activeSpark(){
      kind=style.y;
      phase=style.z;
      life=timing.y;
      t=age-timing.x;
      narrow=1.-smoothstep(.48,1.45,aspect);
      if(t<=0. || t>life) {
        gl_Position=vec4(2.,2.,2.,1.);
        return false;
      }
      float u=t/life;
      float glitter=.73+.27*sin(phase*98.+t*(8.+phase*19.));
      power=smoothstep(0.,.055,t)*(1.-smoothstep(.56,1.,u));
      color=tint*tint*.62+tint*.38;
      if(kind==1.) power=1.;
      if(kind==2.) power=.4*exp(-3.*u);
      if(kind==3.) power=3.*exp(-5.*u);
      if(kind==5.) power*=glitter*glitter*smoothstep(.18,.52,u);
      if(kind==4.) power*=glitter;
      if(kind==6.) power=1.55*glitter*smoothstep(.32,.82,t)*(1.-smoothstep(.78,1.,u));
      return true;
    }
  `;
  const geom = new T.InstancedBufferGeometry();
  const edge: number[] = [],
    indices: number[] = [];
  const steps = mobile ? 10 : 16;
  for (let i = 0; i <= steps; i++) {
    edge.push(-1, i / steps, 0, 1, i / steps, 0);
    const k = i * 2;
    if (i) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
  }
  geom.setAttribute('position', new T.Float32BufferAttribute(edge, 3));
  geom.setIndex(indices);
  geom.instanceCount = strips.length / 14;
  const dots = new T.BufferGeometry();
  const pointData = new T.InterleavedBuffer(new Float32Array(sparks), 14);
  const lineData = new T.InstancedInterleavedBuffer(new Float32Array(strips), 14);
  // Position also supplies the point count to the renderer.
  dots.setAttribute('position', new T.InterleavedBufferAttribute(pointData, 3, 0));
  for (const [name, n, offset] of [
    ['origin', 3, 0],
    ['velocity', 3, 3],
    ['tint', 3, 6],
    ['timing', 2, 9],
    ['style', 3, 11],
  ] as const) {
    dots.setAttribute(name, new T.InterleavedBufferAttribute(pointData, n, offset));
    geom.setAttribute(name, new T.InterleavedBufferAttribute(lineData, n, offset));
  }
  const shared = { uniforms, transparent: true, blending: T.AdditiveBlending, depthWrite: false };
  const trails = new T.Mesh(
    geom,
    new T.ShaderMaterial({
      ...shared,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader:
        path +
        `
      varying vec2 uvTrail;
      void main(){
        if(!activeSpark())return;
        float tail=position.y;
        float dt=max(0.,t-tail*(kind==1.? .72 : kind==4.? 1.85 : .8));
        vec4 view=modelViewMatrix*vec4(location(dt),1.);
        vec2 tangent=(modelViewMatrix*vec4(location(dt+.018),1.)).xy-view.xy;
        vec2 normal=normalize(vec2(tangent.y,-tangent.x)+.00001);
        float width=max(-view.z/(height*projectionMatrix[1][1])*1.85,style.x);
        view.xy+=normal*position.x*width*(1.-tail*.65);
        gl_Position=projectionMatrix*view;
        uvTrail=position.xy;
        power*=kind==4.?1.15:1.86;
      }`,
      fragmentShader: `
      varying vec2 uvTrail;
      varying vec3 color;
      varying float power;
      void main(){
        float edge=1.-abs(uvTrail.x);
        float heat=1.-uvTrail.y;
        gl_FragColor=vec4(mix(color,vec3(1.,.73,.4),.19*heat),power*edge*heat*heat);
      }`,
    }),
  );
  const heads = new T.Points(
    dots,
    new T.ShaderMaterial({
      ...shared,
      vertexShader:
        path +
        `
      varying float halo;
      void main(){
        if(!activeSpark())return;
        vec4 view=modelViewMatrix*vec4(location(t),1.);
        gl_Position=projectionMatrix*view;
        float size=style.x*height*projectionMatrix[1][1]/(-2.*view.z);
        gl_PointSize=clamp(size,2.,450.);
        halo=kind==2.?1.:0.;
      }`,
      fragmentShader: `
      varying vec3 color;
      varying float power,halo;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r=length(p);
        float core=1.-smoothstep(.02,.37,r);
        float beam=max(0.,1.-r);
        float rays=pow(max(0.,1.-min(abs(p.x),abs(p.y))),24.)*beam;
        float glow=mix(beam*beam*.76+2.9*core+.34*rays,beam*beam,halo);
        gl_FragColor=vec4(mix(color,vec3(1.),.44*core*(1.-halo)),power*glow);
      }`,
    }),
  );
  const group = new T.Group();
  group.name = 'Fireworks over Nest';
  for (const object of [trails, heads]) {
    object.frustumCulled = false;
    object.renderOrder = 5;
    group.add(object);
  }
  return {
    group,
    uniforms,
    dispose() {
      group.removeFromParent();
      for (const object of [trails, heads]) {
        object.geometry.dispose();
        object.material.dispose();
      }
    },
  };
}
