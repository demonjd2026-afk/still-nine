import { MeshReflectorMaterial } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { LETTERS } from './letters.ts';

const COLS = 11;
const ROWS = 4;
const W = 1.05;
const H = 1.2;
const GAP_X = 1.62;
const GAP_Y = 1.72;
const WALL_W = COLS * GAP_X + 1;
const WALL_H = ROWS * GAP_Y + 0.6;

const AMBER = new THREE.Color('#ff9a1f').multiplyScalar(1.15);
const CLEAR = new THREE.Color('#d9f7ee').multiplyScalar(1.02);

function arch(inset: number) {
  const w = W / 2 - inset;
  const s = new THREE.Shape();
  s.moveTo(-w, -H / 2 + inset);
  s.lineTo(w, -H / 2 + inset);
  s.lineTo(w, H / 2 - W / 2);
  s.absarc(0, H / 2 - W / 2, w, 0, Math.PI, false);
  s.lineTo(-w, -H / 2 + inset);
  return s;
}

const spots = Array.from({ length: COLS * ROWS }, (_, i) => ({
  x: ((i % COLS) - (COLS - 1) / 2) * GAP_X,
  y: Math.floor(i / COLS) * GAP_Y + 1.15,
  // When this window catches up, as a share of the story.
  turn: 0.08 + (((i * 37) % 44) / 44) * 0.8,
}));

/** Rows of windows. Each is amber until enough of the story has been told, then clear. */
function Windows({ share }: { share: RefObject<number> }) {
  const glass = useRef<THREE.InstancedMesh>(null);
  const frames = useRef<THREE.InstancedMesh>(null);
  const bars = useRef<THREE.InstancedMesh>(null);
  const [pane, frame, bar] = useMemo(() => {
    const ring = arch(-0.09);
    ring.holes.push(arch(0.02) as unknown as THREE.Path);
    return [new THREE.ShapeGeometry(arch(0), 12), new THREE.ExtrudeGeometry(ring, { depth: 0.16, bevelEnabled: false, curveSegments: 12 }), new THREE.BoxGeometry(0.05, H - 0.05, 0.06)];
  }, []);
  const lit = useMemo(() => spots.map(() => 0), []);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    spots.forEach((s, i) => {
      glass.current!.setMatrixAt(i, m.makeTranslation(s.x, s.y, 0.02));
      frames.current!.setMatrixAt(i, m.makeTranslation(s.x, s.y, 0));
      bars.current!.setMatrixAt(i, m.makeTranslation(s.x, s.y, 0.08));
      glass.current!.setColorAt(i, AMBER);
    });
  }, []);
  const c = useMemo(() => new THREE.Color(), []);
  useFrame((state, dt) => {
    spots.forEach((s, i) => {
      const goal = share.current > s.turn ? 1 : 0;
      lit[i] = THREE.MathUtils.damp(lit[i]!, goal, 3.5, dt);
      const flicker = 1 + Math.sin(state.clock.elapsedTime * 1.3 + i * 2.1) * 0.05;
      glass.current!.setColorAt(i, c.copy(AMBER).lerp(CLEAR, lit[i]!).multiplyScalar(flicker));
    });
    glass.current!.instanceColor!.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={glass} args={[pane, undefined, spots.length]}>
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={frames} args={[frame, undefined, spots.length]}>
        <meshStandardMaterial color="#7c2f35" roughness={0.55} />
      </instancedMesh>
      <instancedMesh ref={bars} args={[bar, undefined, spots.length]}>
        <meshStandardMaterial color="#6b272d" roughness={0.6} />
      </instancedMesh>
    </>
  );
}

function word({ d, width }: { d: string; width: number }, size: number) {
  const shapes = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}"/></svg>`).paths.flatMap((p) => p.toShapes());
  const g = new THREE.ExtrudeGeometry(shapes, { depth: 90, bevelEnabled: true, bevelSize: 6, bevelThickness: 8, bevelSegments: 2, curveSegments: 8 });
  g.translate(-width / 2, 0, 0);
  g.scale(size / 1000, size / 1000, size / 1000);
  return g;
}

/** The lit sign on the roof: the plan as it is now. */
function Sign() {
  const [time, place] = useMemo(() => [word(LETTERS.time, 3.9), word(LETTERS.place, 1.75)], []);
  return (
    <group position={[0, WALL_H + 0.75, -0.6]}>
      <mesh geometry={time} position={[-3, 0, 0]}>
        <meshStandardMaterial color="#fff6dc" emissive="#ffe9ae" emissiveIntensity={1.15} toneMapped={false} />
      </mesh>
      <mesh geometry={place} position={[3.9, 0, 0]}>
        <meshStandardMaterial color="#e9fff6" emissive="#a6ecd6" emissiveIntensity={1.05} toneMapped={false} />
      </mesh>
      {[-5.6, -3, -0.4, 1.6, 3.9, 6.2].map((x) => (
        <mesh key={x} position={[x, -0.4, -0.1]}>
          <boxGeometry args={[0.08, 0.9, 0.08]} />
          <meshStandardMaterial color="#33434f" />
        </mesh>
      ))}
      <mesh position={[0.3, -0.12, -0.1]}>
        <boxGeometry args={[13.4, 0.1, 0.1]} />
        <meshStandardMaterial color="#33434f" />
      </mesh>
      <pointLight position={[-3, 1.4, 3]} color="#ffdf9a" intensity={40} distance={14} />
      <pointLight position={[4, 1, 3]} color="#a6ecd6" intensity={26} distance={12} />
    </group>
  );
}

