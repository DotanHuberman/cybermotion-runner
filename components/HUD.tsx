
import React, { useState, useEffect } from 'react';
import { PlayerStats, PlayerAction, Lane } from '../types';

interface HUDProps {
  stats: PlayerStats;
  playerLabel: string;
  currentAction?: PlayerAction;
  currentLane?: Lane;
}

const HUD: React.FC<HUDProps> = ({ stats, playerLabel, currentAction, currentLane }) => {
  const [lastMajorAction, setLastMajorAction] = useState<string>("");

  useEffect(() => {
    if (currentAction && currentAction !== PlayerAction.RUN && currentAction !== PlayerAction.NONE) {
      setLastMajorAction(currentAction.replace('_', ' '));
      const timer = setTimeout(() => setLastMajorAction(""), 800);
      return () => clearTimeout(timer);
    }
  }, [currentAction]);

  const laneLabel = currentLane === -1 ? "LEFT" : currentLane === 1 ? "RIGHT" : "CENTER";

  return (

    <div className="p-8 z-10 pointer-events-none flex justify-between items-start w-full">
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <span className={`px-4 py-1.5 rounded-sm text-[14px] font-black font-cyber ${playerLabel === 'P1' ? 'bg-cyan-500 text-black shadow-[0_0_20px_rgba(6,182,212,0.5)]' : 'bg-purple-500 text-white'}`}>
            {playerLabel}
          </span>
          <span className="text-white font-cyber text-4xl font-black italic tracking-tighter drop-shadow-[0_0_20px_rgba(255,255,255,0.4)]">
            {Math.round(stats.score).toString().padStart(6, '0')}
          </span>
        </div>

        <div className="flex flex-col gap-1">
          <div className="text-[10px] text-cyan-400 font-bold tracking-widest uppercase opacity-60">Neural Position</div>
          <div className="text-xl text-white font-black italic tracking-tighter">
            LANE: <span className="text-cyan-400">{laneLabel}</span>
          </div>
        </div>
      </div>

      {lastMajorAction && (
        <div className="flex flex-col items-end">
          <div className="text-cyan-400 font-cyber text-[10px] uppercase tracking-[0.5em] animate-pulse">Sync_Detected</div>
          <div className="text-5xl font-black text-white font-cyber italic animate-bounce shadow-cyan-500 drop-shadow-[0_0_25px_rgba(6,182,212,1)]">
            {lastMajorAction}
          </div>
        </div>
      )}
    </div>
  );
};

export default HUD;
