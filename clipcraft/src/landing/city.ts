import * as THREE from 'three';

export const HORIZON = new THREE.Color('#8a36c9');

/** Dusk sky in the logo's colours, with city glow on the horizon. */
export function makeSky() {
  return new THREE.Mesh(
    new THREE.SphereGeometry(300, 32, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        varying vec3 vDir;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){
          float h = vDir.y;
          vec3 top = vec3(0.045, 0.022, 0.12);
          vec3 mid = vec3(0.20, 0.08, 0.46);
          vec3 low = vec3(0.62, 0.22, 0.78);
          vec3 glow = vec3(1.0, 0.56, 0.42);
          vec3 c = mix(mid, top, smoothstep(0.12, 0.55, h));
          c = mix(low, c, smoothstep(0.0, 0.2, h));
          c = mix(glow, c, smoothstep(-0.03, 0.09, h));
          vec2 cell = floor(vDir.xy / max(0.2, abs(vDir.z)) * 90.0);
          c += step(0.9965, hash(cell)) * smoothstep(0.2, 0.5, h) * 0.6;
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
}

const DEPTH = 190;
const random = (seed: number) => {
  const x = Math.sin(seed * 91.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Towers with lit windows on both sides of the run. They recycle as the runner moves on. */
export function makeCity(count: number) {
  const material = new THREE.ShaderMaterial({
    uniforms: { fog: { value: HORIZON } },
    vertexShader: `
      attribute float seed;
      varying vec3 vPos; varying vec3 vNormal2; varying float vSeed; varying float vDist;
      void main(){
        vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vPos = position * size; vNormal2 = normal; vSeed = seed;
        vec4 view = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vDist = -view.z;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform vec3 fog;
      varying vec3 vPos; varying vec3 vNormal2; varying float vSeed; varying float vDist;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)) + vSeed * 13.0) * 43758.5453); }
      void main(){
        vec3 wall = mix(vec3(0.075, 0.04, 0.17), vec3(0.13, 0.07, 0.27), hash(vec2(1.0)));
        vec3 c = wall;
        if (vNormal2.y > 0.5) c = wall * 1.7 + vec3(0.05, 0.02, 0.07);
        else {
          float across = abs(vNormal2.x) > 0.5 ? vPos.z : vPos.x;
          vec2 g = vec2(across / 0.95, vPos.y / 1.25);
          vec2 cell = floor(g); vec2 f = fract(g);
          float pane = step(0.22, f.x) * step(f.x, 0.78) * step(0.25, f.y) * step(f.y, 0.75);
          float n = hash(cell);
          vec3 light = mix(vec3(1.0, 0.70, 0.36), vec3(0.80, 0.42, 1.0), step(0.86, hash(cell + 7.0)));
          c = mix(c, light * (0.45 + 0.55 * hash(cell + 3.0)), pane * step(0.7, n));
          c *= abs(vNormal2.x) > 0.5 ? 0.8 : 1.0;
        }
        c = mix(c, fog, 1.0 - exp(-pow(max(vDist, 0.0) / 92.0, 1.7)));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  const seeds = new Float32Array(count);
  const towers = Array.from({ length: count }, (_, i) => {
    seeds[i] = random(i + 1);
    const side = i % 2 ? 1 : -1;
    const row = Math.floor(random(i + 40) * 5);
    const height = 20 + random(i + 80) * 18 + row * 4;
    return {
      x: side * (9.5 + row * 11 + random(i + 120) * 4),
      z: (i / count) * DEPTH,
      top: -7 + random(i + 160) * 7 + row * 3.4,
      w: 7 + random(i + 200) * 4,
      d: 7 + random(i + 240) * 5,
      height,
    };
  });
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 1));

  const matrix = new THREE.Matrix4();
  const update = (distance: number) => {
    towers.forEach((b, i) => {
      const z = 16 - ((((b.z - distance) % DEPTH) + DEPTH) % DEPTH);
      matrix.makeScale(b.w, b.height, b.d).setPosition(b.x, b.top - b.height / 2, z);
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  return { mesh, update };
}

export const ROOF = { length: 15, gap: 4.5 };
const PERIOD = ROOF.length + ROOF.gap;
const ROOFS = 10;

/** The roofs under the runner, with gaps to jump. */
export function makeRoofs() {
  const group = new THREE.Group();
  const top = new THREE.MeshStandardMaterial({ color: '#4a2f86', roughness: 0.85 });
  const edge = new THREE.MeshStandardMaterial({ color: '#7a4fd0', roughness: 0.6 });
  const metal = new THREE.MeshStandardMaterial({ color: '#8d78c4', roughness: 0.45, metalness: 0.3 });
  const lamp = new THREE.MeshBasicMaterial({ color: '#ffb765' });
  const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z);
    parent.add(mesh);
  };
  for (let i = 0; i < ROOFS; i++) {
    const roof = new THREE.Group();
    const L = ROOF.length;
    add(roof, new THREE.BoxGeometry(7, 26, L), top, 0, -13, -L / 2);
    for (const x of [-3.4, 3.4]) add(roof, new THREE.BoxGeometry(0.22, 0.42, L), edge, x, 0.2, -L / 2);
    const side = i % 2 ? 1 : -1;
    add(roof, new THREE.BoxGeometry(1.3, 0.9, 1.5), metal, side * 2.4, 0.45, -4 - (i % 3) * 2);
    add(roof, new THREE.CylinderGeometry(0.42, 0.42, 0.12, 20), edge, side * 2.4, 0.94, -4 - (i % 3) * 2);
    add(roof, new THREE.CylinderGeometry(0.05, 0.05, 2.4, 8), metal, 3, 1.2, -9);
    add(roof, new THREE.SphereGeometry(0.13, 12, 12), lamp, 3, 2.45, -9);
    if (i % 3 === 0) {
      add(roof, new THREE.CylinderGeometry(0.85, 0.85, 1.5, 20), metal, -side * 2.3, 1.55, -12);
      add(roof, new THREE.ConeGeometry(1, 0.6, 20), edge, -side * 2.3, 2.6, -12);
      for (const [dx, dz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]])
        add(roof, new THREE.CylinderGeometry(0.05, 0.05, 0.8, 6), metal, -side * 2.3 + dx, 0.4, -12 + dz);
    }
    group.add(roof);
  }
  const update = (distance: number) => {
    const span = PERIOD * ROOFS;
    group.children.forEach((roof, i) => {
      const ahead = (((i * PERIOD - distance + PERIOD) % span) + span) % span;
      roof.position.z = -(ahead - PERIOD);
    });
  };
  return { group, update };
}

/** 0 on a roof, rising to 1 at the top of a jump over a gap. */
export function jumpAt(distance: number) {
  const at = ((distance % PERIOD) + PERIOD) % PERIOD;
  const from = ROOF.length - 1.1;
  const to = PERIOD + 0.9;
  const local = at < 0.9 ? at + PERIOD : at;
  if (local < from || local > to) return 0;
  const k = (local - from) / (to - from);
  return 4 * k * (1 - k);
}
