import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

/**
 * Procedural holographic human head built from ~8k glowing points and contour lines.
 * No external 3D model: the shape is a deformed ellipsoid with nose, eye sockets,
 * brow, lips, chin, cheeks and ears, plus a neck. A scanning band sweeps up and down.
 */

const gauss = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) =>
  Math.exp(-(((x - cx) / sx) ** 2) - (((y - cy) / sy) ** 2));

/** Maps a unit direction to a point on the head surface. */
export function headPoint(dx: number, dy: number, dz: number, out = new THREE.Vector3()) {
  let X = dx * 0.74;
  const Y = dy;
  let Z = dz * 0.86;
  if (Y < -0.15) {
    const t = (-Y - 0.15) / 0.85;
    X *= 1 - 0.4 * t;
    Z *= 1 - 0.16 * t;
  }
  if (Y > 0.35) X *= 1 + 0.06 * (Y - 0.35);
  if (dz > 0) {
    const w = Math.pow(dz, 1.6);
    const ax = Math.abs(X);
    const f =
      0.27 * gauss(X, Y, 0, -0.05, 0.07, 0.19) + // nose bridge
      0.09 * gauss(X, Y, 0, -0.19, 0.075, 0.07) + // nose tip
      -0.11 * (gauss(X, Y, 0.25, 0.11, 0.11, 0.07) + gauss(X, Y, -0.25, 0.11, 0.11, 0.07)) + // eye sockets
      0.045 * Math.exp(-(((Y - 0.25) / 0.05) ** 2)) * (ax < 0.42 ? 1 : 0) + // brow ridge
      0.065 * gauss(X, Y, 0, -0.38, 0.17, 0.05) + // lips
      -0.02 * gauss(X, Y, 0, -0.44, 0.15, 0.02) + // mouth line
      0.07 * gauss(X, Y, 0, -0.66, 0.15, 0.08) + // chin
      0.03 * (gauss(X, Y, 0.3, -0.1, 0.12, 0.12) + gauss(X, Y, -0.3, -0.1, 0.12, 0.12)); // cheeks
    Z += f * w;
  }
  if (Math.abs(dx) > 0.6) X += Math.sign(dx) * 0.075 * Math.exp(-(((Y - 0.02) / 0.13) ** 2) - ((dz / 0.14) ** 2)); // ears
  return out.set(X, Y, Z);
}

const vertex = /* glsl */ `
  uniform float uTime;
  uniform float uScanY;
  uniform float uSize;
  uniform float uPixelRatio;
  attribute float aRandom;
  varying float vAlpha;
  varying vec3 vColor;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float scan = smoothstep(0.06, 0.0, abs(position.y - uScanY));
    float twinkle = 0.55 + 0.45 * sin(uTime * 2.0 + aRandom * 40.0);
    float front = smoothstep(-0.4, 0.6, position.z);
    gl_PointSize = uSize * uPixelRatio * (0.6 + aRandom * 0.7 + scan * 0.9) / -mv.z;
    gl_Position = projectionMatrix * mv;
    vColor = mix(uColorB, uColorA, clamp(position.y * 0.6 + 0.55, 0.0, 1.0));
    vColor = mix(vColor, vec3(0.85, 1.0, 1.0), scan * 0.85);
    vAlpha = (0.25 + 0.55 * front) * twinkle + scan * 0.55;
  }
`;

const fragment = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vColor, a * vAlpha);
  }
`;

export function HoloHead({ scale = 1, interactive = true }: { scale?: number; interactive?: boolean }) {
  const group = useRef<THREE.Group>(null);
  const scanRing = useRef<THREE.Mesh>(null);
  const { gl, pointer } = useThree();

  const { geometry, lines } = useMemo(() => {
    const N = 7000;
    const pos: number[] = [];
    const rnd: number[] = [];
    const v = new THREE.Vector3();
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = golden * i;
      const dx = Math.cos(th) * r;
      const dz = Math.sin(th) * r;
      if (y < -0.93) continue; // open bottom where the neck starts
      headPoint(dx, y, dz, v);
      pos.push(v.x, v.y, v.z);
      rnd.push(Math.random());
    }
    // neck
    for (let i = 0; i < 900; i++) {
      const a = Math.random() * Math.PI * 2;
      const y = -0.78 - Math.random() * 0.62;
      const r = 0.29 + (y + 0.78) * -0.08;
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r * 0.95 - 0.06);
      rnd.push(Math.random());
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aRandom", new THREE.Float32BufferAttribute(rnd, 1));

    // horizontal contour lines
    const linePos: number[] = [];
    const a1 = new THREE.Vector3();
    const a2 = new THREE.Vector3();
    for (let y = -0.88; y < 0.97; y += 0.085) {
      const r = Math.sqrt(1 - y * y);
      const seg = 96;
      for (let s = 0; s < seg; s++) {
        const t1 = (s / seg) * Math.PI * 2;
        const t2 = ((s + 1) / seg) * Math.PI * 2;
        headPoint(Math.sin(t1) * r, y, Math.cos(t1) * r, a1);
        headPoint(Math.sin(t2) * r, y, Math.cos(t2) * r, a2);
        linePos.push(a1.x, a1.y, a1.z, a2.x, a2.y, a2.z);
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.Float32BufferAttribute(linePos, 3));
    return { geometry: g, lines: lg };
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uScanY: { value: 0 },
          uSize: { value: 26 },
          uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
          uColorA: { value: new THREE.Color("#22e4ff") },
          uColorB: { value: new THREE.Color("#a855f7") },
        },
      }),
    [gl],
  );

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const scanY = Math.sin(t * 0.9) * 0.95;
    material.uniforms.uTime.value = t;
    material.uniforms.uScanY.value = scanY;
    if (scanRing.current) {
      scanRing.current.position.y = scanY;
      const w = Math.sqrt(Math.max(0.05, 1 - scanY * scanY));
      scanRing.current.scale.setScalar(0.85 * w + 0.15);
    }
    if (group.current) {
      const targetY = -0.5 + (interactive ? pointer.x * 0.55 : 0) + Math.sin(t * 0.3) * 0.4; // 3/4 view shows the profile
      const targetX = interactive ? -pointer.y * 0.18 : 0;
      group.current.rotation.y = THREE.MathUtils.damp(group.current.rotation.y, targetY, 3, delta);
      group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, targetX, 3, delta);
      group.current.position.y = Math.sin(t * 0.8) * 0.04;
    }
  });

  return (
    <group ref={group} scale={scale}>
      <points geometry={geometry} material={material} />
      <lineSegments geometry={lines}>
        <lineBasicMaterial color="#5eead4" transparent opacity={0.09} blending={THREE.AdditiveBlending} depthWrite={false} />
      </lineSegments>
      <mesh ref={scanRing} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.8, 0.825, 128]} />
        <meshBasicMaterial color="#67e8f9" transparent opacity={0.3} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
