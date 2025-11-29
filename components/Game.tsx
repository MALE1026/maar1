import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Play, RotateCcw, Pause, Heart, Trophy, Swords, Star, History, Zap, Bomb } from 'lucide-react';
import { 
  Shape, 
  GameState, 
  Player, 
  Bullet, 
  Enemy, 
  Explosion,
  GameStats,
  GameRecord
} from '../types';
import { 
  GAME_WIDTH, 
  GAME_HEIGHT, 
  PLAYER_SIZE, 
  ENEMY_SIZE, 
  BULLET_SIZE, 
  ENEMIES_PER_LEVEL,
  BOMB_RADIUS,
  getShapeEmoji, 
  compareShapes, 
  checkCollision, 
  getRandomShape,
  getShapeColor,
  getShapeBgColor
} from '../utils/gameLogic';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';

const INITIAL_HP = 10;
const INITIAL_CHARGES = 5;
const SPAWN_RATE = 1000; // ms
const SHOOT_RATE = 400; // ms
const TYPE_CHANGE_RATE = 3000; // ms
const PLAYER_SPEED_KEYBOARD = 9;
const WAVE_SPEED = 25;

const Game: React.FC = () => {
  // UI State
  const [gameState, setGameState] = useState<GameState>(GameState.Start);
  const [currentScore, setCurrentScore] = useState(0);
  const [currentHp, setCurrentHp] = useState(INITIAL_HP);
  const [currentLevel, setCurrentLevel] = useState(1);
  const [currentCharges, setCurrentCharges] = useState(INITIAL_CHARGES);
  const [enemiesDefeated, setEnemiesDefeated] = useState(0);
  const [playerType, setPlayerType] = useState<Shape>(Shape.Rock);
  const [nextChangeIn, setNextChangeIn] = useState(0);
  const [stats, setStats] = useState<GameStats>({ scoreHistory: [] });
  // Removed simple flash state in favor of wave rendering
  
  // High Score & History
  const [highScore, setHighScore] = useState(0);
  const [gameHistory, setGameHistory] = useState<GameRecord[]>([]);

  // Notifications
  const [notification, setNotification] = useState<{text: string, id: number} | null>(null);

  // Refs for Game Loop Logic (avoiding React render cycle for physics)
  const containerRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const lastSpawnRef = useRef<number>(0);
  const lastShootRef = useRef<number>(0);
  const lastTypeChangeRef = useRef<number>(0);
  const startTimeRef = useRef<number>(0);

  // Input State
  const keysPressed = useRef<Set<string>>(new Set());

  const playerRef = useRef<Player>({
    id: 'player',
    x: GAME_WIDTH / 2 - PLAYER_SIZE / 2,
    y: GAME_HEIGHT - PLAYER_SIZE - 20,
    width: PLAYER_SIZE,
    height: PLAYER_SIZE,
    type: Shape.Rock,
    vx: 0,
    vy: 0,
    hp: INITIAL_HP,
    maxHp: INITIAL_HP,
    score: 0,
    level: 1,
    enemiesDefeated: 0,
    ultrasonicCharges: INITIAL_CHARGES
  });

  const bulletsRef = useRef<Bullet[]>([]);
  const enemiesRef = useRef<Enemy[]>([]);
  const explosionsRef = useRef<Explosion[]>([]);
  const waveRef = useRef<{ active: boolean; y: number }>({ active: false, y: 0 });
  
  // Stats history
  const scoreHistoryRef = useRef<{ time: number; score: number }[]>([]);

  // Init High Score
  useEffect(() => {
    const stored = localStorage.getItem('rps_shooter_highscore');
    if (stored) {
      setHighScore(parseInt(stored, 10));
    }
  }, []);

  const createExplosion = (x: number, y: number, size: number = ENEMY_SIZE) => {
    explosionsRef.current.push({
      id: Math.random().toString(),
      x,
      y,
      size,
      life: 1.0,
      maxLife: 20 // frames
    });
  };

  const triggerBombEffect = (bombX: number, bombY: number) => {
    // 1. Visual for large explosion
    createExplosion(bombX - 50, bombY - 50, 150);

    // 2. AOE Damage logic
    const bombCenterX = bombX + ENEMY_SIZE / 2;
    const bombCenterY = bombY + ENEMY_SIZE / 2;

    for (let i = enemiesRef.current.length - 1; i >= 0; i--) {
      const e = enemiesRef.current[i];
      const eCenterX = e.x + e.width / 2;
      const eCenterY = e.y + e.height / 2;
      
      const dist = Math.sqrt(
        Math.pow(bombCenterX - eCenterX, 2) + 
        Math.pow(bombCenterY - eCenterY, 2)
      );

      if (dist < BOMB_RADIUS) {
         createExplosion(e.x, e.y);
         enemiesRef.current.splice(i, 1);
         playerRef.current.score += 20; // Bonus for chain reaction
         playerRef.current.enemiesDefeated++;
         checkLevelUp();
      }
    }
  };

  const triggerUltrasonic = () => {
    if (gameState !== GameState.Playing) return;
    
    // Only fire if not already active and has charges
    if (playerRef.current.ultrasonicCharges > 0 && !waveRef.current.active) {
       // Consume Charge
       playerRef.current.ultrasonicCharges--;
       setCurrentCharges(playerRef.current.ultrasonicCharges);

       // Activate Wave from bottom
       waveRef.current = { active: true, y: GAME_HEIGHT };

       // Visuals
       showNotification("ULTRASONIC BLAST!");
    }
  };

  // Input listeners
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Prevent scrolling with arrow keys or space
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      
      if (e.key === ' ' || e.code === 'Space') {
         triggerUltrasonic();
      } else {
         keysPressed.current.add(e.key);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.current.delete(e.key);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [gameState]); // Re-bind if game state changes to ensure trigger works correctly

  const showNotification = (text: string) => {
    setNotification({ text, id: Date.now() });
    setTimeout(() => setNotification(null), 2000);
  };

  const startGame = () => {
    setGameState(GameState.Playing);
    setCurrentScore(0);
    setCurrentHp(INITIAL_HP);
    setCurrentLevel(1);
    setEnemiesDefeated(0);
    setPlayerType(Shape.Rock);
    setCurrentCharges(INITIAL_CHARGES);
    setStats({ scoreHistory: [] });
    
    playerRef.current = {
      ...playerRef.current,
      x: GAME_WIDTH / 2 - PLAYER_SIZE / 2,
      y: GAME_HEIGHT - PLAYER_SIZE - 20,
      hp: INITIAL_HP,
      score: 0,
      level: 1,
      enemiesDefeated: 0,
      type: Shape.Rock,
      ultrasonicCharges: INITIAL_CHARGES
    };
    bulletsRef.current = [];
    enemiesRef.current = [];
    explosionsRef.current = [];
    waveRef.current = { active: false, y: 0 };
    scoreHistoryRef.current = [];
    keysPressed.current.clear();
    
    lastTimeRef.current = performance.now();
    lastSpawnRef.current = performance.now();
    lastShootRef.current = performance.now();
    lastTypeChangeRef.current = performance.now();
    startTimeRef.current = performance.now();

    cancelAnimationFrame(requestRef.current!);
    requestRef.current = requestAnimationFrame(gameLoop);
  };

  const gameOver = () => {
    setGameState(GameState.GameOver);
    cancelAnimationFrame(requestRef.current!);
    setStats({ scoreHistory: [...scoreHistoryRef.current] });

    // Update High Score
    const finalScore = playerRef.current.score;
    if (finalScore > highScore) {
      setHighScore(finalScore);
      localStorage.setItem('rps_shooter_highscore', finalScore.toString());
    }

    // Add to History
    const newRecord: GameRecord = {
      id: Date.now(),
      score: finalScore,
      level: playerRef.current.level,
      date: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setGameHistory(prev => [newRecord, ...prev].slice(0, 10)); // Keep last 10
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (gameState !== GameState.Playing || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const scaleX = GAME_WIDTH / rect.width;
    let newX = (e.clientX - rect.left) * scaleX - PLAYER_SIZE / 2;
    
    // Clamp
    newX = Math.max(0, Math.min(newX, GAME_WIDTH - PLAYER_SIZE));
    playerRef.current.x = newX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (gameState !== GameState.Playing || !containerRef.current) return;
    const touch = e.touches[0];
    const rect = containerRef.current.getBoundingClientRect();
    const scaleX = GAME_WIDTH / rect.width;
    let newX = (touch.clientX - rect.left) * scaleX - PLAYER_SIZE / 2;
    
    newX = Math.max(0, Math.min(newX, GAME_WIDTH - PLAYER_SIZE));
    playerRef.current.x = newX;
  };

  const updatePlayerPosition = (deltaTime: number) => {
    // Keyboard Movement
    let dx = 0;
    let dy = 0;
    const speed = PLAYER_SPEED_KEYBOARD * (deltaTime / 16); // normalize for frame rate

    if (keysPressed.current.has('ArrowLeft')) dx -= speed;
    if (keysPressed.current.has('ArrowRight')) dx += speed;
    if (keysPressed.current.has('ArrowUp')) dy -= speed;
    if (keysPressed.current.has('ArrowDown')) dy += speed;

    if (dx !== 0 || dy !== 0) {
      playerRef.current.x = Math.max(0, Math.min(playerRef.current.x + dx, GAME_WIDTH - PLAYER_SIZE));
      playerRef.current.y = Math.max(0, Math.min(playerRef.current.y + dy, GAME_HEIGHT - PLAYER_SIZE));
    }
  };

  const checkLevelUp = () => {
    if (playerRef.current.enemiesDefeated >= ENEMIES_PER_LEVEL) {
      playerRef.current.level += 1;
      playerRef.current.enemiesDefeated = 0;
      // Heal player
      playerRef.current.hp = Math.min(playerRef.current.maxHp + 5, playerRef.current.hp + 3);
      
      showNotification(`LEVEL ${playerRef.current.level} REACHED! (+3 HP)`);
    }
  };

  const gameLoop = (time: number) => {
    const deltaTime = time - lastTimeRef.current;
    lastTimeRef.current = time;

    // 0. Update Player Input
    updatePlayerPosition(deltaTime);

    // 1. Update Player Type
    const timeSinceChange = time - lastTypeChangeRef.current;
    setNextChangeIn(Math.max(0, TYPE_CHANGE_RATE - timeSinceChange));
    
    if (timeSinceChange > TYPE_CHANGE_RATE) {
      const newType = getRandomShape();
      playerRef.current.type = newType;
      setPlayerType(newType); // Sync to UI
      lastTypeChangeRef.current = time;
    }

    // 2. Shooting
    if (time - lastShootRef.current > SHOOT_RATE) {
      bulletsRef.current.push({
        id: Math.random().toString(),
        x: playerRef.current.x + PLAYER_SIZE / 2 - BULLET_SIZE / 2,
        y: playerRef.current.y, // Shoot from top of player
        width: BULLET_SIZE,
        height: BULLET_SIZE,
        type: playerRef.current.type,
        vx: 0,
        vy: -10, // Bullet speed
        damage: 1
      });
      lastShootRef.current = time;
    }

    // 3. Spawning Enemies
    const elapsedGameTime = time - startTimeRef.current;
    const currentSpawnRate = Math.max(400, SPAWN_RATE - elapsedGameTime * 0.01);
    
    if (time - lastSpawnRef.current > currentSpawnRate) {
      const levelFactor = Math.pow(1.05, playerRef.current.level - 1);
      const baseSpeed = 0.4 * levelFactor;
      const acceleration = elapsedGameTime * 0.00003; 

      // 10% Chance to be a Bomb
      const isBomb = Math.random() < 0.1;
      const newType = isBomb ? Shape.Bomb : getRandomShape();

      enemiesRef.current.push({
        id: Math.random().toString(),
        x: Math.random() * (GAME_WIDTH - ENEMY_SIZE),
        y: -ENEMY_SIZE,
        width: ENEMY_SIZE,
        height: ENEMY_SIZE,
        type: newType,
        vx: 0,
        vy: baseSpeed + acceleration, 
        value: 10,
        hp: 3 // Default HP for 3-hit rule on same type
      });
      lastSpawnRef.current = time;
    }

    // 4. Update Physics & Collisions
    updateEntities(deltaTime);

    // 5. Check Game Over
    if (playerRef.current.hp <= 0) {
      gameOver();
      return; // Stop loop
    }

    // 6. Sync Score/HP to React State
    setCurrentScore(playerRef.current.score);
    setCurrentHp(playerRef.current.hp);
    setCurrentLevel(playerRef.current.level);
    setEnemiesDefeated(playerRef.current.enemiesDefeated);
    // Note: setCurrentCharges is handled in trigger function

    // 7. Record stats every second
    if (Math.floor(time / 1000) > scoreHistoryRef.current.length) {
        scoreHistoryRef.current.push({
            time: Math.floor((time - startTimeRef.current) / 1000),
            score: playerRef.current.score
        });
    }

    requestRef.current = requestAnimationFrame(gameLoop);
  };

  const updateEntities = (deltaTime: number) => {
    // A. Ultrasonic Wave Logic
    if (waveRef.current.active) {
      waveRef.current.y -= WAVE_SPEED * (deltaTime / 16);
      
      // Check collision with enemies
      for (let i = enemiesRef.current.length - 1; i >= 0; i--) {
        const e = enemiesRef.current[i];
        const eBottom = e.y + e.height;
        
        if (waveRef.current.y < eBottom && waveRef.current.y > e.y - 20) {
           createExplosion(e.x, e.y);
           enemiesRef.current.splice(i, 1);
           playerRef.current.score += 10;
           playerRef.current.enemiesDefeated++;
           checkLevelUp();
        }
      }

      // Deactivate if off screen
      if (waveRef.current.y < -50) {
        waveRef.current.active = false;
      }
    }

    // B. Explosions
    for (let i = explosionsRef.current.length - 1; i >= 0; i--) {
       explosionsRef.current[i].life -= 0.05 * (deltaTime / 16);
       if (explosionsRef.current[i].life <= 0) {
         explosionsRef.current.splice(i, 1);
       }
    }

    // C. Bullets
    bulletsRef.current.forEach(b => {
      b.y += b.vy * (deltaTime / 16);
    });
    // Remove off-screen bullets
    bulletsRef.current = bulletsRef.current.filter(b => b.y > -100);

    // D. Enemies
    enemiesRef.current.forEach(e => {
      e.y += e.vy * (deltaTime / 16);
    });

    // E. Check Bullet-Enemy Collisions
    for (let i = bulletsRef.current.length - 1; i >= 0; i--) {
      const b = bulletsRef.current[i];
      let bulletHit = false;

      for (let j = enemiesRef.current.length - 1; j >= 0; j--) {
        const e = enemiesRef.current[j];
        
        if (checkCollision(b, e)) {
          // Collision Detected
          bulletHit = true;
          
          if (e.type === Shape.Bomb) {
             // BOMB Logic: Any bullet destroys it and triggers AOE
             triggerBombEffect(e.x, e.y);
             enemiesRef.current.splice(j, 1);
             bulletsRef.current.splice(i, 1);
             playerRef.current.score += 20; 
             playerRef.current.enemiesDefeated++;
             checkLevelUp();
          } else {
             // RPS Logic
             const result = compareShapes(b.type, e.type);
             let damage = 0;

             if (result === 1) {
               // Bullet Wins (Effective) - Instant Kill
               damage = 3; 
             } else if (result === 0) {
               // Draw (Same Type) - 1 Damage (Takes 3 hits)
               damage = 1;
             } else {
               // Lose (Ineffective) - 0 Damage
               damage = 0;
             }

             e.hp -= damage;

             if (e.hp <= 0) {
                // Destroyed
                createExplosion(e.x, e.y);
                enemiesRef.current.splice(j, 1);
                playerRef.current.score += (result === 1 ? 100 : 50); // More points for efficient kills
                playerRef.current.enemiesDefeated++;
                checkLevelUp();
             }
             
             // Bullet is always consumed on hit
             bulletsRef.current.splice(i, 1);
          }
          
          if (bulletHit) break; 
        }
      }
    }

    // F. Check Player-Enemy Collisions
    for (let j = enemiesRef.current.length - 1; j >= 0; j--) {
      const e = enemiesRef.current[j];
      
      // Hit Player
      if (checkCollision(playerRef.current, e)) {
        createExplosion(e.x, e.y); // Explosion at impact

        if (e.type === Shape.Bomb) {
          // BOMB Logic: Heavy Damage (-5) but not instant death
          playerRef.current.hp -= 5;
          showNotification("BOMB HIT! -5 HP");
        } else {
          // RPS Logic
          const result = compareShapes(playerRef.current.type, e.type);
          
          if (result === 1) {
            // Win: +1 HP
            playerRef.current.hp = Math.min(playerRef.current.maxHp, playerRef.current.hp + 1);
            playerRef.current.score += 50; 
            playerRef.current.enemiesDefeated++;
            checkLevelUp();
          } else if (result === 0) {
            // Draw: -0.5 HP
            playerRef.current.hp -= 0.5;
          } else {
            // Lose: -1 HP
            playerRef.current.hp -= 1;
          }
        }
        
        enemiesRef.current.splice(j, 1); // Enemy destroyed on impact
        continue;
      }

      // Off Screen
      if (e.y > GAME_HEIGHT) {
        enemiesRef.current.splice(j, 1);
      }
    }
  };

  // Render Helpers with Percentages for Responsiveness
  const renderEntities = () => {
    const toPctX = (v: number) => `${(v / GAME_WIDTH) * 100}%`;
    const toPctY = (v: number) => `${(v / GAME_HEIGHT) * 100}%`;

    return (
      <>
        {/* Bullets */}
        {bulletsRef.current.map(b => (
          <div
            key={b.id}
            className="absolute flex items-center justify-center text-5xl"
            style={{
              left: toPctX(b.x),
              top: toPctY(b.y),
              width: toPctX(b.width),
              height: toPctY(b.height),
              willChange: 'top, left'
            }}
          >
            {getShapeEmoji(b.type)}
          </div>
        ))}

        {/* Enemies */}
        {enemiesRef.current.map(e => (
          <div
            key={e.id}
            className={`absolute flex items-center justify-center text-5xl rounded-full ${e.type === Shape.Bomb ? 'animate-pulse' : ''}`}
            style={{
              left: toPctX(e.x),
              top: toPctY(e.y),
              width: toPctX(e.width),
              height: toPctY(e.height),
              willChange: 'top, left',
              // Visual feedback for damage (opacity or scale)
              opacity: e.type !== Shape.Bomb ? (e.hp / 3) : 1
            }}
          >
            {getShapeEmoji(e.type)}
          </div>
        ))}

        {/* Explosions */}
        {explosionsRef.current.map(exp => (
          <div
            key={exp.id}
            className="absolute flex items-center justify-center text-6xl pointer-events-none"
            style={{
              left: toPctX(exp.x),
              top: toPctY(exp.y),
              width: toPctX(exp.size),
              height: toPctY(exp.size),
              opacity: exp.life,
              transform: `scale(${1 + (1 - exp.life)})`
            }}
          >
            💥
          </div>
        ))}

        {/* Ultrasonic Wave - Grainy Lines Effect */}
        {waveRef.current.active && (
           <div 
             className="absolute w-full z-10"
             style={{
                top: toPctY(waveRef.current.y),
                height: '60px', 
                transform: 'translateY(-50%)', 
             }}
           >
             {/* Glowing Core */}
             <div className="absolute inset-x-0 top-1/2 h-1 -mt-0.5 bg-white shadow-[0_0_20px_#fff,0_0_35px_#22d3ee] z-20"></div>
             
             {/* Grainy Field / Scanlines */}
             <div className="absolute inset-0 w-full h-full opacity-90 flex flex-col justify-between">
                <div className="w-full h-full bg-gradient-to-r from-cyan-500/0 via-cyan-400/40 to-cyan-500/0"
                     style={{
                        backgroundImage: 'repeating-linear-gradient(90deg, transparent 0px, transparent 2px, rgba(255,255,255,0.3) 3px)'
                     }}
                />
             </div>
           </div>
        )}

        {/* Player - Glass Material + Halo */}
        <div
          className="absolute flex items-center justify-center text-5xl rounded-2xl"
          style={{
            left: toPctX(playerRef.current.x),
            top: toPctY(playerRef.current.y),
            width: toPctX(playerRef.current.width),
            height: toPctY(playerRef.current.height),
            willChange: 'top, left',
            // Glassmorphism
            background: 'linear-gradient(135deg, rgba(255,255,255,0.1), rgba(255,255,255,0.05))',
            backdropFilter: 'blur(4px)',
            border: '1px solid rgba(255,255,255,0.3)',
            // Halo / Glow
            boxShadow: '0 0 15px rgba(56, 189, 248, 0.5), inset 0 0 5px rgba(255,255,255,0.2)',
            // Text glow
            textShadow: '0 0 10px rgba(255,255,255,0.8)'
          }}
        >
          {getShapeEmoji(playerType)}
        </div>
      </>
    );
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-slate-900 p-2 font-sans text-slate-100">
      
      {/* Header / HUD */}
      <div className="w-full max-w-[600px] mb-2 p-3 bg-slate-800 rounded-xl shadow-lg border border-slate-700 grid grid-cols-4 gap-2">
        {/* 1. Health & Level */}
        <div className="flex flex-col justify-center">
           <div className="flex items-center gap-1.5 text-red-400 font-bold text-lg leading-none mb-1">
             <Heart className="fill-current" size={18} />
             <span>{Math.ceil(currentHp)}</span>
           </div>
           <div className="flex items-center gap-1.5 text-blue-400 text-sm font-bold leading-none">
             <Swords size={16} />
             <span>Lv.{currentLevel}</span>
           </div>
        </div>
        
        {/* 2. Current Form & Progress */}
        <div className="col-span-2 flex flex-col items-center justify-center">
            <div className="flex items-center gap-2 mb-1">
                 <div className={`text-3xl ${getShapeColor(playerType)}`}>
                   {getShapeEmoji(playerType)}
                 </div>
                 {/* Change Timer */}
                 <div className="w-16 h-1 bg-slate-700 rounded-full overflow-hidden">
                   <div 
                      className="h-full bg-white transition-all duration-100 ease-linear"
                      style={{ width: `${(nextChangeIn / TYPE_CHANGE_RATE) * 100}%` }}
                   />
                 </div>
            </div>
            {/* Level Progress */}
            <div className="w-full max-w-[140px] flex items-center gap-1 text-[10px] text-slate-400">
                <span>{enemiesDefeated}/{ENEMIES_PER_LEVEL}</span>
                <div className="flex-1 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                    <div 
                        className="h-full bg-green-500 transition-all duration-300"
                        style={{ width: `${Math.min(100, (enemiesDefeated / ENEMIES_PER_LEVEL) * 100)}%` }}
                    />
                </div>
            </div>
        </div>

        {/* 3. Score & Charges */}
        <div className="flex flex-col items-end justify-center">
           <div className="flex items-center gap-1.5 text-yellow-400 font-bold text-lg leading-none mb-1">
             <Trophy className="fill-current" size={18} />
             <span>{currentScore}</span>
           </div>
           {/* Ultrasonic Charges */}
           <div className="flex items-center gap-1 text-purple-400 text-xs font-bold" title="Ultrasonic Charges (Spacebar)">
             <Zap size={12} className="fill-current" />
             <span>{currentCharges}</span>
           </div>
        </div>
      </div>

      {/* Game Container */}
      <div 
        ref={containerRef}
        className="relative overflow-hidden bg-slate-950 rounded-xl shadow-2xl border-2 border-slate-700 cursor-crosshair touch-none"
        style={{ 
          width: '100%', 
          maxWidth: `${GAME_WIDTH}px`, 
          aspectRatio: `${GAME_WIDTH}/${GAME_HEIGHT}`,
          maxHeight: '75vh' 
        }}
        onMouseMove={handleMouseMove}
        onTouchMove={handleTouchMove}
      >
        
        {/* In-Game Notifications */}
        {notification && (
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 z-30 pointer-events-none animate-bounce">
             <div className="bg-yellow-500 text-black px-4 py-2 rounded-lg font-black text-xl shadow-lg whitespace-nowrap border-2 border-white">
               {notification.text}
             </div>
          </div>
        )}

        {gameState === GameState.Start && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 z-10 backdrop-blur-sm p-6 text-center">
            <h1 className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-red-400 mb-2">RPS SHOOTER</h1>
            <p className="text-slate-300 mb-6 max-w-xs text-sm">
               Control your shape. Shoot matching enemies.
               <br/>
               <span className="text-purple-300 block my-1">PRESS SPACE for Ultrasonic Blast! (Max 5)</span>
               <span className="text-red-500 font-bold block">Beware of Bombs 💣 (-5 HP)!</span>
               <span className="text-yellow-400 font-bold mt-2 block">✊ &gt; ✌️ &nbsp;|&nbsp; ✌️ &gt; ✋ &nbsp;|&nbsp; ✋ &gt; ✊</span>
            </p>
            {highScore > 0 && (
              <div className="mb-6 px-4 py-2 bg-slate-800 rounded-lg border border-slate-600">
                <span className="text-slate-400 text-xs uppercase tracking-widest">High Score</span>
                <div className="text-2xl font-bold text-yellow-400">{highScore}</div>
              </div>
            )}
            <button 
              onClick={startGame}
              className="group relative px-8 py-4 bg-white text-slate-900 font-bold text-xl rounded-full hover:scale-105 transition-transform active:scale-95"
            >
              <div className="absolute inset-0 bg-blue-500 rounded-full blur opacity-20 group-hover:opacity-40 transition-opacity"></div>
              <span className="relative flex items-center gap-2">
                <Play size={24} className="fill-current" /> START MISSION
              </span>
            </button>
          </div>
        )}

        {gameState === GameState.GameOver && (
          <div className="absolute inset-0 flex flex-col bg-slate-900/95 z-20 backdrop-blur-md overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center">
                <h2 className="text-3xl font-bold text-white mb-1">MISSION FAILED</h2>
                <div className="text-sm text-slate-400 mb-6">Level {currentLevel} • {currentScore} Points</div>
                
                {/* Current Stats */}
                <div className="w-full max-w-xs grid grid-cols-2 gap-4 mb-8">
                   <div className="bg-slate-800 p-4 rounded-xl text-center border border-slate-700">
                      <div className="text-xs text-slate-500 uppercase font-bold">Score</div>
                      <div className="text-3xl font-black text-yellow-400">{currentScore}</div>
                   </div>
                   <div className="bg-slate-800 p-4 rounded-xl text-center border border-slate-700">
                      <div className="text-xs text-slate-500 uppercase font-bold">High Score</div>
                      <div className="text-3xl font-black text-white">{highScore}</div>
                   </div>
                </div>

                {/* Chart */}
                <div className="w-full h-24 mb-6">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={stats.scoreHistory}>
                      <Line type="monotone" dataKey="score" stroke="#fbbf24" strokeWidth={3} dot={false} />
                      <XAxis hide />
                      <YAxis hide domain={['dataMin', 'dataMax']} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                {/* History Table */}
                <div className="w-full max-w-sm bg-slate-800 rounded-xl overflow-hidden border border-slate-700 mb-8">
                   <div className="px-4 py-2 bg-slate-700/50 text-xs font-bold text-slate-300 uppercase flex justify-between items-center">
                     <span className="flex items-center gap-1"><History size={12}/> Recent Missions</span>
                   </div>
                   <div className="max-h-32 overflow-y-auto divide-y divide-slate-700">
                     {gameHistory.map((rec) => (
                       <div key={rec.id} className="px-4 py-2 flex justify-between items-center text-sm">
                          <span className="text-slate-400">{rec.date}</span>
                          <div className="flex items-center gap-3">
                             <span className="text-blue-400 text-xs font-bold">Lv.{rec.level}</span>
                             <span className="font-bold text-white w-12 text-right">{rec.score}</span>
                          </div>
                       </div>
                     ))}
                     {gameHistory.length === 0 && (
                        <div className="p-4 text-center text-slate-500 text-xs">No previous records</div>
                     )}
                   </div>
                </div>
            </div>

            <div className="p-4 bg-slate-900 border-t border-slate-800 flex justify-center pb-8">
                <button 
                  onClick={startGame}
                  className="flex items-center gap-2 px-8 py-4 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg transition-colors shadow-lg shadow-blue-900/20"
                >
                  <RotateCcw size={20} /> TRY AGAIN
                </button>
            </div>
          </div>
        )}

        {/* Game World Layer */}
        {renderEntities()}

      </div>

      <div className="mt-2 text-[10px] text-slate-500 max-w-[500px] text-center">
         <p>Controls: Arrow Keys to Move • <span className="text-purple-400 font-bold">Spacebar</span> for Ultrasonic</p>
         <p className="mt-1">
           <span className="text-green-400">WIN: +HP</span> • 
           <span className="text-yellow-400"> DRAW: -0.5HP</span> • 
           <span className="text-red-400"> LOSE: -1HP</span>
         </p>
         <p className="mt-1 font-bold text-slate-300">Same type requires 3 shots!</p>
         <p className="text-red-500 font-bold">Destroy Bombs 💣 to wipe out nearby enemies!</p>
      </div>
    </div>
  );
};

export default Game;