/** People crossing the wet yard towards the door. */
function Walkers() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const crowd = useMemo(() => Array.from({ length: 14 }, (_, i) => ({ side: i % 2 ? 1 : -1, at: (i * 0.37) % 1, z: 2.4 + ((i * 1.7) % 4), pace: 0.022 + (i % 5) * 0.004 })), []);
  const m = useMemo(() => new THREE.Matrix4(), []);
  useFrame((_, dt) => {
    crowd.forEach((p, i) => {
      p.at = (p.at + dt * p.pace) % 1;
      const x = p.side * (12 - p.at * 11.6);
      ref.current!.setMatrixAt(i, m.makeTranslation(x, 0.34 + Math.abs(Math.sin(p.at * 90)) * 0.03, p.z * (1 - p.at * 0.75)));
    });
    ref.current!.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, crowd.length]}>
      <capsuleGeometry args={[0.13, 0.42, 4, 10]} />
      <meshStandardMaterial color="#1c2b40" roughness={0.8} />
    </instancedMesh>
  );
}

function Rig({ share, calm }: { share: RefObject<number>; calm: boolean }) {
  const pointer = useRef({ x: 0, y: 0 });
  const { camera, size } = useThree();
  const sun = useRef<THREE.DirectionalLight>(null);
  useEffect(() => {
    const move = (e: PointerEvent) => (pointer.current = { x: (e.clientX / innerWidth) * 2 - 1, y: (e.clientY / innerHeight) * 2 - 1 });
    addEventListener('pointermove', move, { passive: true });
    return () => removeEventListener('pointermove', move);
  }, []);
  useFrame((state, dt) => {
    const t = calm ? 0 : state.clock.elapsedTime;
    const narrow = size.width / size.height;
    const wide = narrow >= 1.3;
    const far = narrow < 0.8 ? 41 : wide ? 30 : 34;
    // On wide screens the building stands to the right, which leaves the words a quiet sky.
    const aside = wide ? -5.4 : 0;
    const x = aside * 0.4 + (calm ? 0 : pointer.current.x * 2.6) + Math.sin(t * 0.13) * 1.1;
    camera.position.x = THREE.MathUtils.damp(camera.position.x, x, 2.2, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, 4.2 - (calm ? 0 : pointer.current.y * 0.8), 2.2, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, far - share.current * 1.2, 1.6, dt);
    camera.lookAt(aside, wide ? 4.3 : 5.2, 0);
    sun.current!.intensity = THREE.MathUtils.damp(sun.current!.intensity, 0.7 + share.current * 2.4, 2, dt);
  });
  return <directionalLight ref={sun} position={[9, 12, 14]} intensity={0.7} color="#ffe6c4" />;
}

export default function Campus({ share, active, calm }: { share: RefObject<number>; active: boolean; calm: boolean }) {
  return (
    <Canvas className="campus" dpr={[1, 1.75]} camera={{ fov: 34, position: [0, 4.2, 26] }} frameloop={active ? 'always' : 'never'} gl={{ alpha: true, antialias: true }} aria-hidden="true">
      <hemisphereLight args={['#9fc0e6', '#40503c', 0.9]} />
      <Rig share={share} calm={calm} />
      <mesh position={[0, WALL_H / 2, -1.6]}>
        <boxGeometry args={[WALL_W, WALL_H, 3.2]} />
        <meshStandardMaterial color="#a9bfa2" roughness={0.92} />
      </mesh>
      {Array.from({ length: ROWS + 1 }, (_, i) => (
        <mesh key={i} position={[0, i * GAP_Y + 0.28, 0.12]}>
          <boxGeometry args={[WALL_W + 0.3, 0.13, 0.5]} />
          <meshStandardMaterial color="#8ba085" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, WALL_H + 0.15, -1.4]}>
        <boxGeometry args={[WALL_W + 0.7, 0.4, 3.9]} />
        <meshStandardMaterial color="#8ba085" roughness={0.9} />
      </mesh>
      <Windows share={share} />
      <Sign />
      <Walkers />
      {[-13.2, -11.6, 11.8, 13.6].map((x, i) => (
        <group key={x} position={[x, 0, 1.5 + (i % 2)]}>
          <mesh position={[0, 1.1, 0]}>
            <cylinderGeometry args={[0.12, 0.2, 2.2, 7]} />
            <meshStandardMaterial color="#4b3b31" />
          </mesh>
          {[[0, 3, 0, 1.5], [0.8, 2.4, 0.3, 1], [-0.8, 2.6, -0.2, 1.1]].map(([a, b, c, r], k) => (
            <mesh key={k} position={[a!, b!, c!]}>
              <icosahedronGeometry args={[r!, 1]} />
              <meshStandardMaterial color="#2f5546" flatShading roughness={1} />
            </mesh>
          ))}
        </group>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 8]}>
        <planeGeometry args={[80, 34]} />
        <MeshReflectorMaterial resolution={512} mixBlur={1.2} mixStrength={2.2} blur={[260, 60]} roughness={0.85} depthScale={0.6} minDepthThreshold={0.3} maxDepthThreshold={1.3} color="#24384a" metalness={0.35} mirror={0.55} />
      </mesh>
    </Canvas>
  );
}
