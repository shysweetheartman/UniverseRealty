"use client";

import { Html, OrbitControls, Stars } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import type { Mesh } from "three";

export interface SystemBody {
  slug: string;
  name: string;
  color: string;
  orbitAu: number;
  claimedParcels: number;
  totalParcels: number;
}

interface SystemSceneProps {
  bodies: SystemBody[];
  onSelect: (slug: string) => void;
}

const INNER_RADIUS = 3;
const OUTER_RADIUS = 26;

/**
 * Orbits are spaced by the log of their semi-major axis, otherwise Pluto's
 * 39 AU would push everything inside Ceres into a single pixel.
 */
function orbitRadius(orbitAu: number, maxAu: number): number {
  const scale = Math.log10(1 + orbitAu) / Math.log10(1 + maxAu);
  return INNER_RADIUS + scale * (OUTER_RADIUS - INNER_RADIUS);
}

function Orbit({ radius }: { radius: number }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[radius - 0.04, radius + 0.04, 128]} />
      <meshBasicMaterial color="#6366f1" transparent opacity={0.28} />
    </mesh>
  );
}

function Body({
  body,
  radius,
  angle,
  onSelect,
}: {
  body: SystemBody;
  radius: number;
  angle: number;
  onSelect: (slug: string) => void;
}) {
  const meshRef = useRef<Mesh>(null);
  const [hovered, setHovered] = useState(false);
  const size = 0.55 + Math.min(0.75, body.totalParcels / 900);

  useFrame((_, delta) => {
    if (meshRef.current) meshRef.current.rotation.y += delta * 0.25;
  });

  return (
    <group position={[Math.cos(angle) * radius, 0, Math.sin(angle) * radius]}>
      <mesh
        ref={meshRef}
        scale={hovered ? 1.25 : 1}
        onPointerOver={(event) => {
          event.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "";
        }}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(body.slug);
        }}
      >
        <sphereGeometry args={[size, 32, 32]} />
        <meshStandardMaterial
          color={body.color}
          roughness={0.6}
          emissive={body.color}
          emissiveIntensity={hovered ? 0.5 : 0.15}
        />
      </mesh>
      {/* Labels are DOM, not troika text: readable, selectable, no font fetch. */}
      <Html center position={[0, size + 0.9, 0]} style={{ pointerEvents: "none" }}>
        <span
          className={`whitespace-nowrap rounded px-1.5 py-0.5 text-xs tracking-wide ${
            hovered ? "bg-white/20 text-white" : "text-indigo-100/80"
          }`}
        >
          {body.name}
        </span>
      </Html>
    </group>
  );
}

function Sun() {
  return (
    <mesh>
      <sphereGeometry args={[1.5, 32, 32]} />
      <meshBasicMaterial color="#fde68a" />
      <pointLight intensity={900} distance={120} decay={2} color="#fff7d6" />
    </mesh>
  );
}

/** Overhead 3D solar system: click a body to open its parcel grid. */
export function SystemScene({ bodies, onSelect }: SystemSceneProps) {
  const maxAu = useMemo(
    () => Math.max(...bodies.map((body) => body.orbitAu), 1),
    [bodies],
  );

  return (
    <Canvas
      camera={{ position: [0, 34, 20], fov: 38 }}
      dpr={[1, 2]}
      style={{ height: "100%", width: "100%", touchAction: "none" }}
    >
      <color attach="background" args={["#05030f"]} />
      <ambientLight intensity={0.35} />
      <Stars radius={140} depth={60} count={900} factor={4} fade speed={0.3} />
      <Sun />

      {bodies.map((body, index) => {
        const radius = orbitRadius(body.orbitAu, maxAu);
        return (
          <group key={body.slug}>
            <Orbit radius={radius} />
            <Body
              body={body}
              radius={radius}
              // Deterministic spread so bodies do not overlap on one spoke.
              angle={(index / bodies.length) * Math.PI * 2}
              onSelect={onSelect}
            />
          </group>
        );
      })}

      <OrbitControls
        makeDefault
        enablePan
        maxPolarAngle={Math.PI / 2.1}
        minPolarAngle={0.1}
        minDistance={10}
        maxDistance={70}
      />
    </Canvas>
  );
}
