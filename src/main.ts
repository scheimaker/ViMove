import * as THREE from 'three'
import { initPoseCapture } from './core/pose-capture'
import { update as updateMotionDetector, startCalibration, onSwipe, isCalibrated } from './core/motion-detector'
import type { SwipeEvent } from './core/types'
import { preloadFruits } from './game/fruit-models'
import { 
  initPhysics, 
  stepPhysics, 
  cleanupOffscreenBodies, 
  getActiveBodies,
  isPhysicsReady 
} from './game/physics'
import { 
  initSpawner, 
  startSpawning,
  stopSpawning, 
  updateSpawner,
  removeFruit 
} from './game/spawner'
import {
  initCutter,
  handleSwipe,
  checkDroppedFruits,
  onCut,
  onMiss,
  onDropped,
  checkFingerCollision
} from './game/cutter'
import { 
  initScoring, 
  recordCut, 
  recordDrop, 
  updateCombo,
  saveHighScore,
  loadHighScore,
  type ScoreState 
} from './game/scoring'
import { initUIOverlay, updateScore, updateCombo as updateComboUI, updateLives, showGameOver, hideGameOver, onRestart } from './game/ui-overlay'
import { initParticles, createJuiceSplash, updateParticles } from './game/particles'
import { initBladeTrail, updateBladeTrail } from './game/blade-trail'
import { poseBuffer } from './core/pose-buffer'
import { 
  GameState,
  transitionTo,
  onStateEnter,
  isInState
} from './game/state-machine'
import { 
  initAudio, 
  playSlice, 
  playSplat, 
  playCombo,
  playGameOver,
  toggleMute 
} from './game/audio'

// ============================================================================
// Game State
// ============================================================================

interface InternalGameState {
  isRunning: boolean
  lastFrameTime: number
  lastFpsUpdateTime: number
  frameCount: number
  fps: number
  deltaTime: number
  scoreState: ScoreState
  wasTracking: boolean
  trackingLostTime: number
}

const gameState: InternalGameState = {
  isRunning: true,
  lastFrameTime: Date.now(),
  lastFpsUpdateTime: Date.now(),
  frameCount: 0,
  fps: 0,
  deltaTime: 0,
  scoreState: initScoring(),
  wasTracking: true,
  trackingLostTime: 0,
}

// ============================================================================
// Three.js Scene Setup
// ============================================================================

const canvas = document.getElementById('canvas') as HTMLCanvasElement
const fpsCounter = document.getElementById('fps-counter') as HTMLDivElement
const swipeDebugCanvas = document.querySelector('[data-testid="swipe-debug"]') as HTMLCanvasElement
const menuOverlay = document.getElementById('menu-overlay') as HTMLDivElement
const menuHighScoreValue = document.getElementById('menu-high-score-value') as HTMLSpanElement
const startBtn = document.getElementById('start-btn') as HTMLButtonElement
const trackingLostOverlay = document.querySelector('[data-testid="tracking-lost"]') as HTMLDivElement
const muteBtn = document.getElementById('mute-btn') as HTMLButtonElement

if (swipeDebugCanvas) {
  swipeDebugCanvas.width = window.innerWidth
  swipeDebugCanvas.height = window.innerHeight
}

// Scene, Camera, Renderer
const scene = new THREE.Scene()
scene.background = new THREE.Color(0x1a1a1a)

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
)
camera.position.z = 5

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
renderer.setSize(window.innerWidth, window.innerHeight)
renderer.setPixelRatio(window.devicePixelRatio)

const ambientLight = new THREE.AmbientLight(0xffffff, 0.4)
scene.add(ambientLight)

const keyLight = new THREE.DirectionalLight(0xffffff, 0.8)
keyLight.position.set(0, 10, 10)
scene.add(keyLight)

const rimLight = new THREE.DirectionalLight(0x88ccff, 0.4)
rimLight.position.set(0, 5, -10)
scene.add(rimLight)

// ============================================================================
// WebGL Context Handlers
// ============================================================================

canvas.addEventListener('webglcontextlost', (event: Event) => {
  event.preventDefault()
  console.warn('[WebGL] Context lost')
  gameState.isRunning = false
})

canvas.addEventListener('webglcontextrestored', () => {
  console.log('[WebGL] Context restored')
  gameState.isRunning = true
  gameState.lastFrameTime = Date.now()
})

// ============================================================================
// Visibility Change Handler
// ============================================================================

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    console.log('[Game] Tab hidden - pausing game loop')
    gameState.isRunning = false
  } else {
    console.log('[Game] Tab visible - resuming game loop')
    gameState.isRunning = true
    gameState.lastFrameTime = Date.now()
  }
})

// ============================================================================
// Window Resize Handler
// ============================================================================

window.addEventListener('resize', () => {
  const width = window.innerWidth
  const height = window.innerHeight

  camera.aspect = width / height
  camera.updateProjectionMatrix()

  renderer.setSize(width, height)
})

// ============================================================================
// Audio Mute Toggle (M key)
// ============================================================================

