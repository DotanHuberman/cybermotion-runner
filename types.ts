
export enum GameState {
  START = 'START',
  CALIBRATING = 'CALIBRATING',
  PLAYING = 'PLAYING',
  GAMEOVER = 'GAMEOVER',
  AI_REVIEW = 'AI_REVIEW'
}

export enum PlayerAction {
  NONE = 'NONE',
  RUN = 'RUN',
  JUMP = 'JUMP',
  DUCK = 'DUCK',
  PUNCH_L = 'PUNCH_LEFT',
  PUNCH_R = 'PUNCH_RIGHT',
  KICK_L = 'KICK_LEFT',
  KICK_R = 'KICK_RIGHT',
  RAISE_HANDS = 'RAISE_HANDS',
  MOVE_LEFT = 'MOVE_LEFT',
  MOVE_RIGHT = 'MOVE_RIGHT'
}

export type Lane = -1 | 0 | 1; // Left, Center, Right

export interface PlayerStats {
  score: number;
  distance: number;
  actionsPerformed: Record<PlayerAction, number>;
  calories: number;
}

export interface GameConfig {
  players: 1 | 2;
  difficulty: 'easy' | 'medium' | 'hard';
}

export interface ObstacleData {
  id: string;
  z: number;
  lane: Lane;
  type: 'jump' | 'duck' | 'punch' | 'gate';
}
