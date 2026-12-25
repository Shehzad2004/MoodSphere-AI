import { useIsMobile } from "@/hooks/useMisc";
import { HoloHead } from "./HoloHead";
import { AIOrb, FloatingShapes, MoodOrbs, ParticleField } from "./Effects";
import { SceneCanvas } from "./SceneCanvas";

/** Landing hero: holographic scanning head, orbiting mood orbs, particles and floating geometry. */
export function HeroScene() {
  const mobile = useIsMobile();
  return (
    <SceneCanvas camera={{ position: [0, 0.05, 5.0], fov: 40 }}>
      <ParticleField count={mobile ? 600 : 1400} />
      <group position={[0, -0.05, 0]}>
        <HoloHead scale={mobile ? 1.05 : 1.2} />
        <MoodOrbs radius={mobile ? 1.3 : 1.5} />
      </group>
      {!mobile && <FloatingShapes />}
    </SceneCanvas>
  );
}

/** Glowing AI sphere used in feature/CTA/assistant sections. */
export function OrbScene({ colorA, colorB, rings = true }: { colorA?: string; colorB?: string; rings?: boolean }) {
  return (
    <SceneCanvas camera={{ position: [0, 0, 5.2], fov: 40 }}>
      <ParticleField count={350} radius={5} color="#a5b4fc" />
      <AIOrb colorA={colorA} colorB={colorB} rings={rings} />
    </SceneCanvas>
  );
}

/** Mood orbs around a small orb — highlights the active emotion (recommendations page). */
export function MoodScene({ active, color }: { active: string | null; color: string }) {
  return (
    <SceneCanvas camera={{ position: [0, 0, 5], fov: 40 }}>
      <ParticleField count={300} radius={5} color={color} />
      <AIOrb size={0.75} colorA={color} colorB="#4c1d95" rings={false} />
      <MoodOrbs radius={1.6} active={active} />
    </SceneCanvas>
  );
}

export default HeroScene;
