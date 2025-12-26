import React, { useRef, useState, useMemo } from 'react';
import { Canvas, useFrame, ThreeElements } from '@react-three/fiber';
import { View, PerspectiveCamera } from '@react-three/drei';
import { EffectComposer, Bloom, ChromaticAberration, Vignette, Scanline } from '@react-three/postprocessing';
import * as THREE from 'three';
import { PlayerAction, GameState, Lane, ObstacleData } from '../types';
import { CyberEnvironment } from './CyberEnvironment';

declare global {
  namespace JSX {
    interface IntrinsicElements extends ThreeElements { }
  }
}

interface GameSceneProps {
  playerIndex: number;
  action: PlayerAction;
  targetLane: Lane;
  // P2
  startMultiplayer?: boolean;
  p2Action?: PlayerAction;
  p2Lane?: Lane;

  gameState: GameState;
  onCrash: (playerIdx: number) => void;
}

const LANE_WIDTH = 4.0;
const OBSTACLE_SPEED = 40; // Slightly faster for thrill
const SPAWN_INTERVAL = 800;

// --- Components ---

const PlayerAvatar: React.FC<{ action: PlayerAction, lane: Lane, playerIndex: number, isHit: boolean, colorOverride?: string, baseX?: number }> = ({ action, lane, playerIndex, isHit, colorOverride, baseX = 0 }) => {
  const group = useRef<THREE.Group>(null);
  const leftArm = useRef<THREE.Group>(null);
  const rightArm = useRef<THREE.Group>(null);
  const leftLeg = useRef<THREE.Group>(null);
  const rightLeg = useRef<THREE.Group>(null);

  // Cyber Colors
  const defaultColor = "#00f3ff";
  const p2Color = "#aa00ff";
  const activeColor = colorOverride || (playerIndex === 1 ? p2Color : defaultColor);

  const mainColor = isHit ? "#ff0055" : activeColor;
  const coreColor = "#ffffff";

  useFrame((state) => {
    if (!group.current) return;
    const t = state.clock.elapsedTime;
    const runSpeed = 20;
    const targetX = baseX + (lane * LANE_WIDTH); // Apply Base Offset

    // Procedural Animation Logic
    const sinVal = Math.sin(t * runSpeed + playerIndex); // Offset phase for variety
    const limbAmp = 0.8;
    let lArmRot = sinVal * limbAmp;
    let rArmRot = -sinVal * limbAmp;
    let lLegRot = -sinVal * limbAmp;
    let rLegRot = sinVal * limbAmp;

    let targetY = 1.0;
    let bodyRotX = 0;

    if (action === PlayerAction.JUMP) { targetY = 4.0; lArmRot = 2.5; rArmRot = 2.5; lLegRot = 0.2; rLegRot = -0.2; }
    else if (action === PlayerAction.DUCK) { targetY = 0.5; bodyRotX = -0.5; lLegRot = 1.0; rLegRot = 1.0; }
    else if (action === PlayerAction.RAISE_HANDS) { lArmRot = Math.PI; rArmRot = Math.PI; }
    else if (action === PlayerAction.PUNCH_L) { lArmRot = 2.5; rArmRot = -0.5; }
    else if (action === PlayerAction.PUNCH_R) { lArmRot = -0.5; rArmRot = 2.5; }

    // Smooth Interpolation
    group.current.position.x = THREE.MathUtils.lerp(group.current.position.x, targetX, 0.2);
    group.current.position.y = THREE.MathUtils.lerp(group.current.position.y, targetY, 0.2);
    group.current.rotation.x = THREE.MathUtils.lerp(group.current.rotation.x, bodyRotX, 0.2);
    group.current.rotation.z = (group.current.position.x - targetX) * -0.05; // Bank turn

    // Limb update
    if (leftArm.current) leftArm.current.rotation.x = THREE.MathUtils.lerp(leftArm.current.rotation.x, lArmRot, 0.3);
    if (rightArm.current) rightArm.current.rotation.x = THREE.MathUtils.lerp(rightArm.current.rotation.x, rArmRot, 0.3);
    if (leftLeg.current) leftLeg.current.rotation.x = THREE.MathUtils.lerp(leftLeg.current.rotation.x, lLegRot, 0.3);
    if (rightLeg.current) rightLeg.current.rotation.x = THREE.MathUtils.lerp(rightLeg.current.rotation.x, rLegRot, 0.3);
  });

  const neonMat = <meshStandardMaterial color={mainColor} emissive={mainColor} emissiveIntensity={2.0} toneMapped={false} roughness={0.2} />;
  const jointMat = <meshStandardMaterial color="#111" roughness={0.5} />;

  return (
    <group ref={group} position={[baseX, 0, 0]}>
      <mesh position={[0, 1.8, 0]}>
        <capsuleGeometry args={[0.35, 0.8, 4, 8]} />
        {neonMat}
      </mesh>
      <mesh position={[0, 2.6, 0]}>
        <sphereGeometry args={[0.25, 16, 16]} />
        <meshStandardMaterial color={coreColor} emissive={coreColor} emissiveIntensity={1.5} toneMapped={false} />
      </mesh>

      <group ref={leftArm} position={[-0.45, 2.2, 0]}>
        <mesh position={[0, -0.4, 0]}>
          <capsuleGeometry args={[0.12, 0.7, 4, 8]} />
          {neonMat}
        </mesh>
      </group>
      <group ref={rightArm} position={[0.45, 2.2, 0]}>
        <mesh position={[0, -0.4, 0]}>
          <capsuleGeometry args={[0.12, 0.7, 4, 8]} />
          {neonMat}
        </mesh>
      </group>

      <group ref={leftLeg} position={[-0.2, 1.3, 0]}>
        <mesh position={[0, -0.6, 0]}>
          <capsuleGeometry args={[0.15, 1.0, 4, 8]} />
          {jointMat}
        </mesh>
      </group>
      <group ref={rightLeg} position={[0.2, 1.3, 0]}>
        <mesh position={[0, -0.6, 0]}>
          <capsuleGeometry args={[0.15, 1.0, 4, 8]} />
          {jointMat}
        </mesh>
      </group>

      <pointLight color={mainColor} distance={5} decay={2} intensity={2} />
    </group>
  );
};

