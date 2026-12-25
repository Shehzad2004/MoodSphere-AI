import { Float } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { EMOTION_META } from "@/utils/emotions";
import { EMOTIONS } from "@/types";

/* ---------- Shared soft glow texture ---------- */
let glowTex: THREE.Texture | null = null;
export function getGlowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

/* ---------- Background particle field ---------- */
export function ParticleField({ count = 1400, radius = 9, color = "#8ab4ff" }: { count?: number; radius?: number; color?: string }) {
  const ref = useRef<THREE.Points>(null);
  const { pointer } = useThree();
  const geometry = useMemo(() => {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = radius * (0.35 + Math.random() * 0.65);
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph) * 0.7;
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th) - 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, [count, radius]);

  useFrame((_, delta) => {
    if (!ref.current) return;
    ref.current.rotation.y += delta * 0.02;
    ref.current.rotation.x = THREE.MathUtils.damp(ref.current.rotation.x, pointer.y * 0.08, 2, delta);
    ref.current.position.x = THREE.MathUtils.damp(ref.current.position.x, pointer.x * 0.25, 2, delta);
  });

  return (
    <points ref={ref} geometry={geometry}>
      <pointsMaterial
        size={0.045}
        map={getGlowTexture()}
        color={color}
        transparent
        opacity={0.7}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        sizeAttenuation
      />
    </points>
  );
}

/* ---------- Glowing AI sphere ---------- */
const orbVertex = /* glsl */ `
  uniform float uTime;
  uniform float uAmp;
  varying vec3 vNormal;
  varying vec3 vView;
  varying float vDisp;
  // cheap 3D noise
  float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float noise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
    return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
  void main(){
    float n = noise(normal * 2.2 + uTime * 0.6) * 0.7 + noise(normal * 5.0 - uTime * 0.4) * 0.3;
    vDisp = n;
    vec3 p = position + normal * n * uAmp;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const orbFragment = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec3 vNormal;
  varying vec3 vView;
  varying float vDisp;
  void main(){
    float fres = pow(1.0 - max(dot(vNormal, vView), 0.0), 2.2);
    vec3 col = mix(uColorB, uColorA, vDisp);
    col = col * (0.35 + 0.65 * vDisp) + fres * vec3(0.7, 0.95, 1.0);
    gl_FragColor = vec4(col, 0.55 + fres * 0.45);
  }
`;

export function AIOrb({
  position = [0, 0, 0] as [number, number, number],
  size = 1,
  colorA = "#22e4ff",
  colorB = "#7c3aed",
  rings = true,
}: {
  position?: [number, number, number];
  size?: number;
  colorA?: string;
  colorB?: string;
  rings?: boolean;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const ringA = useRef<THREE.Mesh>(null);
  const ringB = useRef<THREE.Mesh>(null);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: orbVertex,
        fragmentShader: orbFragment,
        transparent: true,
        uniforms: {
          uTime: { value: 0 },
          uAmp: { value: 0.22 },
          uColorA: { value: new THREE.Color(colorA) },
          uColorB: { value: new THREE.Color(colorB) },
        },
      }),
    [colorA, colorB],
  );
  useFrame((s, d) => {
    mat.uniforms.uTime.value = s.clock.elapsedTime;
    if (mesh.current) mesh.current.rotation.y += d * 0.25;
    if (ringA.current) ringA.current.rotation.z += d * 0.4;
    if (ringB.current) ringB.current.rotation.z -= d * 0.28;
  });
  return (
    <Float speed={1.6} rotationIntensity={0.4} floatIntensity={0.8}>
      <group position={position} scale={size}>
        <mesh ref={mesh} material={mat}>
          <icosahedronGeometry args={[1, 48]} />
        </mesh>
        <sprite scale={4.2}>
          <spriteMaterial map={getGlowTexture()} color={colorA} transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
        {rings && (
          <>
            <mesh ref={ringA} rotation={[1.2, 0.3, 0]}>
              <torusGeometry args={[1.55, 0.008, 8, 160]} />
              <meshBasicMaterial color={colorA} transparent opacity={0.6} blending={THREE.AdditiveBlending} />
            </mesh>
            <mesh ref={ringB} rotation={[1.7, -0.5, 0]}>
              <torusGeometry args={[1.85, 0.006, 8, 160]} />
              <meshBasicMaterial color={colorB} transparent opacity={0.5} blending={THREE.AdditiveBlending} />
            </mesh>
          </>
        )}
      </group>
    </Float>
  );
}

/* ---------- Seven orbiting mood orbs ---------- */
export function MoodOrbs({ radius = 1.7, active }: { radius?: number; active?: string | null }) {
  const group = useRef<THREE.Group>(null);
  const items = useMemo(
    () => EMOTIONS.map((e, i) => ({ e, color: EMOTION_META[e].color, phase: (i / EMOTIONS.length) * Math.PI * 2, tilt: (i % 3) * 0.35 - 0.35 })),
    [],
  );
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame((s) => {
    const t = s.clock.elapsedTime * 0.35;
    items.forEach((it, i) => {
      const g = refs.current[i];
      if (!g) return;
      const a = t + it.phase;
      g.position.set(Math.cos(a) * radius, Math.sin(a * 1.3) * 0.35 + it.tilt, Math.sin(a) * radius * 0.6);
      const target = active ? (active === it.e ? 1.8 : 0.7) : 1;
      g.scale.setScalar(THREE.MathUtils.lerp(g.scale.x, target, 0.08));
    });
  });
  return (
    <group ref={group}>
      {items.map((it, i) => (
        <group key={it.e} ref={(el) => { refs.current[i] = el; }}>
          <mesh>
            <sphereGeometry args={[0.055, 20, 20]} />
            <meshBasicMaterial color={it.color} toneMapped={false} />
          </mesh>
          <sprite scale={0.55}>
            <spriteMaterial map={getGlowTexture()} color={it.color} transparent opacity={0.8} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
        </group>
      ))}
    </group>
  );
}

/* ---------- Floating wireframe geometry ---------- */
export function FloatingShapes() {
  const shapes = useMemo(
    () => [
      { pos: [-3.2, 1.4, -1.5] as [number, number, number], geo: "oct", color: "#22e4ff", s: 0.35 },
      { pos: [3.1, -1.3, -1.2] as [number, number, number], geo: "torus", color: "#a855f7", s: 0.32 },
      { pos: [2.6, 1.7, -2.4] as [number, number, number], geo: "ico", color: "#6d7bff", s: 0.3 },
      { pos: [-2.7, -1.6, -2.0] as [number, number, number], geo: "tet", color: "#67e8f9", s: 0.3 },
    ],
    [],
  );
  return (
    <>
      {shapes.map((sh, i) => (
        <Float key={i} speed={1 + i * 0.3} rotationIntensity={1.6} floatIntensity={1.4}>
          <mesh position={sh.pos} scale={sh.s}>
            {sh.geo === "oct" && <octahedronGeometry args={[1, 0]} />}
            {sh.geo === "torus" && <torusGeometry args={[1, 0.32, 12, 40]} />}
            {sh.geo === "ico" && <icosahedronGeometry args={[1, 0]} />}
            {sh.geo === "tet" && <tetrahedronGeometry args={[1, 0]} />}
            <meshBasicMaterial color={sh.color} wireframe transparent opacity={0.45} />
          </mesh>
        </Float>
      ))}
    </>
  );
}
