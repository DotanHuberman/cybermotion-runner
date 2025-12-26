import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Stars, Sparkles } from '@react-three/drei';
import * as THREE from 'three';

const CURVED_ROAD_LENGTH = 300;
const ROAD_SEGMENTS = 100;

export const CyberEnvironment: React.FC = () => {
    const roadRef = useRef<THREE.Mesh>(null);
    const gridRef = useRef<THREE.GridHelper>(null);

    useFrame((state, delta) => {
        // Animate Road Texture or Grid
        if (gridRef.current) {
            gridRef.current.position.z = (gridRef.current.position.z + delta * 20) % 20; // Loop grid
        }
    });

    return (
        <group>
            {/* Skybox & Atmosphere */}
            <color attach="background" args={['#020008']} />
            <fog attach="fog" args={['#020008', 30, 120]} />
            <Stars radius={200} depth={50} count={5000} factor={4} saturation={1} fade speed={0.5} />

            {/* Floating Particles/Data */}
            <Sparkles count={500} scale={100} size={4} speed={0.4} opacity={0.5} color="#00f3ff" />

            {/* The Cyber Road */}
            <group position={[0, -2, 0]}>
                {/* Main Glowing Path */}
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.1, -50]}>
                    <planeGeometry args={[16, 200, 1, 20]} />
                    <meshStandardMaterial
                        color="#000"
                        emissive="#00f3ff"
                        emissiveIntensity={0.2}
                        roughness={0.1}
                        metalness={0.8}
                    />
                </mesh>

                {/* Neon Edges */}
                <mesh position={[-8, 0.2, -50]} rotation={[-Math.PI / 2, 0, 0]}>
                    <planeGeometry args={[0.5, 200]} />
                    <meshBasicMaterial color="#00f3ff" toneMapped={false} />
                </mesh>
                <mesh position={[8, 0.2, -50]} rotation={[-Math.PI / 2, 0, 0]}>
                    <planeGeometry args={[0.5, 200]} />
                    <meshBasicMaterial color="#00f3ff" toneMapped={false} />
                </mesh>

                {/* Moving Grid Floor (Infinite Loop) */}
                <gridHelper ref={gridRef} args={[400, 200, 0xff00ff, 0x1a0b2e]} position={[0, -0.5, 0]} />
            </group>

            {/* Distant Cyber Structures (Instanced logic to come, simple for now) */}
            <mesh position={[-40, 10, -80]}>
                <boxGeometry args={[10, 60, 10]} />
                <meshStandardMaterial color="#0b001a" emissive="#220033" emissiveIntensity={0.5} />
            </mesh>
            <mesh position={[40, 20, -120]}>
                <boxGeometry args={[15, 80, 15]} />
                <meshStandardMaterial color="#0b001a" emissive="#001133" emissiveIntensity={0.5} />
            </mesh>
        </group>
    );
};
