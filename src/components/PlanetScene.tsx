"use client";

import { OrbitControls, Stars } from "@react-three/drei";
import { Canvas, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { Color, InstancedMesh, Object3D } from "three";
import {
  parcelKey,
  tileColor,
  tileHeight,
  type ClaimedParcel,
  type ParcelCoords,
} from "@/components/parcels";
import { rarityFor } from "@/lib/game";

interface SceneProps {
  slug: string;
  gridSize: number;
  surfaceColor: string;
  claimed: Map<string, ClaimedParcel>;
  viewerId: string | null;
  selected: ParcelCoords | null;
  onSelect: (coords: ParcelCoords) => void;
}

const TILE = 1;
const GAP = 0.08;

/** Grid index <-> world position, centred on the origin. */
function offsetOf(gridSize: number): number {
  return ((gridSize - 1) * (TILE + GAP)) / 2;
}

function ParcelTiles({
  slug,
  gridSize,
  claimed,
  viewerId,
  onSelect,
  onHover,
}: Pick<SceneProps, "slug" | "gridSize" | "claimed" | "viewerId" | "onSelect"> & {
  onHover: (coords: ParcelCoords | null) => void;
}) {
  const meshRef = useRef<InstancedMesh>(null);
  const count = gridSize * gridSize;
  const offset = offsetOf(gridSize);

  // Only the claim state can change while the scene is mounted, so the whole
  // instance buffer is rewritten whenever it does.
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new Object3D();
    const color = new Color();

    for (let index = 0; index < count; index++) {
      const x = index % gridSize;
      const y = Math.floor(index / gridSize);
      const owner = claimed.get(parcelKey(x, y));
      const height = tileHeight(owner);

      dummy.position.set(
        x * (TILE + GAP) - offset,
        height / 2,
        y * (TILE + GAP) - offset,
      );
      dummy.scale.set(TILE, height, TILE);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      mesh.setColorAt(
        index,
        color.set(tileColor(rarityFor(slug, x, y), owner, viewerId)),
      );
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [claimed, count, gridSize, offset, slug, viewerId]);

  function coordsOf(event: ThreeEvent<PointerEvent | MouseEvent>) {
    const index = event.instanceId;
    if (index === undefined) return null;
    return { x: index % gridSize, y: Math.floor(index / gridSize) };
  }

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, count]}
      castShadow
      onPointerMove={(event) => {
        event.stopPropagation();
        onHover(coordsOf(event));
      }}
      onPointerOut={() => onHover(null)}
      onClick={(event) => {
        event.stopPropagation();
        const coords = coordsOf(event);
        if (coords) onSelect(coords);
      }}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial roughness={0.55} metalness={0.1} />
    </instancedMesh>
  );
}

function Marker({
  coords,
  gridSize,
  claimed,
  color,
}: {
  coords: ParcelCoords;
  gridSize: number;
  claimed: Map<string, ClaimedParcel>;
  color: string;
}) {
  const offset = offsetOf(gridSize);
  const height = tileHeight(claimed.get(parcelKey(coords.x, coords.y)));

  return (
    <mesh
      position={[
        coords.x * (TILE + GAP) - offset,
        height + 0.02,
        coords.y * (TILE + GAP) - offset,
      ]}
      rotation={[-Math.PI / 2, 0, 0]}
    >
      <ringGeometry args={[TILE * 0.55, TILE * 0.72, 24]} />
      <meshBasicMaterial color={color} transparent opacity={0.9} />
    </mesh>
  );
}

/**
 * Overhead 3D view of a celestial body's parcel grid: claimed plots rise out of
 * the surface, one storey per upgrade level.
 */
export function PlanetScene({
  slug,
  gridSize,
  surfaceColor,
  claimed,
  viewerId,
  selected,
  onSelect,
}: SceneProps) {
  const [hovered, setHovered] = useState<ParcelCoords | null>(null);
  const span = gridSize * (TILE + GAP);
  const camera = useMemo(
    () => ({
      position: [0, span * 1.35, span * 0.55] as [number, number, number],
      fov: 34,
    }),
    [span],
  );

  return (
    <Canvas
      shadows
      camera={camera}
      dpr={[1, 2]}
      style={{ height: "100%", width: "100%", touchAction: "none" }}
    >
      <color attach="background" args={["#05030f"]} />
      <hemisphereLight intensity={0.45} groundColor="#0b0620" />
      <directionalLight
        castShadow
        position={[span * 0.5, span, span * 0.35]}
        intensity={1.5}
        shadow-mapSize={[1024, 1024]}
      />
      <Stars radius={120} depth={40} count={1200} factor={3} fade speed={0.4} />

      <mesh
        receiveShadow
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.02, 0]}
        onPointerMissed={() => setHovered(null)}
      >
        <circleGeometry args={[span * 0.85, 96]} />
        <meshStandardMaterial color={surfaceColor} roughness={0.95} />
      </mesh>

      <ParcelTiles
        slug={slug}
        gridSize={gridSize}
        claimed={claimed}
        viewerId={viewerId}
        onSelect={onSelect}
        onHover={setHovered}
      />

      {hovered ? (
        <Marker
          coords={hovered}
          gridSize={gridSize}
          claimed={claimed}
          color="#ffffff"
        />
      ) : null}
      {selected ? (
        <Marker
          coords={selected}
          gridSize={gridSize}
          claimed={claimed}
          color="#fde047"
        />
      ) : null}

      <OrbitControls
        makeDefault
        enablePan
        maxPolarAngle={Math.PI / 2.2}
        minPolarAngle={0.15}
        minDistance={span * 0.35}
        maxDistance={span * 2.2}
        target={[0, 0, 0]}
      />
    </Canvas>
  );
}
