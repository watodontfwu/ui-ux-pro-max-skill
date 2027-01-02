import * as THREE from 'three';

/** The dark editing room behind the phone, with soft violet aurora ribbons. */
export function makeAurora() {
  return new THREE.Mesh(
    new THREE.SphereGeometry(120, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        varying vec3 vDir;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){
          float h = vDir.y;
          vec3 ink = vec3(0.016, 0.008, 0.04);
          vec3 deep = vec3(0.075, 0.035, 0.17);
          vec3 ribbon = vec3(0.42, 0.15, 0.72);
          vec3 c = mix(deep, ink, smoothstep(-0.15, 0.7, h));
          float band = sin(vDir.x * 2.6 + h * 4.4) * 0.5 + 0.5;
          c += ribbon * pow(band, 3.0) * smoothstep(-0.4, 0.5, h) * 0.32;
          c += vec3(0.30, 0.10, 0.42) * smoothstep(0.25, -0.75, h) * 0.5;
          c += step(0.9986, hash(floor(vDir.xy * 340.0))) * 0.45 * smoothstep(0.05, 0.55, h);
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
}

/** A soft glow sitting behind the phone, so the scene has depth. */
export function makeHalo() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const glow = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  glow.addColorStop(0, 'rgba(198, 112, 255, 0.55)');
  glow.addColorStop(0.45, 'rgba(122, 53, 245, 0.26)');
  glow.addColorStop(1, 'rgba(122, 53, 245, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 11),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  mesh.position.set(0, 0.2, -2.6);
  return { mesh, dispose: () => texture.dispose() };
}
