import { Shape, Entity } from '../types';

export const GAME_WIDTH = 600;
export const GAME_HEIGHT = 800;
export const PLAYER_SIZE = 60;
export const ENEMY_SIZE = 50;
export const BULLET_SIZE = 50; 
export const BOMB_RADIUS = 250;

export const ENEMIES_PER_LEVEL = 20;

export const SHAPES = [Shape.Rock, Shape.Paper, Shape.Scissors];

export const getShapeEmoji = (shape: Shape): string => {
  switch (shape) {
    case Shape.Rock: return '✊';
    case Shape.Paper: return '✋';
    case Shape.Scissors: return '✌️';
    case Shape.Bomb: return '💣';
  }
};

export const getShapeColor = (shape: Shape): string => {
  switch (shape) {
    case Shape.Rock: return 'text-red-500';
    case Shape.Paper: return 'text-yellow-500';
    case Shape.Scissors: return 'text-blue-500';
    case Shape.Bomb: return 'text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)]';
  }
};

export const getShapeBgColor = (shape: Shape): string => {
  switch (shape) {
    case Shape.Rock: return 'bg-red-100 border-red-500';
    case Shape.Paper: return 'bg-yellow-100 border-yellow-500';
    case Shape.Scissors: return 'bg-blue-100 border-blue-500';
    case Shape.Bomb: return 'bg-red-900/40 border-red-500';
  }
};

// Returns 1 if a wins, -1 if b wins, 0 if draw
export const compareShapes = (a: Shape, b: Shape): number => {
  if (a === b) return 0;
  if (
    (a === Shape.Rock && b === Shape.Scissors) ||
    (a === Shape.Scissors && b === Shape.Paper) ||
    (a === Shape.Paper && b === Shape.Rock)
  ) {
    return 1;
  }
  return -1;
};

export const checkCollision = (a: Entity, b: Entity): boolean => {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
};

export const getRandomShape = (): Shape => {
  return SHAPES[Math.floor(Math.random() * SHAPES.length)];
};