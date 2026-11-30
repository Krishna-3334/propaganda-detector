/**
 * Closing-section centrepiece: enhanced 3-D lattice of interconnected nodes with
 * multi-layered depth, glowing hubs, floating particle fields, and dynamic depth-cue lighting.
 */
import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { BUDGET } from "./capability";
import type { SceneProps } from "./SceneFrame";

const BRONZE = new THREE.Color("#BF965E");
const BRONZE_PALE = new THREE.Color("#E6CFA8");
const VIOLET = new THREE.Color("#8577D6");
const BONE = new THREE.Color("#CDC6B8");

/* ---------- deterministic RNG ------------------------------------------------ */
function makeRng(seed: number) {
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) | 0; return (s >>> 0) / 4294967296; };
}

/* ---------- build lattice ---------------------------------------------------- */
interface LatticeData {
  positions: Float32Array;
  edgePositions: Float32Array;
  edgeColors: Float32Array;
  nodeColors: Float32Array;
  hubPositions: Float32Array;
  dustPositions: Float32Array;
  count: number;
}

function buildLattice(nodeCount: number): LatticeData {
  const rng = makeRng(42);
  const positions = new Float32Array(nodeCount * 3);
  const nodeColors = new Float32Array(nodeCount * 3);
  
  // spread nodes in a deep 3D ellipsoid volume with clusters
  for (let i = 0; i < nodeCount; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    const r = 1.1 + Math.pow(rng(), 0.55) * 3.2;
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi) * 0.65;
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const c = i < nodeCount * 0.2 ? BRONZE_PALE : i < nodeCount * 0.4 ? VIOLET : BONE;
    nodeColors[i * 3] = c.r;
    nodeColors[i * 3 + 1] = c.g;
    nodeColors[i * 3 + 2] = c.b;
  }

  // Major hubs for 3D emphasis
  const hubCount = Math.max(6, Math.floor(nodeCount * 0.15));
  const hubPositions = new Float32Array(hubCount * 3);
  for (let i = 0; i < hubCount; i++) {
    hubPositions[i * 3] = positions[i * 3];
    hubPositions[i * 3 + 1] = positions[i * 3 + 1];
    hubPositions[i * 3 + 2] = positions[i * 3 + 2];
  }

  // edges: connect each node to its 2-3 nearest neighbours
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  const edgePairs: [number, number][] = [];
  const edgeSet = new Set<string>();
  for (let i = 0; i < nodeCount; i++) {
    v.set(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
    const dists: [number, number][] = [];
    for (let j = 0; j < nodeCount; j++) {
      if (j === i) continue;
      w.set(positions[j * 3], positions[j * 3 + 1], positions[j * 3 + 2]);
      dists.push([v.distanceTo(w), j]);
    }
    dists.sort((a, b) => a[0] - b[0]);
    for (let k = 0; k < Math.min(3, dists.length); k++) {
      const j = dists[k][1];
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      if (!edgeSet.has(key)) { edgeSet.add(key); edgePairs.push([i, j]); }
    }
  }

  const edgePositions = new Float32Array(edgePairs.length * 6);
  const edgeColors = new Float32Array(edgePairs.length * 6);
  edgePairs.forEach(([a, b], idx) => {
    edgePositions[idx * 6] = positions[a * 3];
    edgePositions[idx * 6 + 1] = positions[a * 3 + 1];
    edgePositions[idx * 6 + 2] = positions[a * 3 + 2];
    edgePositions[idx * 6 + 3] = positions[b * 3];
    edgePositions[idx * 6 + 4] = positions[b * 3 + 1];
    edgePositions[idx * 6 + 5] = positions[b * 3 + 2];

    const mix = BRONZE.clone().lerp(BONE, 0.4);
    edgeColors[idx * 6] = mix.r; edgeColors[idx * 6 + 1] = mix.g; edgeColors[idx * 6 + 2] = mix.b;
    edgeColors[idx * 6 + 3] = mix.r; edgeColors[idx * 6 + 4] = mix.g; edgeColors[idx * 6 + 5] = mix.b;
  });

  // ambient 3D floating dust
  const dustCount = nodeCount * 4;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    const r = 2.0 + rng() * 3.5;
    dustPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    dustPositions[i * 3 + 1] = r * Math.cos(phi) * 0.8;
    dustPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }

  return { positions, edgePositions, edgeColors, nodeColors, hubPositions, dustPositions, count: nodeCount };
}

