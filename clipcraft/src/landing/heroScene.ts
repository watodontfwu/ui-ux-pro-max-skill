import * as THREE from 'three';
import { Reel, prefersStill } from '../engine/reel';
import type { Project } from '../engine/types';
import { jumpAt, makeCity, makeRoofs, makeSky } from './city';
import { makeRunner } from './runner';

const SPEED = 8.5;
const STRIDE = 1.35;

function roundedShape(w: number, h: number, r: number) {
  const x = w / 2;
  const y = h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y).absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x, y - r).absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-x + r, y).absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-x, -y + r).absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return shape;
}

const SCREEN = { w: 2, h: 2 * (16 / 9) };

/** A phone whose screen plays a real ClipCraft video. */
function makePhone(reel: Reel) {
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

/** Starts the rooftop run behind the headline. Returns a function that stops it. */
export function startHero(canvas: HTMLCanvasElement, project: Project) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 400);
  scene.add(camera);

  const still = prefersStill();
  const city = makeCity(150);
  const roofs = makeRoofs();
  const runner = makeRunner();
  let render = () => {};
  const reel = new Reel(project, 540, () => still && render());
  const phone = makePhone(reel);
  scene.add(makeSky(), city.mesh, roofs.group, runner.group);
  camera.add(phone.group);

  scene.add(new THREE.HemisphereLight('#c9b2ff', '#2a1458', 1.7));
  const sun = new THREE.DirectionalLight('#ff9d6e', 2.4);
  sun.position.set(-6, 5, -10);
  const fill = new THREE.DirectionalLight('#b98cff', 1.6);
  fill.position.set(5, 7, 9);
  scene.add(sun, fill);

  const pointer = { x: 0, y: 0 };
  const eased = { x: 0, y: 0 };
  let narrow = false;

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    narrow = camera.aspect < 0.9;
    // Wide: phone on the right, runner beside it. Narrow: both sit below the headline.
    if (narrow) phone.group.position.set(0.68, -1.5, -7.4);
    else phone.group.position.set(Math.min(3.1, camera.aspect * 1.62), -0.1, -7);
    phone.group.scale.setScalar(narrow ? 0.72 : 1);
    camera.updateProjectionMatrix();
  };

  const frame = (seconds: number) => {
    const distance = seconds * SPEED + 5;
    const air = jumpAt(distance);
    city.update(distance);
    roofs.update(distance);
    runner.group.position.set(narrow ? -0.1 : -0.75, air * 1.5, 0);
    runner.pose((distance / STRIDE) * Math.PI, Math.min(1, air * 1.6));

    eased.x += (pointer.x - eased.x) * 0.06;
    eased.y += (pointer.y - eased.y) * 0.06;
    camera.position.set((narrow ? 1.5 : -2.6) + eased.x * 0.7, 3.1 + air * 0.35 - eased.y * 0.3, narrow ? 8.6 : 6.6);
    camera.lookAt(narrow ? 0.5 : -0.2, narrow ? 4 : 1.9, -7);

    phone.group.rotation.set(
      0.04 + Math.sin(seconds * 0.9) * 0.03 - eased.y * 0.14,
      -0.36 + Math.sin(seconds * 0.6) * 0.07 + eased.x * 0.24,
      0.05,
    );
    reel.draw(still ? reel.stillAt : seconds);
    phone.texture.needsUpdate = true;
    renderer.render(scene, camera);
  };

  const onPointer = (e: PointerEvent) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  };

  let raf = 0;
  let seconds = 0;
  let last = 0;
  const loop = (now: number) => {
    seconds += Math.min(0.05, (now - last) / 1000);
    last = now;
    frame(seconds);
    raf = requestAnimationFrame(loop);
  };
  render = () => frame(1.2);

  const sizes = new ResizeObserver(() => {
    resize();
    if (still) render();
  });
  sizes.observe(canvas);
  // Nothing runs while the hero is scrolled away.
  const seen = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(raf);
    if (still) return;
    if (entry.isIntersecting) {
      last = performance.now();
      reel.play();
      raf = requestAnimationFrame(loop);
    } else reel.pause();
  });
  seen.observe(canvas);
  if (!still) window.addEventListener('pointermove', onPointer);

  return () => {
    cancelAnimationFrame(raf);
    sizes.disconnect();
    seen.disconnect();
    window.removeEventListener('pointermove', onPointer);
    reel.dispose();
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    });
    phone.texture.dispose();
    renderer.dispose();
  };
}