window.addEventListener('keydown', (event) => {
  if (event.key === 'm' || event.key === 'M') {
    toggleMute()
    updateMuteButtonState()
  }
})

// Mute button click handler
if (muteBtn) {
  muteBtn.addEventListener('click', () => {
    toggleMute()
    updateMuteButtonState()
  })
}

function updateMuteButtonState(): void {
  if (!muteBtn) return
  
  const isMuted = (window as any).__audioMuted || false
  if (isMuted) {
    muteBtn.textContent = '🔇 Muted'
    muteBtn.classList.add('muted')
  } else {
    muteBtn.textContent = '🔊 Sound'
    muteBtn.classList.remove('muted')
  }
}

// ============================================================================
// Game Loop (Fixed Timestep: 50ms = 20 FPS target)
// ============================================================================

const FIXED_TIMESTEP = 50 // milliseconds (20 FPS design target)
let accumulator = 0

function gameLoop() {
  requestAnimationFrame(gameLoop)

  if (!gameState.isRunning) {
    return
  }

  const now = Date.now()
  const deltaTime = now - gameState.lastFrameTime
  gameState.lastFrameTime = now

  accumulator += deltaTime

  // Fixed timestep updates
  while (accumulator >= FIXED_TIMESTEP) {
    update(FIXED_TIMESTEP / 1000) // Convert to seconds
    accumulator -= FIXED_TIMESTEP
  }

  // Render
  render()

  // Update FPS counter
  updateFpsCounter()
}

const FRUIT_COLORS: Record<string, number> = {
  apple: 0xff3333,
  orange: 0xff8800,
  watermelon: 0x33aa33,
  banana: 0xffee00,
  pineapple: 0xddaa00,
}

function update(dt: number) {
  updateMotionDetector()

  if (isInState(GameState.CALIBRATION) && isCalibrated()) {
    transitionTo(GameState.PLAYING)
  }

  if (isInState(GameState.PLAYING) && gameState.scoreState.gameOver) {
    transitionTo(GameState.GAME_OVER)
  }

  if (isInState(GameState.PLAYING)) {
    handleTrackingState()
  }

  if (isInState(GameState.PLAYING)) {
    gameState.scoreState = updateCombo(gameState.scoreState, dt)

    stepPhysics(dt)

    const activeBodies = getActiveBodies()
    updateSpawner(activeBodies)

    checkDroppedFruits()

    const removedBodies = cleanupOffscreenBodies(-10)
    for (const body of removedBodies) {
      removeFruit(body, scene)
    }
  }

  if (isInState(GameState.PLAYING)) {
    updateParticles(dt)
    updateBladeTrailFromPose()
  } else {
    updateBladeTrail(null)
  }
}

function handleTrackingState(): void {
  const isTracking = poseBuffer.isTracking()
  
  if (!isTracking && gameState.wasTracking) {
    console.log('[Game] Tracking lost - pausing spawning')
    stopSpawning()
    showTrackingLost()
    gameState.trackingLostTime = Date.now()
  } else if (isTracking && !gameState.wasTracking) {
    const lostDuration = Date.now() - gameState.trackingLostTime
    console.log(`[Game] Tracking regained after ${lostDuration}ms - resuming spawning`)
    startSpawning()
    hideTrackingLost()
  }
  
  gameState.wasTracking = isTracking
}

function updateBladeTrailFromPose(): void {
  const pose = poseBuffer.getLatest()
  const RIGHT_INDEX_FINGER = 20
  if (pose && pose.landmarks[RIGHT_INDEX_FINGER]) {
    const finger = pose.landmarks[RIGHT_INDEX_FINGER]
    if (finger.visibility && finger.visibility > 0.5) {
      const worldPos = new THREE.Vector3(
        (finger.x * 2 - 1) * 10,
        (0.5 - finger.y) * 10,
        0
      )
      updateBladeTrail(worldPos)
      
      // Direct finger collision check (like open source fruit-ninja)
      if (isInState(GameState.PLAYING)) {
        checkFingerCollision(finger.x, finger.y)
      }
    } else {
      updateBladeTrail(null)
    }
  } else {
    updateBladeTrail(null)
  }
}

function render() {
  renderer.render(scene, camera)
}

function updateFpsCounter() {
  gameState.frameCount++

  const now = Date.now()
  const elapsed = now - gameState.lastFpsUpdateTime

  // Update FPS every 500ms
  if (elapsed >= 500) {
    gameState.fps = Math.round((gameState.frameCount * 1000) / elapsed)
    gameState.frameCount = 0
    gameState.lastFpsUpdateTime = now
    fpsCounter.textContent = `FPS: ${gameState.fps}`
  }
}

// ============================================================================
// Initialization
// ============================================================================

