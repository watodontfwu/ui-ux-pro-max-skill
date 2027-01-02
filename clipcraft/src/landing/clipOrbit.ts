import * as THREE from 'three';
import { CLIPS, clipPoster } from '../engine/clips';
import { roundedShape } from './shapes';

const CARD = { w: 1.2, h: 1.85 };
const COUNT = 8;
const ORBIT = { x: 2.35, y: 1.7, z: 1.0 };

/** Cards of footage circling the phone: the clips waiting to be cut. */
export function makeClipOrbit() {
  const group = new THREE.Group();
  const loader = new THREE.TextureLoader();
  const frameMaterial = new THREE.MeshStandardMaterial({ color: '#7a35f5', roughness: 0.35, metalness: 0.4 });
  const cards = CLIPS.slice(0, COUNT).map((clip, i) => {
    const card = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.ShapeGeometry(roundedShape(CARD.w + 0.14, CARD.h + 0.14, 0.18), 16),
      frameMaterial,
    );
    const texture = loader.load(clipPoster(clip.id));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const face = new THREE.Mesh(
      new THREE.ShapeGeometry(roundedShape(CARD.w, CARD.h, 0.12), 16),
      new THREE.MeshBasicMaterial({ map: texture }),
    );
    face.position.z = 0.012;
    card.add(frame, face);
    group.add(card);
    return { card, texture, phase: (i / COUNT) * Math.PI * 2 };
  });

  const update = (seconds: number) => {
    for (const { card, phase } of cards) {
      const a = seconds * 0.22 + phase;
      card.position.set(Math.cos(a) * ORBIT.x, Math.sin(a) * ORBIT.y, Math.sin(a) * ORBIT.z - 1.35);
      card.rotation.set(Math.sin(a) * 0.1, -Math.cos(a) * 0.5, Math.cos(a) * 0.05);
      // Cards near the top of the orbit sit a little further forward.
      card.scale.setScalar(0.84 + ((Math.sin(a) + 1) / 2) * 0.16);
    }
  };

  return { group, update, dispose: () => cards.forEach(({ texture }) => texture.dispose()) };
}
