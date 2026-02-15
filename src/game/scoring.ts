export interface ScoreState {
  score: number
  combo: number
  comboTimer: number
  lives: number
  highScore: number
  level: number
  gameOver: boolean
}

const COMBO_TIMEOUT = 1.0
const MAX_COMBO = 5
const BASE_SCORE = 10
const POINTS_PER_LEVEL = 500
const INITIAL_SPAWN_INTERVAL = 1000
const MIN_SPAWN_INTERVAL = 300
const LEVEL_SPAWN_REDUCTION = 100
const INITIAL_LIVES = 3

export function initScoring(): ScoreState {
  return {
    score: 0,
    combo: 0,
    comboTimer: 0,
    lives: INITIAL_LIVES,
    highScore: 0,
    level: 1,
    gameOver: false,
  }
}

export function recordCut(state: ScoreState, multiCut: number): ScoreState {
  if (state.gameOver) return state

  const newCombo = Math.min(state.combo + 1, MAX_COMBO)
  const comboMultiplier = newCombo
  const multiCutBonus = multiCut > 1 ? 1 + (0.5 * (multiCut - 1)) : 1
  const pointsEarned = Math.floor(BASE_SCORE * comboMultiplier * multiCutBonus)

  const newScore = state.score + pointsEarned
  const newLevel = Math.floor(newScore / POINTS_PER_LEVEL) + 1

  return {
    ...state,
    score: newScore,
    combo: newCombo,
    comboTimer: COMBO_TIMEOUT,
    level: newLevel,
  }
}

export function recordDrop(state: ScoreState): ScoreState {
  if (state.gameOver) return state

  // Lives system disabled - game no longer ends when fruits are dropped
  // This allows continuous play while detection accuracy is being tuned
  return {
    ...state,
    // lives: state.lives - 1,  // DISABLED
    combo: 0,
    comboTimer: 0,
    gameOver: false,  // NEVER trigger game over from drops
  }
}

export function updateCombo(state: ScoreState, deltaTime: number): ScoreState {
  if (state.gameOver || state.combo === 0) return state

  const newTimer = state.comboTimer - deltaTime
  if (newTimer <= 0) {
    return { ...state, combo: 0, comboTimer: 0 }
  }
  return { ...state, comboTimer: newTimer }
}

export function saveHighScore(score: number): void {
  try {
    localStorage.setItem('vimove_highscore', String(score))
  } catch (e) {
    console.warn('[Scoring] Failed to save high score:', e)
  }
}

export function loadHighScore(): number {
  try {
    const saved = localStorage.getItem('vimove_highscore')
    return saved ? parseInt(saved, 10) : 0
  } catch {
    return 0
  }
}

export function getSpawnInterval(level: number): number {
  return Math.max(MIN_SPAWN_INTERVAL, INITIAL_SPAWN_INTERVAL - ((level - 1) * LEVEL_SPAWN_REDUCTION))
}