async function init() {
  console.log('[Init] ViMove - Fruit Ninja with Pose Estimation')
  console.log('[Init] Canvas:', canvas.width, 'x', canvas.height)
  console.log('[Init] WebGL Renderer:', renderer.getContext().getParameter(renderer.getContext().VERSION))
  console.log('[Init] Starting game loop...')

  gameLoop()

  initUIOverlay()
  initParticles(scene)
  initBladeTrail(scene)
  initAudio()

  gameState.scoreState.highScore = loadHighScore()

  setupStateMachineTransitions()

  console.log('[Init] Loading fruit models...')
  await preloadFruits()
  showAssetsLoaded()

  console.log('[Init] Initializing physics...')
  await initPhysics()
  
  if (isPhysicsReady()) {
    showPhysicsReady()
    console.log('[Init] Physics ready')
    
    initSpawner(scene)
    console.log('[Init] Spawner initialized')

    initCutter(scene, camera)
    console.log('[Init] Cutter initialized')

    setupGameCallbacks()
  } else {
    console.error('[Init] Physics initialization failed')
  }

  console.log('[Init] Initializing pose capture...')
  try {
    await initPoseCapture()
    console.log('[Init] Pose capture ready')

    onSwipe((event: SwipeEvent) => {
      if (isInState(GameState.PLAYING)) {
        console.log('[Game] Swipe detected:', event)
        handleSwipe(event)
      }
    })

    transitionTo(GameState.MENU)
  } catch (error) {
    console.error('[Init] Pose capture initialization failed:', error)
  }
}

function setupStateMachineTransitions(): void {
  onStateEnter(GameState.MENU, () => {
    console.log('[StateMachine] Entered MENU state')
    showMenu()
    if (menuHighScoreValue) {
      menuHighScoreValue.textContent = String(gameState.scoreState.highScore)
    }
  })

  onStateEnter(GameState.CALIBRATION, () => {
    console.log('[StateMachine] Entered CALIBRATION state')
    hideMenu()
    hideGameOver()
    resetGameState()
    startCalibration()
  })

  onStateEnter(GameState.PLAYING, () => {
    console.log('[StateMachine] Entered PLAYING state')
    startSpawning()
    gameState.wasTracking = true
  })

  onStateEnter(GameState.GAME_OVER, () => {
    console.log('[StateMachine] Entered GAME_OVER state')
    stopSpawning()
    showGameOver(gameState.scoreState.score, gameState.scoreState.highScore)
    playGameOver()
  })

  startBtn?.addEventListener('click', () => {
    console.log('[UI] Start button clicked')
    transitionTo(GameState.CALIBRATION)
  })

  onRestart(() => {
    console.log('[UI] Restart button clicked')
    transitionTo(GameState.CALIBRATION)
  })
}

function setupGameCallbacks(): void {
  onCut((event) => {
    if (!isInState(GameState.PLAYING)) return

    console.log('[Game] Cut:', event.fruitType)
    gameState.scoreState = recordCut(gameState.scoreState, 1)
    
    const displayScore = gameState.scoreState.score
    updateScore(displayScore)
    updateComboUI(gameState.scoreState.combo)
    
    if (gameState.scoreState.score > gameState.scoreState.highScore) {
      gameState.scoreState.highScore = gameState.scoreState.score
      saveHighScore(gameState.scoreState.score)
    }

    const color = FRUIT_COLORS[event.fruitType] || 0xffffff
    createJuiceSplash(event.position, color)

    // Play audio effects
    playSlice()
    playSplat()

    // Play combo sound if combo increased
    if (gameState.scoreState.combo > 1) {
      playCombo()
    }
  })

  onMiss((event) => {
    if (!isInState(GameState.PLAYING)) return
    console.log('[Game] Miss at:', event.position)
    // playMiss() // Disabled - too annoying when detection is sensitive
  })

  onDropped((event) => {
    if (!isInState(GameState.PLAYING)) return
    
    console.log('[Game] Dropped:', event.fruitType)
    gameState.scoreState = recordDrop(gameState.scoreState)
    updateLives(gameState.scoreState.lives)
  })
}

function showAssetsLoaded(): void {
  const element = document.querySelector('[data-testid="assets-loaded"]')
  if (element) {
    ;(element as HTMLElement).style.display = 'block'
  }
}

function showPhysicsReady(): void {
  const element = document.querySelector('[data-testid="physics-ready"]')
  if (element) {
    ;(element as HTMLElement).style.display = 'block'
  }
}

function showTrackingLost(): void {
  if (trackingLostOverlay) {
    trackingLostOverlay.style.display = 'block'
  }
}

function hideTrackingLost(): void {
  if (trackingLostOverlay) {
    trackingLostOverlay.style.display = 'none'
  }
}

function showMenu(): void {
  if (menuOverlay) {
    menuOverlay.style.display = 'flex'
  }
}

function hideMenu(): void {
  if (menuOverlay) {
    menuOverlay.style.display = 'none'
  }
}

function resetGameState(): void {
  gameState.scoreState = initScoring()
  gameState.scoreState.highScore = loadHighScore()
  updateScore(0)
  updateComboUI(0)
  updateLives(gameState.scoreState.lives)
  hideGameOver()
}

init()
