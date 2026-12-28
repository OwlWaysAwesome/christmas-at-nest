import * as T from 'three';
import { bake, box, haze, mesh, part, puff, type Palette } from '../world/timber';

export const ornaments = {
  fairy_lights: 'Fairy lights',
  garland: 'Fir garland',
  wreath: 'Holly wreath',
  stockings: 'Stockings',
  paper_star: 'Star lantern',
  wall_shelf: 'Wall shelf',
  mini_tree: 'Little fir',
  snow_globe: 'Snow globe',
  ginger_house: 'Cookie cottage',
  candles: 'Advent candles',
  cocoa: 'Mint cocoa',
  nutcracker: 'Nutcracker',
};

// One prototype per design. Wall pieces face +Z. Keepsakes sit on y = 0.
export function christmasDecor(m: Palette, halo: T.Texture) {
  const cache = new Map<string, T.Group>();
  const enamel = (color: string) => new T.MeshStandardMaterial({ color, roughness: 0.47 });
  const holly = enamel('#175442'),
    spruce = enamel('#2dad77'),
    berry = enamel('#cf153f'),
    coal = enamel('#25263d'),
    icing = enamel('#fff6e2'),
    brass = enamel('#ffb835');
  const globe = new T.MeshPhongMaterial({
    color: '#c1eeff',
    specular: '#ffffff',
    transparent: true,
    opacity: 0.23,
    depthWrite: false,
  });
  const bulbs = [
    m.light,
    new T.MeshBasicMaterial({ color: new T.Color(4, 0.18, 0.23) }),
    m.light,
    new T.MeshBasicMaterial({ color: new T.Color(0.21, 2, 1.3) }),
  ];
  const lathe = (
    g: T.Group,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    top: number,
    bottom: number,
    h: number,
  ) => mesh(g, new T.CylinderGeometry(top, bottom, h, 12), mat, x, y, z);
  const star = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      r = i % 2 ? 0.46 : 1;
    const x = Math.sin(a) * r,
      y = Math.cos(a) * r;
    if (i === 0) star.moveTo(x, y);
    else star.lineTo(x, y);
  }
  star.closePath();
  const starGeo = new T.ExtrudeGeometry(star, {
    depth: 0.16,
    bevelThickness: 0.05,
    bevelSize: 0.035,
    bevelSegments: 1,
  }).translate(0, 0, -0.08);
  function bow(g: T.Group, x: number, y: number, z: number) {
    for (const s of [-1, 1]) {
      puff(g, berry, x + s * 0.085, y + 0.02, z, 0.096, 0.067, 0.049).rotation.z = s * 0.37;
      box(g, berry, x + s * 0.057, y - 0.076, z, 0.064, 0.186, 0.024, 0.006).rotation.z = s * 0.41;
    }
    puff(g, brass, x, y, z + 0.045, 0.048);
  }
  function make(kind: string) {
    const g = new T.Group();
    if (kind === 'fairy_lights' || kind === 'garland') {
      const garland = kind === 'garland';
      const n = garland ? 30 : 12;
      const path = Array.from({ length: n + 1 }, (_, i) => {
        const u = i / n;
        return new T.Vector3(1.5 * (u - 0.5), -0.69 * u * (1 - u), 0.015);
      });
      mesh(
        g,
        new T.TubeGeometry(new T.CatmullRomCurve3(path), 24, garland ? 0.05 : 0.011, 6, false),
        holly,
        0,
        0,
        0,
      );
      path.forEach(({ x, y }, i) => {
        if (garland) {
          for (const s of [-1, 1])
            puff(
              g,
              [m.pine, holly, spruce][(i + s + 3) % 3],
              x,
              y + s * 0.032,
              0.04,
              0.083,
              0.034,
              0.04,
            ).rotation.z = s * 0.58;
          if (i % 4 === 1) puff(g, i % 8 === 1 ? berry : m.light, x, y - 0.048, 0.086, 0.039);
        } else if (i > 0 && i < n) {
          const d = i % 2 ? 0.06 : 0.115;
          lathe(g, m.gold, x, y - d / 2, 0.02, 0.01, 0.018, d);
          puff(g, bulbs[i % 4], x, y - d, 0.02, 0.04, 0.053, 0.04);
          if (i % 2 === 0) haze(g, halo, x, y - d, 0.056, 0.34, 0.34, 0.62);
        }
      });
      if (garland) bow(g, 0, -0.14, 0.117);
    } else if (kind === 'wreath') {
      mesh(g, new T.TorusGeometry(0.295, 0.069, 7, 36), holly, 0, 0, 0.02);
      for (let i = 0; i < 32; i++) {
        const a = (i * Math.PI) / 16;
        for (const s of [-1, 1]) {
          const r = 0.3 + s * 0.045;
          puff(
            g,
            [spruce, holly, m.pine][i % 3],
            Math.sin(a) * r,
            Math.cos(a) * r,
            0.065,
            0.094,
            0.046,
            0.047,
          ).rotation.z = -a + 0.57 * s;
        }
        if (i % 3 === 0)
          puff(g, i % 2 ? berry : brass, Math.sin(a) * 0.31, Math.cos(a) * 0.31, 0.119, 0.039);
      }
      bow(g, 0, 0.28, 0.142);
    } else if (kind === 'stockings') {
      box(g, m.oak, 0, 0.288, 0, 0.91, 0.07, 0.068);
      for (const s of [-1, 1]) {
        const sock = part(g, s * 0.21, 0.235, 0.073),
          wool = s < 0 ? berry : holly;
        sock.rotation.z = -0.16;
        puff(sock, brass, 0, 0.058, 0, 0.044);
        box(sock, wool, 0, -0.208, 0, 0.208, 0.43, 0.087);
        box(sock, wool, 0.055, -0.415, 0, 0.32, 0.176, 0.096, 0.046);
        puff(sock, icing, 0.216, -0.412, 0, 0.087, 0.089, 0.057);
        box(sock, icing, 0, -0.029, 0, 0.255, 0.127, 0.122);
        mesh(sock, starGeo, brass, 0, -0.203, 0.046).scale.setScalar(0.074);
      }
    } else if (kind === 'paper_star') {
      box(g, m.gold, 0, 0.315, 0, 0.016, 0.23, 0.02, 0);
      mesh(g, starGeo, brass, 0, -0.041, 0.054).scale.setScalar(0.424);
      mesh(g, starGeo, m.light, 0, -0.041, 0.088).scale.setScalar(0.341);
      mesh(g, starGeo, brass, 0, -0.041, 0.132).scale.setScalar(0.116);
      haze(g, halo, 0, 0, 0.18, 1.05, 1.05, 0.34);
    } else if (kind === 'wall_shelf') {
      box(g, m.oak, 0, 0, 0.184, 1.26, 0.1, 0.46, 0.018);
      box(g, m.honey, 0, 0, 0.412, 1.24, 0.029, 0.013, 0.004);
      for (const s of [-1, 1]) {
        box(g, m.trim, s * 0.48, -0.158, 0.006, 0.083, 0.34, 0.077);
        box(g, m.gold, s * 0.48, -0.171, 0.16, 0.048, 0.388, 0.047).rotation.x = 0.91;
      }
    } else if (kind === 'mini_tree') {
      lathe(g, berry, 0, 0.052, 0, 0.083, 0.065, 0.104);
      for (let i = 0; i < 3; i++) {
        lathe(g, i === 1 ? holly : spruce, 0, 0.206 + i * 0.101, 0, 0, 0.174 - 0.032 * i, 0.236);
        for (let j = 0; j < 6; j++) {
          const a = (j * Math.PI) / 3 + i * 0.56,
            r = 0.144 - i * 0.03;
          puff(
            g,
            j % 2 ? berry : m.light,
            Math.cos(a) * r,
            0.129 + i * 0.101,
            Math.sin(a) * r,
            0.024,
          );
        }
      }
      mesh(g, starGeo, brass, 0, 0.53, 0).scale.setScalar(0.068);
    } else if (kind === 'snow_globe') {
      lathe(g, berry, 0, 0.042, 0, 0.137, 0.155, 0.084);
      lathe(g, brass, 0, 0.062, 0, 0.148, 0.148, 0.019);
      puff(g, icing, 0, 0.094, 0, 0.136, 0.029, 0.136);
      puff(g, icing, 0, 0.16, 0, 0.076);
      puff(g, icing, 0, 0.243, 0, 0.059);
      lathe(g, berry, 0, 0.209, 0, 0.069, 0.066, 0.027);
      lathe(g, coal, 0, 0.307, 0, 0.05, 0.047, 0.052);
      lathe(g, coal, 0, 0.287, 0, 0.075, 0.075, 0.016);
      for (const s of [-1, 1]) puff(g, coal, 0.023 * s, 0.251, 0.053, 0.009);
      puff(g, brass, 0, 0.234, 0.065, 0.014, 0.014, 0.031);
      puff(g, globe, 0, 0.217, 0, 0.173);
      puff(g, icing, -0.078, 0.309, 0.119, 0.016, 0.031, 0.009).rotation.z = -0.54;
    } else if (kind === 'ginger_house') {
      box(g, m.cedar, 0, 0.098, 0, 0.252, 0.196, 0.22, 0.009);
      box(g, m.oak, 0, 0.063, 0.113, 0.074, 0.125, 0.013, 0.005);
      box(g, m.cedar, 0, 0.182, 0, 0.17, 0.17, 0.216, 0).rotation.z = Math.PI / 4;
      for (const s of [-1, 1]) {
        box(g, m.light, s * 0.079, 0.109, 0.113, 0.048, 0.057, 0.011, 0.002);
        box(g, icing, s * 0.073, 0.235, 0, 0.229, 0.045, 0.278, 0.012).rotation.z =
          (-s * Math.PI) / 4;
        for (let i = 0; i < 4; i++)
          puff(g, i % 2 ? holly : berry, s * (0.027 + i * 0.035), 0.294 - i * 0.035, 0.14, 0.018);
      }
    } else if (kind === 'candles') {
      lathe(g, holly, 0, 0.027, 0, 0.17, 0.16, 0.054);
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 0.092,
          z = i === 1 ? -0.048 : 0.03,
          h = [0.17, 0.264, 0.126][i];
        lathe(g, i === 1 ? berry : icing, x, 0.046 + h / 2, z, 0.044, 0.044, h);
        puff(g, m.light, x, h + 0.08, z, 0.018, 0.046, 0.018);
        haze(g, halo, x, h + 0.08, z, 0.24, 0.24, 0.5);
      }
      for (let j = 0; j < 8; j++)
        puff(g, j % 2 ? berry : brass, Math.sin(j) * 0.144, 0.063, Math.cos(j) * 0.144, 0.029);
    } else if (kind === 'cocoa') {
      lathe(g, icing, 0, 0.014, 0, 0.159, 0.14, 0.028);
      lathe(g, berry, 0, 0.116, 0, 0.111, 0.087, 0.182);
      mesh(g, new T.TorusGeometry(0.058, 0.017, 7, 18), berry, 0.116, 0.126, 0);
      lathe(g, m.trim, 0, 0.208, 0, 0.096, 0.096, 0.009);
      mesh(g, starGeo, icing, 0, 0.126, 0.102).scale.setScalar(0.06);
      for (let i = 0; i < 3; i++)
        puff(
          g,
          icing,
          0.041 * Math.sin(i * 2.1),
          0.218,
          0.042 * Math.cos(i * 2.1),
          0.043,
          0.035,
          0.043,
        );
      for (let i = 0; i < 7; i++)
        lathe(g, i % 2 ? berry : icing, -0.07, 0.218 + i * 0.016, 0, 0.014, 0.014, 0.016);
      mesh(g, new T.TorusGeometry(0.03, 0.014, 6, 14, Math.PI), icing, -0.1, 0.314, 0);
    } else if (kind === 'nutcracker') {
      lathe(g, brass, 0, 0.017, 0, 0.123, 0.133, 0.034);
      for (const s of [-1, 1]) {
        box(g, coal, s * 0.041, 0.104, 0, 0.06, 0.16, 0.072, 0.01);
        lathe(g, berry, s * 0.102, 0.254, 0, 0.035, 0.03, 0.149);
        puff(g, brass, s * 0.102, 0.329, 0, 0.042, 0.028, 0.042);
        puff(g, coal, s * 0.027, 0.402, 0.069, 0.013);
      }
      lathe(g, berry, 0, 0.254, 0, 0.088, 0.064, 0.184);
      for (let i = 0; i < 3; i++) puff(g, brass, 0, 0.203 + i * 0.05, 0.075, 0.012);
      lathe(g, m.honey, 0, 0.387, 0, 0.08, 0.073, 0.114);
      box(g, icing, 0, 0.356, 0.076, 0.09, 0.046, 0.023, 0.008);
      lathe(g, coal, 0, 0.5, 0, 0.096, 0.084, 0.132);
      lathe(g, brass, 0, 0.448, 0, 0.091, 0.091, 0.021);
      mesh(g, starGeo, brass, 0, 0.516, 0.092).scale.setScalar(0.038);
    }
    bake(g);
    // These meshes share their geometry and sprite materials across rooms.
    g.traverse((o) => {
      o.name = 'Christmas ornament';
    });
    return g;
  }
  return (kind: string) => {
    if (!cache.has(kind)) cache.set(kind, make(kind));
    return cache.get(kind)!.clone();
  };
}
