/**
 * Hero centrepiece: a slowly rotating intelligence globe with enhanced 3D depth, specular highlights,
 * volumetric atmosphere glow, dynamic floating telemetry nodes, and responsive lighting.
 */
import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { BUDGET } from "./capability";
import type { SceneProps } from "./SceneFrame";

const R = 2;
const BRONZE = new THREE.Color("#BF965E");
const BRONZE_PALE = new THREE.Color("#E6CFA8");
const VIOLET = new THREE.Color("#8577D6");
const BONE = new THREE.Color("#CDC6B8");

// [latitude, longitude] of major cities. The first ten are drawn as hubs.
const CITIES: [number, number][] = [
  [40.7, -74.0], [51.5, -0.1], [28.6, 77.2], [39.9, 116.4], [35.7, 139.7], [-23.5, -46.6], [6.5, 3.4], [55.8, 37.6], [1.35, 103.8], [25.2, 55.3],
  [34.1, -118.2], [41.9, -87.6], [29.8, -95.4], [25.8, -80.2], [47.6, -122.3], [37.8, -122.4], [43.7, -79.4], [45.5, -73.6], [49.3, -123.1], [19.4, -99.1],
  [4.7, -74.1], [-12.0, -77.0], [-33.4, -70.7], [-34.6, -58.4], [-22.9, -43.2], [10.5, -66.9], [48.9, 2.4], [52.5, 13.4], [40.4, -3.7], [41.9, 12.5],
  [52.4, 4.9], [59.3, 18.1], [50.5, 30.5], [41.0, 29.0], [38.0, 23.7], [52.2, 21.0], [48.2, 16.4], [30.0, 31.2], [-1.3, 36.8], [-26.2, 28.0],
  [-33.9, 18.4], [9.0, 38.7], [33.6, -7.6], [14.7, -17.4], [5.6, -0.2], [24.7, 46.7], [35.7, 51.4], [33.3, 44.4], [31.8, 35.2], [19.1, 72.9],
  [13.0, 77.6], [22.6, 88.4], [24.9, 67.0], [23.8, 90.4], [13.8, 100.5], [-6.2, 106.8], [14.6, 121.0], [21.0, 105.8], [31.2, 121.5], [22.3, 114.2],
  [37.6, 127.0], [34.7, 135.5], [-33.9, 151.2], [-37.8, 145.0], [-36.8, 174.8], [43.2, 76.9], [41.3, 69.2], [64.1, -21.9], [21.3, -157.9], [61.2, -149.9],
];
const HUBS = 10;

function onSphere(lat: number, lon: number, r = R): THREE.Vector3 {
  const phi = THREE.MathUtils.degToRad(90 - lat), theta = THREE.MathUtils.degToRad(lon + 180);
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
}

/** Point at parameter t on a raised great-circle path between two surface points. */
function arcPoint(a: THREE.Vector3, b: THREE.Vector3, t: number, lift: number, out: THREE.Vector3): THREE.Vector3 {
  return out.copy(a).lerp(b, t).normalize().multiplyScalar(R * (1 + lift * Math.sin(Math.PI * t)));
}

const ARC_VERT = /* glsl */ `
  attribute float aT; attribute float aSeed; attribute vec3 aColor;
  varying float vT; varying float vSeed; varying vec3 vColor; varying float vFacing;
  void main() {
    vT = aT; vSeed = aSeed; vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    // fade pathways on the far side of the globe
    vFacing = dot(normalize(normalMatrix * normalize(position)), vec3(0.0, 0.0, 1.0));
    gl_Position = projectionMatrix * mv;
  }`;
const ARC_FRAG = /* glsl */ `
  uniform float uTime; uniform float uFlow;
  varying float vT; varying float vSeed; varying vec3 vColor; varying float vFacing;
  void main() {
    float head = fract(uTime * 0.14 + vSeed);
    float d = vT - head; d = d < 0.0 ? d + 1.0 : d;
    float pulse = smoothstep(0.24, 0.0, d) * uFlow;       // glowing head with tail
    float ends = smoothstep(0.0, 0.08, vT) * smoothstep(1.0, 0.92, vT);
    float alpha = (0.22 + 0.85 * pulse) * ends * smoothstep(-0.25, 0.4, vFacing);
    gl_FragColor = vec4(vColor + pulse * 0.45, alpha);
  }`;

