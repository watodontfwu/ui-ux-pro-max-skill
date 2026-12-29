import * as THREE from 'three';

/** A low-poly runner seen from behind, posed from a stride phase. */
export function makeRunner() {
  const group = new THREE.Group();
  const hoodie = new THREE.MeshStandardMaterial({ color: '#d94bfe', roughness: 0.6, emissive: '#5a1390', emissiveIntensity: 0.5 });
  const trousers = new THREE.MeshStandardMaterial({ color: '#251650', roughness: 0.8 });
  const skin = new THREE.MeshStandardMaterial({ color: '#c68a62', roughness: 0.7 });
  const shoe = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, emissive: '#ffb765', emissiveIntensity: 0.25 });
  const capsule = (r: number, l: number, m: THREE.Material) => new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 6, 14), m);

  const body = new THREE.Group();
  body.position.y = 0.98;
  group.add(body);

  const torso = capsule(0.2, 0.36, hoodie);
  torso.scale.set(1.12, 1, 0.82);
  torso.position.y = 0.32;
  body.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 20, 16), skin);
  head.position.set(0, 0.84, -0.05);
  body.add(head);
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.185, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), hoodie);
  hood.position.set(0, 0.84, -0.01);
  hood.rotation.x = 0.7;
  body.add(hood);

  /** Two hinged segments, hanging down from the joint. */
  const limb = (x: number, y: number, r: number, l: number, upper: THREE.Material, lower: THREE.Material, end: THREE.Mesh) => {
    const top = new THREE.Group();
    top.position.set(x, y, 0);
    const a = capsule(r, l, upper);
    a.position.y = -l / 2 - r * 0.4;
    const joint = new THREE.Group();
    joint.position.y = -l - r * 0.9;
    const b = capsule(r * 0.82, l, lower);
    b.position.y = -l / 2 - r * 0.3;
    end.position.y = -l - r * 0.9;
    joint.add(b, end);
    top.add(a, joint);
    body.add(top);
    return { top, joint };
  };
  const foot = () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.3), shoe);
    mesh.position.z = -0.07;
    return mesh;
  };
  const hand = () => new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), skin);
  const legs = [-0.11, 0.11].map((x) => limb(x, 0.04, 0.1, 0.32, trousers, trousers, foot()));
  const arms = [-0.29, 0.29].map((x) => limb(x, 0.54, 0.07, 0.22, hoodie, hoodie, hand()));

  const pose = (phase: number, air: number) => {
    // Forward is -z: a positive x rotation swings a hanging limb forwards.
    legs.forEach(({ top, joint }, i) => {
      const s = Math.sin(phase + i * Math.PI);
      const run = s * 0.95 + 0.2;
      const leap = i ? 1.15 : -0.95;
      top.rotation.x = THREE.MathUtils.lerp(run, leap, air);
      const bend = 0.35 + 1.15 * Math.max(0, Math.cos(phase + i * Math.PI));
      joint.rotation.x = -THREE.MathUtils.lerp(bend, i ? 0.7 : 0.5, air);
    });
    arms.forEach(({ top, joint }, i) => {
      const s = Math.sin(phase + (i + 1) * Math.PI);
      top.rotation.x = THREE.MathUtils.lerp(s * 0.95, i ? -0.6 : 1.7, air);
      top.rotation.z = (i ? 1 : -1) * (0.12 + air * 0.6);
      joint.rotation.x = 1.45 - air * 0.8;
    });
    body.rotation.x = -0.24 + air * 0.1;
    body.rotation.y = Math.sin(phase) * 0.1;
    body.position.y = 0.96 + Math.abs(Math.cos(phase)) * 0.09 * (1 - air);
  };
  return { group, pose };
}