/* ---------- inner scene ------------------------------------------------------ */

function Lattice({ tier, pointer }: Pick<SceneProps, "tier" | "pointer">) {
  const budget = BUDGET[tier];
  const animate = tier !== "still";
  const root = useRef<THREE.Group>(null);
  const dustRef = useRef<THREE.Points>(null);

  const data = useMemo(() => buildLattice(budget.latticeNodes), [budget.latticeNodes]);

  const edgeGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(data.edgePositions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(data.edgeColors, 3));
    return geo;
  }, [data]);

  const nodeGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(data.positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(data.nodeColors, 3));
    return geo;
  }, [data]);

  const hubGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(data.hubPositions, 3));
    return geo;
  }, [data]);

  const dustGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(data.dustPositions, 3));
    return geo;
  }, [data]);

  useEffect(() => () => { edgeGeo.dispose(); nodeGeo.dispose(); hubGeo.dispose(); dustGeo.dispose(); }, [edgeGeo, nodeGeo, hubGeo, dustGeo]);

  useFrame((_, dt) => {
    if (!animate || !root.current) return;
    const d = Math.min(dt, 0.05);
    const p = pointer.current;
    root.current.rotation.y += d * 0.045;
    root.current.rotation.x = THREE.MathUtils.damp(root.current.rotation.x, p.y * 0.28, 2.5, d);
    root.current.rotation.z = THREE.MathUtils.damp(root.current.rotation.z, -p.x * 0.18, 2.5, d);

    if (dustRef.current) {
      dustRef.current.rotation.y -= d * 0.02;
    }
  });

  return (
    <>
      <ambientLight intensity={0.45} color="#8fa0c8" />
      <directionalLight position={[6, 4, 6]} intensity={3.8} color="#E6CFA8" />
      <directionalLight position={[-6, -3, -5]} intensity={2.6} color="#8577D6" />
      <pointLight position={[0, 0, 5]} intensity={8} color="#BF965E" decay={2} distance={12} />
      <group ref={root}>
        <lineSegments geometry={edgeGeo}>
          <lineBasicMaterial vertexColors transparent opacity={0.3} depthWrite={false} />
        </lineSegments>
        <points geometry={nodeGeo}>
          <pointsMaterial size={0.08} sizeAttenuation vertexColors transparent opacity={0.92} depthWrite={false} />
        </points>
        {/* Highlighted major 3D hubs */}
        <points geometry={hubGeo}>
          <pointsMaterial size={0.18} sizeAttenuation color="#E6CFA8" transparent opacity={0.85} depthWrite={false} />
        </points>
        <points ref={dustRef} geometry={dustGeo}>
          <pointsMaterial size={0.022} sizeAttenuation color="#CDC6B8" transparent opacity={0.45} depthWrite={false} />
        </points>
      </group>
    </>
  );
}

/* ---------- exported canvas wrapper ------------------------------------------ */

export default function LatticeScene({ tier, active, onReady, pointer }: SceneProps) {
  const [dpr, setDpr] = useState<number | [number, number]>(BUDGET[tier].dpr);
  return (
    <Canvas dpr={dpr} frameloop={tier === "still" ? "demand" : active ? "always" : "never"} camera={{ position: [0, 0, 7.8], fov: 36 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }} onCreated={() => requestAnimationFrame(onReady)} style={{ pointerEvents: "none" }}>
      <PerformanceMonitor onDecline={() => setDpr(1)} />
      <Lattice tier={tier} pointer={pointer} />
    </Canvas>
  );
}
