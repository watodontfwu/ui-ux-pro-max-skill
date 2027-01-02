import * as THREE from 'three';
import { roundedShape } from './shapes';

const BLOCKS = [
  { width: 1.25, color: '#7a35f5' },
  { width: 0.8, color: '#d94bfe' },
  { width: 1.5, color: '#5a20c4' },
  { width: 0.65, color: '#ffb765' },
  { width: 1.1, color: '#a981ff' },
];
const GAP = 0.16;
const HEIGHT = 0.7;
const DEPTH = 0.18;
const TOTAL = BLOCKS.reduce((sum, block) => sum + block.width, 0) + GAP * (BLOCKS.length - 1);

/** A strip of cut clips with a playhead running across it. */
export function makeTimeline() {
  const group = new THREE.Group();

  const track = new THREE.Mesh(
    new THREE.ShapeGeometry(roundedShape(TOTAL + 0.34, HEIGHT + 0.3, 0.24), 12),
    new THREE.MeshStandardMaterial({ color: '#150e2c', roughness: 0.85, metalness: 0.1 }),
  );
  track.position.z = -0.06;
  group.add(track);

  let left = -TOTAL / 2;
  const blocks = BLOCKS.map((block, i) => {
    const mesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(roundedShape(block.width, HEIGHT, 0.14), {
        depth: DEPTH,
        bevelEnabled: false,
        curveSegments: 12,
      }),
      new THREE.MeshStandardMaterial({ color: block.color, roughness: 0.45, metalness: 0.15 }),
    );
    mesh.position.set(left + block.width / 2, 0, -0.02);
    left += block.width + GAP;
    group.add(mesh);
    return { mesh, phase: i * 0.9 };
  });

  // Film sprockets along the top and bottom of the strip.
  const hole = new THREE.ShapeGeometry(roundedShape(0.13, 0.13, 0.05), 8);
  const holeMaterial = new THREE.MeshBasicMaterial({ color: '#0b0618' });
  for (let i = 0; i < Math.floor(TOTAL / 0.34); i++) {
    for (const y of [HEIGHT / 2 + 0.12, -HEIGHT / 2 - 0.12]) {
      const sprocket = new THREE.Mesh(hole, holeMaterial);
      sprocket.position.set(-TOTAL / 2 + 0.17 + i * 0.34, y, 0.01);
      group.add(sprocket);
    }
  }

  const playhead = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.05, HEIGHT + 0.52), new THREE.MeshBasicMaterial({ color: '#ffb765' }));
  const head = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), new THREE.MeshBasicMaterial({ color: '#ffe0b4' }));
  head.position.y = HEIGHT / 2 + 0.28;
  playhead.add(bar, head);
  playhead.position.z = 0.22;
  group.add(playhead);

  const update = (seconds: number) => {
    const travel = (seconds * 0.11) % 1;
    playhead.position.x = -TOTAL / 2 + travel * TOTAL;
    for (const { mesh, phase } of blocks) mesh.position.z = -0.02 + Math.sin(seconds * 1.6 + phase) * 0.035;
    group.position.y = Math.sin(seconds * 0.8) * 0.04;
  };

  return { group, update };
}
