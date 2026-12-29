import * as THREE from 'three';
import { Reel, prefersStill } from '../engine/reel';
import type { Project } from '../engine/types';
import { makeAurora, makeHalo } from './aurora';
import { makeClipOrbit } from './clipOrbit';
import { makePhone } from './phone3d';
import { makeTimeline } from './timeline3d';

const FOV = 46;
const DISTANCE = 9;

/** Starts the cutting room behind the headline. Returns a function that stops it. */
export function startHero(canvas: HTMLCanvasElement, project: Project) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
  camera.position.z = DISTANCE;
  scene.add(camera);

  const still = prefersStill();
  let render = () => {};
  const reel = new Reel(project, 540, () => still && render());
  const phone = makePhone(reel);
  const orbit = makeClipOrbit();
  const halo = makeHalo();
  const timeline = makeTimeline();
  // The strip sits under the phone, tilted so it reads as a 3D track.
  const strip = new THREE.Group();
  strip.add(timeline.group);
  strip.position.set(0, -2.55, 0.35);
  strip.rotation.x = -0.2;
  const rig = new THREE.Group();
  rig.add(phone.group, orbit.group, strip, halo.mesh);
  scene.add(makeAurora(), rig);

  scene.add(new THREE.HemisphereLight('#c9b2ff', '#170a33', 1.8));
  const key = new THREE.DirectionalLight('#ff9d6e', 2.2);
  key.position.set(-5, 6, 8);
  const fill = new THREE.DirectionalLight('#b98cff', 1.9);
  fill.position.set(6, 4, 6);
  scene.add(key, fill);

  const pointer = { x: 0, y: 0 };
  const eased = { x: 0, y: 0 };
  let narrow = false;

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    narrow = camera.aspect < 0.9;
    const halfWidth = Math.tan((FOV / 2) * (Math.PI / 180)) * DISTANCE * camera.aspect;
    if (narrow) {
      // On a phone the scene sits below the headline.
      rig.position.set(0, -1.8, 0);
      rig.scale.setScalar(Math.min(0.58, halfWidth / 4.2));
    } else {
      // On a laptop it sits to the right of the headline.
      rig.position.set(halfWidth * 0.44, 0.15, 0);
      rig.scale.setScalar(Math.min(1, camera.aspect / 1.55));
    }
  };

  const frame = (seconds: number) => {
    orbit.update(seconds);
    timeline.update(seconds);
    phone.group.position.y = 0.1 + Math.sin(seconds * 0.7) * 0.06;
    phone.group.rotation.set(
      0.05 + Math.sin(seconds * 0.9) * 0.03,
      -0.34 + Math.sin(seconds * 0.6) * 0.06,
      0.03,
    );

    eased.x += (pointer.x - eased.x) * 0.06;
    eased.y += (pointer.y - eased.y) * 0.06;
    camera.position.set(eased.x * 0.45, -eased.y * 0.3, DISTANCE);
    camera.lookAt(0, 0, 0);
    rig.rotation.y = eased.x * 0.12;
    rig.rotation.x = eased.y * 0.06;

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
    orbit.dispose();
    halo.dispose();
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      const materials = Array.isArray(o.material) ? o.material : [o.material];
      materials.forEach((material) => material.dispose());
    });
    phone.texture.dispose();
    renderer.dispose();
  };
}
