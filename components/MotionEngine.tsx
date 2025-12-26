import React, { useRef, useEffect, useState } from 'react';
import * as tf from '@tensorflow/tfjs-core';
import '@tensorflow/tfjs-backend-webgl';
import * as poseDetection from '@tensorflow-models/pose-detection';
import { PlayerAction, Lane } from '../types';

interface MotionEngineProps {
  active: boolean;
  multiplayer: boolean; // Note: MoveNet SinglePose only supports 1 person. MultiPose is heavier.
  isFullScreen: boolean;
  onAction: (p1: PlayerAction, p1Lane: Lane, p2: PlayerAction, p2Lane: Lane) => void;
  onCalibrated: () => void;
}

const ACTION_SUSTAIN_MS = 300;

// Keypoint Indices for MoveNet
const NOSE = 0;
const LEFT_EYE = 1;
const RIGHT_EYE = 2;
const LEFT_SHOULDER = 5;
const RIGHT_SHOULDER = 6;
const LEFT_ELBOW = 7;
const RIGHT_ELBOW = 8;
const LEFT_WRIST = 9;
const RIGHT_WRIST = 10;
const LEFT_HIP = 11;
const RIGHT_HIP = 12;
// ... (knees/ankles if needed)

const MotionEngine: React.FC<MotionEngineProps> = ({ active, multiplayer, isFullScreen, onAction, onCalibrated }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const detectorRef = useRef<poseDetection.PoseDetector | null>(null);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [modelLoaded, setModelLoaded] = useState(false);
  const [showDebug, setShowDebug] = useState(true);

  // Game State Refs (No React State to avoid re-renders)
  const sustainRef = useRef({ action: PlayerAction.NONE, until: 0 });
  const laneRef = useRef<Lane>(0);

  // Calibration / Normalization Refs
  const calibrationRef = useRef({
    p1: { noseY: 0.5, height: 0.4, samples: 0 },
    p2: { noseY: 0.5, height: 0.4, samples: 0 }
  });

  useEffect(() => {
    // 1. Initialize TensorFlow & Load Model
    const initTF = async () => {
      await tf.ready();
      await tf.setBackend('webgl');

      const model = poseDetection.SupportedModels.MoveNet;
      const detectorConfig = { modelType: poseDetection.movenet.modelType.MULTIPOSE_LIGHTNING }; // Support multiple users
      detectorRef.current = await poseDetection.createDetector(model, detectorConfig);
      setModelLoaded(true);
      console.log("MoveNet Loaded");
    };
    initTF();
  }, []);

  useEffect(() => {
    // 2. Start Camera
    if (active && !stream) {
      navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, frameRate: 30 }, // Higher res for better AI inference
        audio: false
      }).then(s => {
        setStream(s);
        if (videoRef.current) { videoRef.current.srcObject = s; videoRef.current.play(); }
      }).catch(err => console.error("Camera Error:", err));
    }
    return () => stream?.getTracks().forEach(t => t.stop());
  }, [active, stream]);

  useEffect(() => {
    if (!active || !modelLoaded || !stream) return;

    let rafId: number;
    const ctx = canvasRef.current?.getContext('2d');

    const detectLoop = async () => {
      if (!videoRef.current || videoRef.current.readyState < 2 || !detectorRef.current) {
        rafId = requestAnimationFrame(detectLoop);
        return;
      }

      // A. Infer Pose
      const poses = await detectorRef.current.estimatePoses(videoRef.current, {
        maxPoses: 2, // Support 2 Players
        flipHorizontal: false
      });

      if (poses.length > 0) {
        // Sort poses by X coordinate (Visual Left is P1, Visual Right is P2)
        // Raw X=640 is Screen Left (Mirrored). Raw X=0 is Screen Right.
        // So P1 (Left Logic) has HIGHER Raw X.
        const sortedPoses = poses.sort((a, b) => b.keypoints[NOSE].x - a.keypoints[NOSE].x);
        processPoses(sortedPoses, ctx);
      }

      rafId = requestAnimationFrame(detectLoop);
    };

    const processPoses = (poses: poseDetection.Pose[], ctx: CanvasRenderingContext2D | null | undefined) => {
      // Prepare Actions
      let p1Action = PlayerAction.RUN;
      let p1Lane = 0 as Lane;
      let p2Action = PlayerAction.RUN;
      let p2Lane = 0 as Lane;

      // Helper for single pose analysis
      const analyzePose = (pose: poseDetection.Pose, isP2: boolean) => {
        const kp = pose.keypoints;
        const nX = (idx: number) => (640 - kp[idx].x) / 640;
        const nY = (idx: number) => kp[idx].y / 480;

        const calib = isP2 ? calibrationRef.current.p2 : calibrationRef.current.p1;
        const baseY = calib.noseY;
        const baseH = calib.height;

        // Auto-calib (Continuous Adaptation)
        // If confidence is high, update the baseline using Exponential Moving Average (EMA)
        // This allows the lines to drift if the user moves closer/further.
        if ((kp[NOSE].score || 0) > 0.6) {
          const h = Math.abs(nY(LEFT_HIP) - nY(NOSE));
          const nose = nY(NOSE);

          // Alpha defines speed of adaptation. 0.05 = responsive (~20 frames). 0.01 = slow (~100 frames).
          // We want it strictly stable but adaptable. 0.02 is good.
          const alpha = 0.02;

          calib.height = (calib.height * (1 - alpha)) + (h * alpha);
          calib.noseY = (calib.noseY * (1 - alpha)) + (nose * alpha);
          // Samples count kept for debug or initialization logic if needed, but not limiting anymore
          calib.samples++;
        }

        let act = PlayerAction.RUN;

        // Thresholds
        const jumpThresh = baseY - (baseH * 0.25);
        const duckThresh = baseY + (baseH * 0.3);

        if (nY(NOSE) < jumpThresh) act = PlayerAction.JUMP;
        else if (nY(NOSE) > duckThresh) act = PlayerAction.DUCK;
        else if (nY(LEFT_WRIST) < nY(NOSE) && nY(RIGHT_WRIST) < nY(NOSE)) act = PlayerAction.RAISE_HANDS;
        else {
          if (nX(LEFT_WRIST) < nX(LEFT_SHOULDER) - (baseH * 0.3)) act = PlayerAction.PUNCH_L;
          if (nX(RIGHT_WRIST) > nX(RIGHT_SHOULDER) + (baseH * 0.3)) act = PlayerAction.PUNCH_R;
        }

        let lane = 0 as Lane;
        if (multiplayer) {
          const center = isP2 ? 0.75 : 0.25;
          if (nX(NOSE) < center - 0.1) lane = -1;
          else if (nX(NOSE) > center + 0.1) lane = 1;
          else lane = 0;
        } else {
          if (nX(NOSE) < 0.4) lane = -1;
          else if (nX(NOSE) > 0.6) lane = 1;
        }

        return { act, lane };
      };

      // Analyze P1
      if (poses[0]) {
        const res = analyzePose(poses[0], false);
        p1Action = res.act;
        p1Lane = res.lane;
      }
      // Analyze P2
      if (poses[1] && multiplayer) {
        const res = analyzePose(poses[1], true);
        p2Action = res.act;
        p2Lane = res.lane;
      }

      onAction(p1Action, p1Lane, p2Action, p2Lane);

      // Draw Debug
      if (ctx && showDebug) {
        ctx.clearRect(0, 0, 640, 480);
        ctx.save();

        // Helper to draw skeleton
        const drawSkeleton = (pose: poseDetection.Pose, color: string, isP2: boolean) => {
          const kp = pose.keypoints;
          const drawLine = (i1: number, i2: number) => {
            if (kp[i1].score! > 0.3 && kp[i2].score! > 0.3) {
              ctx.beginPath();
              ctx.moveTo(640 - kp[i1].x, kp[i1].y);
              ctx.lineTo(640 - kp[i2].x, kp[i2].y);
              ctx.strokeStyle = color;
              ctx.lineWidth = 4;
              ctx.stroke();
            }
          };
          drawLine(LEFT_SHOULDER, RIGHT_SHOULDER);
          drawLine(LEFT_SHOULDER, LEFT_HIP);
          drawLine(RIGHT_SHOULDER, RIGHT_HIP);
          drawLine(LEFT_HIP, RIGHT_HIP);
          drawLine(LEFT_SHOULDER, LEFT_ELBOW);
          drawLine(LEFT_ELBOW, LEFT_WRIST);
          drawLine(RIGHT_SHOULDER, RIGHT_ELBOW);
          drawLine(RIGHT_ELBOW, RIGHT_WRIST);

          kp.forEach(k => {
            if ((k.score || 0) > 0.3) {
              ctx.beginPath();
              ctx.arc(640 - k.x, k.y, 6, 0, 2 * Math.PI);
              ctx.fillStyle = color;
              ctx.fill();
            }
          });

          // Draw Threshold Lines
          const calib = isP2 ? calibrationRef.current.p2 : calibrationRef.current.p1;
          const baseY = calib.noseY * 480;
          const baseH = calib.height * 480;
          const jumpLine = baseY - (baseH * 0.25);
          const duckLine = baseY + (baseH * 0.3);

          ctx.setLineDash([5, 5]);
          ctx.lineWidth = 2;

          // Jump Line
          ctx.beginPath();
          ctx.moveTo(0, jumpLine);
          ctx.lineTo(640, jumpLine);
          ctx.strokeStyle = color; // Match player color
          ctx.stroke();
          ctx.fillStyle = color;
          ctx.fillText("JUMP", isP2 ? 400 : 20, jumpLine - 5);

          // Duck Line
          ctx.beginPath();
          ctx.moveTo(0, duckLine);
          ctx.lineTo(640, duckLine);
          ctx.strokeStyle = color;
          ctx.stroke();
          ctx.fillText("DUCK", isP2 ? 400 : 20, duckLine + 20);

          ctx.setLineDash([]);
        };

        if (poses[0]) drawSkeleton(poses[0], "#00f3ff", false); // P1 Cyan
        if (poses[1] && multiplayer) drawSkeleton(poses[1], "#aa00ff", true); // P2 Purple

        // Text
        ctx.font = "20px Courier New";
        ctx.fillStyle = "#00f3ff";
        ctx.fillText(`P1 ACC: ${p1Action} LANE: ${p1Lane}`, 20, 30);
        if (multiplayer) {
          ctx.fillStyle = "#aa00ff";
          ctx.fillText(`P2 ACC: ${p2Action} LANE: ${p2Lane}`, 20, 60);
        }

        ctx.restore();
      }
    };

    detectLoop();
    return () => { cancelAnimationFrame(rafId); };
  }, [active, modelLoaded, stream, onAction, showDebug, multiplayer]);


  if (!active) return null;

  return (
    <div className={isFullScreen ? "fixed inset-0 z-[60] bg-black" : "fixed bottom-6 right-6 w-80 z-[60] bg-black border-2 border-cyan-500 rounded-2xl overflow-hidden shadow-[0_0_40px_rgba(6,182,212,0.4)] flex flex-col"}>
      <div className={`relative w-full ${isFullScreen ? 'h-full' : 'h-48'} bg-black`}>
        {/* WEBCAM FEED */}
        {!modelLoaded && <div className="absolute inset-0 flex items-center justify-center text-cyan-500 font-cyber animate-pulse">INITIALIZING AI...</div>}
        <video ref={videoRef} autoPlay playsInline muted className={`w-full h-full object-fill scale-x-[-1] opacity-60`} />

        {/* AI DEBUG OVERLAY - No scale, we draw flipped */}
        <canvas ref={canvasRef} width="640" height="480" className="absolute inset-0 w-full h-full" />

        {isFullScreen && (
          <div className="absolute top-10 left-0 w-full text-center pointer-events-none">
            <h2 className="text-4xl font-black text-white font-cyber drop-shadow-[0_0_10px_rgba(0,0,0,1)]">AI TRACKING ACTIVE</h2>
            <p className="text-cyan-400 mt-2">No calibration needed. Just move.</p>
          </div>
        )}
      </div>

      <div className="absolute bottom-0 w-full bg-black/80 p-2 flex justify-between items-center z-[70]">
        <div className="text-[10px] text-cyan-500">POWERED BY TENSORFLOW.JS</div>
        <button onClick={() => setShowDebug(!showDebug)} className="px-2 py-1 border border-cyan-500 text-cyan-500 text-xs rounded hover:bg-cyan-500 hover:text-black">
          DEBUG: {showDebug ? 'ON' : 'OFF'}
        </button>
      </div>
    </div>
  );
};

export default MotionEngine;