const Obstacle: React.FC<{ data: ObstacleData }> = ({ data }) => {
  // Styles based on type
  const isDuck = data.type === 'duck';
  const color = data.type === 'jump' ? '#ff0055' : isDuck ? '#ffff00' : '#00ff00';

  // Firewall / Glitch aesthetic
  return (
    <group position={[data.lane * LANE_WIDTH, isDuck ? 3.5 : 1.0, data.z]}>
      {/* Main Block */}
      <mesh>
        <boxGeometry args={[LANE_WIDTH * 0.9, isDuck ? 2.5 : 2.0, 0.5]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={2}
          transparent
          opacity={0.8}
          toneMapped={false}
        />
      </mesh>

      {/* Wireframe Outline */}
      <mesh>
        <boxGeometry args={[LANE_WIDTH * 0.92, isDuck ? 2.55 : 2.05, 0.55]} />
        <meshBasicMaterial color="#ffffff" wireframe />
      </mesh>

      {/* Inner Pulses (for depth) */}
      <pointLight color={color} intensity={5} distance={6} decay={2} />
    </group>
  );
};

// --- Game Logic & Simulation ---

const GameSimulation: React.FC<{
  isPlaying: boolean;
  p1Action: PlayerAction;
  p1Lane: Lane;
  p2Action: PlayerAction;
  p2Lane: Lane;
  onCrash: (idx: number) => void;
  // Offsets for physics
  p1Offset: number;
  p2Offset: number;
  children: (obstacles: ObstacleData[], p1Hit: boolean, p2Hit: boolean) => React.ReactNode;
}> = ({ isPlaying, p1Action, p1Lane, p2Action, p2Lane, onCrash, p1Offset, p2Offset, children }) => {
  const [obstacles, setObstacles] = useState<ObstacleData[]>([]);
  const [p1Hit, setP1Hit] = useState(false);
  const [p2Hit, setP2Hit] = useState(false);

  const lastSpawn = useRef(0);

  useFrame((state, delta) => {
    if (!isPlaying) return;
    const time = state.clock.getElapsedTime() * 1000;

    if (time - lastSpawn.current > SPAWN_INTERVAL) {
      const types: any[] = ['jump', 'duck', 'punch'];
      const lane = (Math.floor(Math.random() * 3) - 1) as Lane;

      // In Multiplayer, we might want obstacles to span wider or be targeted?
      // For now, spawn standard.

      setObstacles(prev => [...prev, {
        id: Math.random().toString(),
        z: -180,
        lane: lane,
        type: types[Math.floor(Math.random() * types.length)]
      }]);
      lastSpawn.current = time;
    }

    setObstacles(prev => {
      let next = prev.map(o => ({ ...o, z: o.z + OBSTACLE_SPEED * delta }));

      // Check collision with OFFSET logic
      const checkCollision = (obs: ObstacleData, lane: Lane) => {
        if (obs.z > 2.8 && obs.z < 7.2) {
          return (obs.lane === lane);
        }
        return false;
      };

      let c1 = false;
      let c2 = false;

      next.forEach(o => {
        if (checkCollision(o, p1Lane) && !avoidType(o, p1Action)) c1 = true;
        if (checkCollision(o, p2Lane) && !avoidType(o, p2Action)) c2 = true;
      });

      if (c1 && !p1Hit) {
        setP1Hit(true); setTimeout(() => setP1Hit(false), 400);
        onCrash(0);
      }
      if (c2 && !p2Hit) {
        setP2Hit(true); setTimeout(() => setP2Hit(false), 400);
        onCrash(1);
      }

      return next.filter(o => o.z < 20);
    });
  });

  // Helper to check avoidance type
  const avoidType = (obs: ObstacleData, action: PlayerAction) => {
    if (obs.type === 'jump' && action === PlayerAction.JUMP) return true;
    if (obs.type === 'duck' && action === PlayerAction.DUCK) return true;
    if (obs.type === 'punch' && (action === PlayerAction.RAISE_HANDS || action === PlayerAction.PUNCH_L || action === PlayerAction.PUNCH_R)) return true;
    return false;
  }

  return <>{children(obstacles, p1Hit, p2Hit)}</>;
};

// --- Renderer ---

const SceneContent: React.FC<{
  obstacles: ObstacleData[],
  p1Action: PlayerAction, p1Lane: Lane, p1Hit: boolean,
  p2Action: PlayerAction, p2Lane: Lane, p2Hit: boolean,
  multiplayer: boolean,
  // Props for Camera
  camTargetX?: number
}> = ({ obstacles, p1Action, p1Lane, p1Hit, p2Action, p2Lane, p2Hit, multiplayer, camTargetX = 0 }) => {
  // UseFrame to smooth camera?
  // Or just static prop for now.

  return (
    <>
      <PerspectiveCamera makeDefault position={[camTargetX, 7, 16]} fov={60} />

      {/* Environment & Lights */}
      <CyberEnvironment />
      <ambientLight intensity={0.5} />
      <directionalLight position={[-10, 20, 5]} intensity={2} color="#00ffff" />
      <directionalLight position={[10, 20, 5]} intensity={2} color="#ff00ff" />
      <pointLight position={[0, 5, -10]} intensity={5} color="#ffffff" distance={50} />

      {/* Players */}
      <group position={[0, 0, 5]}>
        {/* Visual Offsets: P1 = -1.5, P2 = +1.5 if multiplayer */}
        <PlayerAvatar action={p1Action} lane={p1Lane} playerIndex={0} isHit={p1Hit} baseX={multiplayer ? -1.5 : 0} />
        {multiplayer && <PlayerAvatar action={p2Action} lane={p2Lane} playerIndex={1} isHit={p2Hit} baseX={1.5} />}
      </group>

      {/* Obstacles */}
      {obstacles.map(obs => <Obstacle key={obs.id} data={obs} />)}

      <EffectComposer disableNormalPass>
        <Bloom luminanceThreshold={0.2} mipmapBlur intensity={1.5} radius={0.5} />
        <ChromaticAberration offset={new THREE.Vector2(0.002, 0.002)} radialModulation={false} modulationOffset={0} />
        <Vignette offset={0.3} darkness={0.5} />
        <Scanline density={2} opacity={0.1} />
      </EffectComposer>
    </>
  )
}

const GameScene: React.FC<GameSceneProps> = ({ action, targetLane, startMultiplayer, p2Action, p2Lane, gameState, onCrash }) => {
  const isPlaying = gameState === GameState.PLAYING;
  const container = useRef<HTMLDivElement>(null);

  const safeP2Action = p2Action || PlayerAction.NONE;
  const safeP2Lane = p2Lane || 0;

  // Visual Offsets: P1 Left (-1.5), P2 Right (+1.5).
  // Single Mode: 0.
  const p1VisualOffset = startMultiplayer ? -1.5 : 0;
  const p2VisualOffset = 1.5;

  return (
    <div ref={container} className="w-full h-full relative">
      <Canvas shadows className="absolute inset-0" gl={{ antialias: false, toneMapping: THREE.ReinhardToneMapping, toneMappingExposure: 1.5 }}>
        <GameSimulation
          isPlaying={isPlaying}
          p1Action={action} p1Lane={targetLane}
          p2Action={safeP2Action} p2Lane={safeP2Lane}
          onCrash={onCrash}
          p1Offset={p1VisualOffset} p2Offset={p2VisualOffset}
        >
          {(obstacles, p1Hit, p2Hit) => (
            <SceneContent
              obstacles={obstacles}
              p1Action={action} p1Lane={targetLane} p1Hit={p1Hit}
              p2Action={safeP2Action} p2Lane={safeP2Lane} p2Hit={p2Hit}
              multiplayer={!!startMultiplayer}
              camTargetX={0} // Camera always centered to see both
            />
          )}
        </GameSimulation>
      </Canvas>
    </div>
  );
};

export default GameScene;
