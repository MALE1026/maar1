export enum Shape {
  Rock = 'ROCK',
  Paper = 'PAPER',
  Scissors = 'SCISSORS',
  Bomb = 'BOMB'
}

export interface Entity {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  type: Shape;
  vx: number;
  vy: number;
}

export interface Player extends Entity {
  hp: number;
  maxHp: number;
  score: number;
  level: number;
  enemiesDefeated: number;
  ultrasonicCharges: number;
}

export interface Bullet extends Entity {
  damage: number;
}

export interface Enemy extends Entity {
  value: number;
  hp: number;
}

export interface Explosion {
  id: string;
  x: number;
  y: number;
  size: number;
  life: number; // 0 to 1, fades out
  maxLife: number;
}

export enum GameState {
  Start = 'START',
  Playing = 'PLAYING',
  GameOver = 'GAMEOVER'
}

export interface GameRecord {
  id: number;
  score: number;
  level: number;
  date: string;
}

export interface GameStats {
  scoreHistory: { time: number; score: number }[];
}