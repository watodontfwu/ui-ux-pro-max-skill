import * as THREE from 'three';
import type { Reel } from '../engine/reel';
import { roundedShape } from './shapes';

const SCREEN = { w: 2, h: 2 * (16 / 9) };

/** A phone whose screen plays a real ClipCraft video. */
export function makePhone(reel: Reel) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(roundedShape(SCREEN.w + 0.12, SCREEN.h + 0.12, 0.3), {
      depth: 0.16,
      bevelSize: 0.05,
      bevelThickness: 0.05,
      bevelSegments: 5,
      curveSegments: 20,
    }),
    new THREE.MeshStandardMaterial({ color: '#7a35f5', roughness: 0.3, metalness: 0.4 }),
  );
  body.position.z = -0.08;
  const glass = new THREE.Mesh(
    new THREE.ShapeGeometry(roundedShape(SCREEN.w + 0.12, SCREEN.h + 0.12, 0.3), 20),
    new THREE.MeshStandardMaterial({ color: '#0b0618', roughness: 0.2 }),
  );
  glass.position.z = 0.135;
  const texture = new THREE.CanvasTexture(reel.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const face = new THREE.ShapeGeometry(roundedShape(SCREEN.w, SCREEN.h, 0.25), 20);
  const uv = face.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / SCREEN.w + 0.5, uv.getY(i) / SCREEN.h + 0.5);
  const screen = new THREE.Mesh(face, new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  screen.position.z = 0.14;
  group.add(body, glass, screen);
  for (const [y, h] of [[0.75, 0.42], [0.2, 0.42]]) {
    const button = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.09), body.material);
    button.position.set(1.12, y, 0);
    group.add(button);
  }
  return { group, texture };
}
