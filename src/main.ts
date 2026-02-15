import * as THREE from 'three'
import { initPoseCapture } from './core/pose-capture'
import { update as updateMotionDetector, startCalibration, onSwipe } from './core/motion-detector'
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
  updateSpawner,
  removeFruit 
} from './game/spawner'
import {
  initCutter,
  handleSwipe,
  checkDroppedFruits,
  onCut,
  onMiss,
  onDropped
} from './game/cutter'

// ============================================================================
// Game State
// ============================================================================

interface GameState {
  isRunning: boolean
  lastFrameTime: number
  lastFpsUpdateTime: number
  frameCount: number
  fps: number
  deltaTime: number
}

const gameState: GameState = {
  isRunning: true,
  lastFrameTime: Date.now(),
  lastFpsUpdateTime: Date.now(),
  frameCount: 0,
  fps: 0,
  deltaTime: 0,
}

// ============================================================================
// Three.js Scene Setup
// ============================================================================

const canvas = document.getElementById('canvas') as HTMLCanvasElement
const fpsCounter = document.getElementById('fps-counter') as HTMLDivElement
const swipeDebugCanvas = document.querySelector('[data-testid="swipe-debug"]') as HTMLCanvasElement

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

const ambientLight = new THREE.AmbientLight(0xffffff, 0.6)
scene.add(ambientLight)

const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8)
directionalLight.position.set(5, 5, 5)
directionalLight.castShadow = true
scene.add(directionalLight)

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

function update(dt: number) {
  stepPhysics(dt)

  const activeBodies = getActiveBodies()
  updateSpawner(activeBodies)

  checkDroppedFruits()

  const removedBodies = cleanupOffscreenBodies(-10)
  for (const body of removedBodies) {
    removeFruit(body, scene)
  }

  updateMotionDetector()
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

  console.log('[Init] Loading fruit models...')
  await preloadFruits()
  showAssetsLoaded()

  console.log('[Init] Initializing physics...')
  await initPhysics()
  
  if (isPhysicsReady()) {
    showPhysicsReady()
    console.log('[Init] Physics ready')
    
    initSpawner(scene)
    startSpawning()
    console.log('[Init] Spawner started')

    initCutter(scene, camera)
    console.log('[Init] Cutter initialized')

    onCut((event) => {
      console.log('[Game] Cut:', event.fruitType)
    })

    onMiss((event) => {
      console.log('[Game] Miss at:', event.position)
    })

    onDropped((event) => {
      console.log('[Game] Dropped:', event.fruitType)
    })
  } else {
    console.error('[Init] Physics initialization failed')
  }

  console.log('[Init] Initializing pose capture...')
  try {
    await initPoseCapture()
    console.log('[Init] Pose capture ready')

    onSwipe((event: SwipeEvent) => {
      console.log('[Game] Swipe detected:', event)
      handleSwipe(event)
    })

    setTimeout(() => {
      console.log('[Init] Starting calibration...')
      startCalibration()
    }, 2000)
  } catch (error) {
    console.error('[Init] Pose capture initialization failed:', error)
  }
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

init()