const ATMO_VERT = /* glsl */ `
  varying vec3 vNormal; varying vec3 vView;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
const ATMO_FRAG = /* glsl */ `
  uniform vec3 uWarm; uniform vec3 uCool;
  varying vec3 vNormal; varying vec3 vView;
  void main() {
    float rim = pow(1.0 - abs(dot(vNormal, vView)), 2.2);
    float side = clamp(dot(vNormal, normalize(vec3(0.7, 0.5, 0.2))) * 0.5 + 0.5, 0.0, 1.0);
    gl_FragColor = vec4(mix(uCool, uWarm, side), rim * 0.68);
  }`;

function Globe({ tier, pointer, progress }: Pick<SceneProps, "tier" | "pointer" | "progress">) {
  const budget = BUDGET[tier];
  const animate = tier !== "still";
  const root = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const rings = useRef<THREE.Group>(null);
  const dust = useRef<THREE.Points>(null);
  const cursorLight = useRef<THREE.PointLight>(null);
  const packets = useRef<THREE.InstancedMesh>(null);
  const { camera } = useThree();

  const built = useMemo(() => {
    const pts = CITIES.map(([la, lo]) => onSphere(la, lo));
    const links = new Map<string, [number, number, boolean]>();
    const add = (i: number, j: number, hub: boolean) => { const k = i < j ? `${i}-${j}` : `${j}-${i}`; if (i !== j && !links.has(k)) links.set(k, [i, j, hub]); };
    pts.forEach((p, i) => {
      const near = pts.map((q, j) => [p.distanceTo(q), j] as const).sort((a, b) => a[0] - b[0]);
      add(i, near[1][1], false); add(i, near[2][1], false);
      if (i < HUBS) near.filter(([, j]) => j < HUBS && j !== i).slice(0, 3).forEach(([, j]) => add(i, j, true));
    });
    const arcs = [...links.values()].map(([i, j, hub], n) => ({ a: pts[i], b: pts[j], hub, lift: 0.05 + 0.28 * (pts[i].angleTo(pts[j]) / Math.PI), seed: (n * 0.6180339) % 1 }));

    const S = budget.arcSamples, pos: number[] = [], ts: number[] = [], seeds: number[] = [], cols: number[] = [];
    const v0 = new THREE.Vector3(), v1 = new THREE.Vector3();
    for (const arc of arcs) {
      const c = arc.hub ? BRONZE : BONE;
      for (let s = 0; s < S; s++) {
        arcPoint(arc.a, arc.b, s / S, arc.lift, v0); arcPoint(arc.a, arc.b, (s + 1) / S, arc.lift, v1);
        pos.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z); ts.push(s / S, (s + 1) / S); seeds.push(arc.seed, arc.seed); cols.push(c.r, c.g, c.b, c.r, c.g, c.b);
      }
    }
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    arcGeo.setAttribute("aT", new THREE.Float32BufferAttribute(ts, 1));
    arcGeo.setAttribute("aSeed", new THREE.Float32BufferAttribute(seeds, 1));
    arcGeo.setAttribute("aColor", new THREE.Float32BufferAttribute(cols, 3));

    // graticule: parallels and meridians as line batch
    const g: number[] = [];
    const ring = (fn: (t: number) => THREE.Vector3) => { for (let s = 0; s < 72; s++) { const a = fn(s / 72), b = fn((s + 1) / 72); g.push(a.x, a.y, a.z, b.x, b.y, b.z); } };
    for (let lat = -60; lat <= 60; lat += 30) ring((t) => onSphere(lat, t * 360 - 180, R * 1.002));
    for (let lon = -180; lon < 180; lon += 30) ring((t) => onSphere(t * 180 - 90, lon, R * 1.002));
    const gratGeo = new THREE.BufferGeometry();
    gratGeo.setAttribute("position", new THREE.Float32BufferAttribute(g, 3));

    // outer orbital coordinate rings
    const orb: number[] = [];
    for (let s = 0; s < 90; s++) {
      const a = (s / 90) * Math.PI * 2, b = ((s + 1) / 90) * Math.PI * 2;
      orb.push(Math.cos(a) * (R * 1.35), 0, Math.sin(a) * (R * 1.35), Math.cos(b) * (R * 1.35), 0, Math.sin(b) * (R * 1.35));
    }
    const orbGeo = new THREE.BufferGeometry();
    orbGeo.setAttribute("position", new THREE.Float32BufferAttribute(orb, 3));

    // volumetric particle cloud
    let seed = 7;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    const dustPos = new Float32Array(budget.particles * 3);
    for (let i = 0; i < budget.particles; i++) {
      const r = 2.4 + Math.pow(rnd(), 1.5) * 3.6, th = rnd() * Math.PI * 2, ph = Math.acos(2 * rnd() - 1);
      dustPos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.72, r * Math.sin(ph) * Math.sin(th)], i * 3);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    const hubArcs = arcs.filter((a) => a.hub);
    return { pts, arcs, hubArcs, arcGeo, gratGeo, orbGeo, dustGeo };
  }, [budget]);

  const arcMat = useMemo(() => new THREE.ShaderMaterial({ vertexShader: ARC_VERT, fragmentShader: ARC_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uFlow: { value: animate ? 1 : 0 } } }), [animate]);
  const atmoMat = useMemo(() => new THREE.ShaderMaterial({ vertexShader: ATMO_VERT, fragmentShader: ATMO_FRAG, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    uniforms: { uWarm: { value: BRONZE.clone() }, uCool: { value: VIOLET.clone() } } }), []);

  useEffect(() => () => { built.arcGeo.dispose(); built.gratGeo.dispose(); built.orbGeo.dispose(); built.dustGeo.dispose(); }, [built]);
  useEffect(() => () => { arcMat.dispose(); atmoMat.dispose(); }, [arcMat, atmoMat]);

  const nodes = useRef<THREE.InstancedMesh>(null);
  const halos = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 0, 1), s = new THREE.Vector3();
    built.pts.forEach((p, i) => {
      const k = i < HUBS ? 2.1 : 1.1;
      nodes.current?.setMatrixAt(i, m.compose(p.clone().multiplyScalar(1.004), q, s.set(k, k, k)));
      nodes.current?.setColorAt(i, i < HUBS ? BRONZE_PALE : BONE);
      if (i < HUBS) halos.current?.setMatrixAt(i, m.compose(p.clone().multiplyScalar(1.007), q.setFromUnitVectors(up, p.clone().normalize()), s.set(1.2, 1.2, 1.2)));
    });
    if (nodes.current) { nodes.current.instanceMatrix.needsUpdate = true; if (nodes.current.instanceColor) nodes.current.instanceColor.needsUpdate = true; }
    if (halos.current) halos.current.instanceMatrix.needsUpdate = true;
  }, [built]);

  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), v: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(1, 1, 1) }), []);
  useFrame((state, dt) => {
    const d = Math.min(dt, 0.05);
    const t = state.clock.elapsedTime;
    const p = pointer.current, sc = progress?.current ?? 0;
    if (animate) {
      arcMat.uniforms.uTime.value = t;
      if (spin.current) spin.current.rotation.y += d * 0.052;
      if (rings.current) {
        rings.current.rotation.z += d * 0.02;
        rings.current.rotation.x += d * 0.015;
      }
      if (dust.current) dust.current.rotation.y -= d * 0.015;
      if (root.current) {
        root.current.rotation.x = THREE.MathUtils.damp(root.current.rotation.x, 0.35 - p.y * 0.28, 2.5, d);
        root.current.rotation.z = THREE.MathUtils.damp(root.current.rotation.z, -0.14 - p.x * 0.12, 2.5, d);
        root.current.rotation.y = THREE.MathUtils.damp(root.current.rotation.y, p.x * 0.45, 2.5, d);
        root.current.position.y = sc * 1.15;
        root.current.position.z = -sc * 2.3;
        root.current.rotation.y += sc * 0.025;
      }
      camera.position.x = THREE.MathUtils.damp(camera.position.x, -p.x * 0.65, 2.0, d);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, -p.y * 0.45, 2.0, d);
      camera.lookAt(0, 0, 0);
      cursorLight.current?.position.set(p.x * 5.2, p.y * 3.8, 4.4);
      if (packets.current) {
        for (let i = 0; i < budget.packets; i++) {
          const arc = built.hubArcs[i % built.hubArcs.length];
          const u = (t * 0.14 + arc.seed) % 1;
          arcPoint(arc.a, arc.b, u, arc.lift, tmp.v);
          packets.current.setMatrixAt(i, tmp.m.compose(tmp.v, tmp.q, tmp.s));
        }
        packets.current.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <>
      <ambientLight intensity={0.4} color="#8fa0c8" />
      <directionalLight position={[6, 4.2, 5]} intensity={4.2} color="#E6CFA8" />
      <directionalLight position={[-6, -3.2, -2]} intensity={3.2} color="#8577D6" />
      <directionalLight position={[0, 6, -6]} intensity={1.8} color="#3d5a92" />
      <pointLight ref={cursorLight} position={[0, 0, 4.2]} intensity={animate ? 22 : 0} distance={11} decay={2} color="#E6CFA8" />
      <group ref={root} rotation={[0.32, 0, -0.12]}>
        <group ref={spin} rotation={[0, -1.9, 0]}>
          {/* Main sphere with high metallic/roughness 3D contrast */}
          <mesh>
            <sphereGeometry args={[R, budget.sphereSegments, budget.sphereSegments]} />
            <meshStandardMaterial color="#0b0f16" metalness={0.94} roughness={0.36} />
          </mesh>
          <lineSegments geometry={built.gratGeo}><lineBasicMaterial color="#CDC6B8" transparent opacity={0.11} depthWrite={false} /></lineSegments>
          <lineSegments geometry={built.arcGeo} material={arcMat} />
          <instancedMesh ref={nodes} args={[undefined, undefined, CITIES.length]}>
            <sphereGeometry args={[0.018, 12, 12]} />
            <meshBasicMaterial toneMapped={false} />
          </instancedMesh>
          <instancedMesh ref={halos} args={[undefined, undefined, HUBS]}>
            <ringGeometry args={[0.055, 0.068, 48]} />
            <meshBasicMaterial color="#BF965E" transparent opacity={0.7} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
          </instancedMesh>
          {budget.packets > 0 && (
            <instancedMesh ref={packets} args={[undefined, undefined, budget.packets]}>
              <sphereGeometry args={[0.014, 10, 10]} />
              <meshBasicMaterial color="#F3EEE4" toneMapped={false} />
            </instancedMesh>
          )}
        </group>
        {/* Orbital 3D gyro ring */}
        <group ref={rings} rotation={[0.4, 0.6, 0.1]}>
          <lineSegments geometry={built.orbGeo}>
            <lineBasicMaterial color="#BF965E" transparent opacity={0.28} depthWrite={false} />
          </lineSegments>
        </group>
        <mesh scale={1.18} material={atmoMat}><sphereGeometry args={[R, 48, 48]} /></mesh>
        <points ref={dust} geometry={built.dustGeo}>
          <pointsMaterial size={0.024} sizeAttenuation color="#CDC6B8" transparent opacity={0.65} depthWrite={false} />
        </points>
      </group>
    </>
  );
}

export default function GlobeScene({ tier, active, onReady, pointer, progress }: SceneProps) {
  const [dpr, setDpr] = useState<number | [number, number]>(BUDGET[tier].dpr);
  return (
    <Canvas dpr={dpr} frameloop={tier === "still" ? "demand" : active ? "always" : "never"} camera={{ position: [0, 0, 7.2], fov: 36 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }} onCreated={() => requestAnimationFrame(onReady)} style={{ pointerEvents: "none" }}>
      <PerformanceMonitor onDecline={() => setDpr(1)} />
      <Globe tier={tier} pointer={pointer} progress={progress} />
    </Canvas>
  );
}
