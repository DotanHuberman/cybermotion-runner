
import React, { useState, useCallback, useEffect } from 'react';
import { GameState, PlayerAction, PlayerStats, GameConfig, Lane } from './types';
import GameScene from './components/GameScene';
import MotionEngine from './components/MotionEngine';
import HUD from './components/HUD';
import { getAIReview } from './services/geminiService';

const INITIAL_STATS: PlayerStats = {
  score: 0,
  distance: 0,
  actionsPerformed: {
    [PlayerAction.NONE]: 0,
    [PlayerAction.RUN]: 0,
    [PlayerAction.JUMP]: 0,
    [PlayerAction.DUCK]: 0,
    [PlayerAction.PUNCH_L]: 0,
    [PlayerAction.PUNCH_R]: 0,
    [PlayerAction.KICK_L]: 0,
    [PlayerAction.KICK_R]: 0,
    [PlayerAction.RAISE_HANDS]: 0,
    [PlayerAction.MOVE_LEFT]: 0,
    [PlayerAction.MOVE_RIGHT]: 0,
  },
  calories: 0,
};

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState>(GameState.START);
  const [config, setConfig] = useState<GameConfig>({ players: 1, difficulty: 'medium' });
  const [player1Stats, setPlayer1Stats] = useState<PlayerStats>(INITIAL_STATS);
  const [p1Action, setP1Action] = useState<PlayerAction>(PlayerAction.NONE);
  const [p1Lane, setP1Lane] = useState<Lane>(0);
  const [player2Stats, setPlayer2Stats] = useState<PlayerStats>(INITIAL_STATS);
  const [p2Action, setP2Action] = useState<PlayerAction>(PlayerAction.NONE);
  const [p2Lane, setP2Lane] = useState<Lane>(0);

  const [aiCoachMsg, setAiCoachMsg] = useState<string>("");
  const [countdown, setCountdown] = useState<number | null>(null);
  const [collisionFlash, setCollisionFlash] = useState(false);

  const handleStartGame = (players: 1 | 2) => {
    setConfig({ players, difficulty: 'medium' });
    setGameState(GameState.CALIBRATING);
    setPlayer1Stats(INITIAL_STATS);
    setP1Lane(0);
    if (players === 2) {
      setPlayer2Stats(INITIAL_STATS);
      setP2Lane(0);
    }
  };

  const onPoseDetected = useCallback((p1: PlayerAction, l1: Lane, p2: PlayerAction, l2: Lane) => {
    // Update Lanes
    setP1Lane(l1);
    setP2Lane(l2);

    if (gameState === GameState.PLAYING) {
      setP1Action(p1);
      setP2Action(p2);

      setPlayer1Stats(prev => ({
        ...prev,
        score: prev.score + (p1 !== PlayerAction.RUN ? 1 : 0.1),
        actionsPerformed: { ...prev.actionsPerformed, [p1]: (prev.actionsPerformed[p1] || 0) + 1 }
      }));

      if (config.players === 2) {
        setPlayer2Stats(prev => ({
          ...prev,
          score: prev.score + (p2 !== PlayerAction.RUN ? 1 : 0.1),
          actionsPerformed: { ...prev.actionsPerformed, [p2]: (prev.actionsPerformed[p2] || 0) + 1 }
        }));
      }
    }
  }, [gameState, config.players]);

  const handleCollision = useCallback((playerIndex: number) => {
    setCollisionFlash(true);
    setTimeout(() => setCollisionFlash(false), 400);
  }, []);

  const triggerManualGameOver = async () => {
    setGameState(GameState.GAMEOVER);
    const review = await getAIReview(player1Stats, "Runner One");
    setAiCoachMsg(review);
    setGameState(GameState.AI_REVIEW);
  };

  const onCalibrated = useCallback(() => {
    setCountdown(3);
  }, []);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown === 0) {
      setGameState(GameState.PLAYING);
      setCountdown(null);
      return;
    }
    const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden select-none font-cyber">
      {collisionFlash && <div className="absolute inset-0 z-[100] border-[20px] border-red-500/50 pointer-events-none animate-pulse" />}

      <MotionEngine
        active={gameState !== GameState.START && gameState !== GameState.AI_REVIEW}
        multiplayer={config.players === 2}
        isFullScreen={gameState === GameState.CALIBRATING}
        onAction={onPoseDetected}
        onCalibrated={onCalibrated}
      />

      {gameState === GameState.CALIBRATING && (
        <button
          onClick={onCalibrated}
          className="absolute top-8 right-8 z-[80] px-8 py-3 bg-black/60 backdrop-blur border border-cyan-500/50 text-cyan-400 font-cyber font-bold tracking-widest uppercase text-sm hover:bg-cyan-500 hover:text-black transition-all hover:scale-105 group"
        >
          <span className="mr-2 opacity-50 text-[10px]">▶</span> MANUAL START
        </button>
      )}

      {(gameState === GameState.PLAYING || gameState === GameState.GAMEOVER) && (
        <div className="w-full h-full relative">
          <GameScene
            playerIndex={0}
            action={p1Action}
            targetLane={p1Lane}
            // P2 Props
            startMultiplayer={config.players === 2}
            p2Action={p2Action}
            p2Lane={p2Lane}

            gameState={gameState}
            onCrash={handleCollision}
          />

          <div className="absolute top-0 left-0 w-full h-full pointer-events-none flex justify-between">
            <div className="w-1/2 relative">
              <HUD stats={player1Stats} playerLabel="P1" currentAction={p1Action} currentLane={p1Lane} />
            </div>
            {config.players === 2 && (
              <div className="w-1/2 relative">
                {/* For P2, we might want to reverse layout or just let it render standard?
                         Standard: Stats Left (Center Screen), Action Right (Right Edge).
                         This is acceptable. */}
                <HUD stats={player2Stats} playerLabel="P2" currentAction={p2Action} currentLane={p2Lane} />
              </div>
            )}
          </div>

          <button
            onClick={triggerManualGameOver}
            className="absolute bottom-8 left-1/2 -translate-x-1/2 px-8 py-3 bg-red-900/50 border border-red-500 text-red-400 text-xs rounded-full hover:bg-red-500 hover:text-white z-[50]"
          >
            END SESSION & REVIEW
          </button>
        </div>
      )}

      {gameState === GameState.START && (
        <div className="absolute inset-0 bg-black flex flex-col items-center justify-center z-[70] p-8">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_#064e6b33_0%,_#000_100%)]" />
          <h1 className="text-9xl font-black text-transparent bg-clip-text bg-gradient-to-b from-white to-cyan-500 mb-2 font-cyber italic tracking-tighter animate-pulse drop-shadow-[0_0_50px_rgba(6,182,212,0.5)]">
            CYBERMOTION
          </h1>
          <div className="text-cyan-400 font-bold tracking-[1em] text-[10px] mb-20 uppercase opacity-60">Immortal Debug Mode Active</div>

          <div className="flex flex-col md:flex-row gap-8 w-full max-w-4xl relative z-10">
            <button onClick={() => handleStartGame(1)} className="flex-1 p-16 bg-black/50 backdrop-blur-md border border-cyan-500/30 rounded-[3rem] hover:border-cyan-400 hover:bg-cyan-950/40 transition-all hover:scale-105 group">
              <div className="text-6xl font-black text-cyan-400 mb-2 italic group-hover:text-white transition-colors">SOLO</div>
              <div className="text-[10px] text-cyan-600 uppercase tracking-widest font-bold">Absolute Motion Sync</div>
            </button>
            <button onClick={() => handleStartGame(2)} className="flex-1 p-16 bg-black/50 backdrop-blur-md border border-purple-500/30 rounded-[3rem] hover:border-purple-400 hover:bg-purple-950/40 transition-all hover:scale-105 group">
              <div className="text-6xl font-black text-purple-400 mb-2 italic group-hover:text-white transition-colors">DUO</div>
              <div className="text-[10px] text-purple-600 uppercase tracking-widest font-bold">Local Split Screen</div>
            </button>
          </div>
        </div>
      )}

      {countdown !== null && (
        <div className="absolute inset-0 flex items-center justify-center z-[80] bg-black/60 backdrop-blur-2xl">
          <div className="text-[30rem] font-black text-white drop-shadow-[0_0_100px_rgba(6,182,212,1)] animate-ping">
            {countdown}
          </div>
        </div>
      )}

      {gameState === GameState.AI_REVIEW && (
        <div className="absolute inset-0 bg-black flex flex-col items-center justify-center z-[100] p-10">
          <div className="max-w-3xl w-full border border-cyan-500/20 p-20 rounded-[5rem] bg-gray-950 shadow-[0_0_150px_rgba(6,182,212,0.15)] relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-cyan-600 to-cyan-400" />
            <h2 className="text-6xl font-black text-white mb-10 italic uppercase tracking-tighter">Performance Data</h2>
            <div className="p-12 bg-cyan-500/5 rounded-[3rem] border border-cyan-500/10 mb-12">
              <p className="text-3xl text-cyan-50 leading-relaxed font-light italic">"{aiCoachMsg}"</p>
            </div>
            <button onClick={() => window.location.reload()} className="w-full py-12 bg-cyan-500 text-black font-black rounded-[2.5rem] uppercase tracking-[0.3em] text-xl hover:bg-cyan-400 transition-all">
              Restart System
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
