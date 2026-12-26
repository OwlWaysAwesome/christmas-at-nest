// Bind-space landmarks measured on the seated, Y-up model-v1 mesh (metres).
// The seat and closed hands are anchors. The two knee lines differ in depth.
export function skinDori(doc) {
  const root = doc.getRoot();
  const body = root.listNodes().find((n) => n.getMesh());
  const scene = root.listScenes()[0];
  const skin = doc.createSkin('Dori');
  const bones = new Map();
  const inverses = [];
  function bone(name, parent, x, y, z) {
    const base = bones.get(parent);
    const point = [x, y, z];
    const node = doc
      .createNode(name)
      .setTranslation(point.map((v, i) => v - (base?.point[i] ?? 0)));
    (base?.node ?? scene).addChild(node);
    bones.set(name, { node, point, index: bones.size });
    skin.addJoint(node);
    inverses.push(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1);
  }
  bone('Seat', null, -0.093, -0.18, -0.33);
  bone('Spine', 'Seat', -0.1, -0.075, -0.35);
  bone('Neck', 'Spine', -0.076, 0.447, -0.366);
  bone('Hair', 'Neck', -0.094, 0.58, -0.495);
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 'R' : 'L';
    bone('Shoulder' + side, 'Spine', -0.069 + sign * 0.17, 0.341, -0.35);
    bone('Forearm' + side, 'Shoulder' + side, sign * 0.31, 0.18, sign < 0 ? -0.16 : -0.31);
    // Keep the grip locked even when she leans into a kick.
    bone('Grip' + side, 'Seat', sign * 0.444, sign < 0 ? 0.5 : 0.435, sign < 0 ? -0.074 : -0.22);
    bone('Thigh' + side, 'Seat', sign * 0.106 - 0.074, -0.152, -0.31);
    bone('Knee' + side, 'Thigh' + side, sign * 0.09, -0.174, sign < 0 ? 0.19 : 0.25);
    bone('Ankle' + side, 'Knee' + side, sign * 0.104, -0.739, sign < 0 ? 0.31 : 0.401);
  }
  const buffer = root.listBuffers()[0];
  const attr = (type, values) =>
    doc.createAccessor().setBuffer(buffer).setType(type).setArray(values);
  skin
    .setSkeleton(bones.get('Seat').node)
    .setInverseBindMatrices(attr('MAT4', new Float32Array(inverses)));
  body.setSkin(skin);
  const smooth = (a, b, x) => {
    const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return u * u * (3 - 2 * u);
  };
  for (const primitive of body.getMesh().listPrimitives()) {
    const positions = primitive.getAttribute('POSITION');
    const indices = new Uint8Array(positions.getCount() * 4);
    const weights = new Float32Array(indices.length);
    for (let i = 0; i < positions.getCount(); i++) {
      const [x, y, z] = positions.getElement(i, []);
      const side = x < 0 ? 'R' : 'L';
      const parts = [];
      let rest = 1;
      function bind(name, w) {
        if (w * rest > 0) parts.push([bones.get(name).index, w * rest]);
        rest *= 1 - w;
      }
      const shin = smooth(-0.13, -0.32, y) * smooth(-0.06, 0.144, z);
      bind('Ankle' + side, shin * smooth(-0.67, -0.81, y));
      bind('Knee' + side, shin);
      bind('Thigh' + side, smooth(-0.31, -0.08, z) * smooth(0.045, -0.093, y));
      const outside = Math.abs(x + 0.068);
      const sleeve = smooth(0.12, 0.21, outside) * smooth(0.071, 0.163, y) * smooth(0.435, 0.35, y);
      const arm =
        smooth(x < 0 ? -0.32 : -0.445, x < 0 ? -0.22 : -0.36, z) *
        Math.max(sleeve, smooth(0.286, 0.358, Math.abs(x)));
      bind('Grip' + side, arm * smooth(0.21, 0.405, y) * smooth(0.255, 0.38, Math.abs(x)));
      bind('Forearm' + side, arm * smooth(0.195, 0.323, Math.abs(x)) * smooth(0.38, 0.21, y));
      bind('Shoulder' + side, arm);
      const hair = smooth(-0.465, -0.597, z) * smooth(0.035, 0.128, y);
      bind('Hair', hair * smooth(0.69, 0.365, y));
      bind('Neck', Math.max(hair, smooth(0.395, 0.53, y)));
      bind('Spine', smooth(-0.126, 0.12, y));
      bind('Seat', 1);
      parts.sort((a, b) => b[1] - a[1]);
      parts.length = Math.min(4, parts.length);
      const total = parts.reduce((s, [, v]) => s + v, 0);
      parts.forEach(([index, v], j) => {
        indices[4 * i + j] = index;
        weights[4 * i + j] = v / total;
      });
    }
    primitive
      .setAttribute('JOINTS_0', attr('VEC4', indices))
      .setAttribute('WEIGHTS_0', attr('VEC4', weights));
  }
}
