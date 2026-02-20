import * as THREE from 'three'
import { initPoseCapture } from './core/pose-capture'
import { update as updateMotionDetector, startCalibration, onSwipe, isCalibrated } from './core/motion-detector'
import type { SwipeEvent } from './core/types'
import { loadFruitModels } from './game/fruit-models'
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
  checkDualBladeCollision,
  fingerToWorld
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
import { initAvatar, updateAvatar, updateAvatarAnimation, showAvatar } from './game/avatar'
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

// Create beautiful gradient background
const bgCanvas = document.createElement('canvas')
bgCanvas.width = 1920
bgCanvas.height = 1080
const bgCtx = bgCanvas.getContext('2d')!

// Multi-layer gradient for depth
// Base layer - dark blue to purple
const baseGradient = bgCtx.createLinearGradient(0, 0, 1920, 1080)
baseGradient.addColorStop(0, '#0a0a1a')
baseGradient.addColorStop(0.3, '#1a0a2e')
baseGradient.addColorStop(0.6, '#16213e')
baseGradient.addColorStop(1, '#0f0f23')
bgCtx.fillStyle = baseGradient
bgCtx.fillRect(0, 0, 1920, 1080)

// Add radial glow in center
const radialGradient = bgCtx.createRadialGradient(960, 540, 0, 960, 540, 800)
radialGradient.addColorStop(0, 'rgba(100, 50, 150, 0.3)')
radialGradient.addColorStop(0.5, 'rgba(50, 30, 100, 0.15)')
radialGradient.addColorStop(1, 'rgba(0, 0, 0, 0)')
bgCtx.fillStyle = radialGradient
bgCtx.fillRect(0, 0, 1920, 1080)

// Add some stars
bgCtx.fillStyle = 'rgba(255, 255, 255, 0.5)'
for (let i = 0; i < 100; i++) {
  const x = Math.random() * 1920
  const y = Math.random() * 1080
  const size = Math.random() * 2 + 0.5
  bgCtx.beginPath()
  bgCtx.arc(x, y, size, 0, Math.PI * 2)
  bgCtx.fill()
}

// Create texture and apply
const bgTexture = new THREE.CanvasTexture(bgCanvas)
scene.background = bgTexture

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
)
camera.position.z = 5

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
renderer.setClearColor(0x000000, 0)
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

// Blade visuals for left and right hands
let leftBlade: THREE.Mesh | null = null
let rightBlade: THREE.Mesh | null = null

function createBlade(): THREE.Mesh {
  const bladeGroup = new THREE.Group()

  // === HANDLE ===
  // Longer, more detailed handle
  const handleGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.6, 8)
  const handleMat = new THREE.MeshStandardMaterial({ 
    color: 0x2a1a0a,
    roughness: 0.8
  })
  const handle = new THREE.Mesh(handleGeo, handleMat)
  handle.rotation.z = Math.PI / 2
  handle.position.x = -0.1
  bladeGroup.add(handle)

  // Handle wrap (tsuka-ito style)
  for (let i = 0; i < 6; i++) {
    const wrapGeo = new THREE.TorusGeometry(0.07, 0.015, 8, 16)
    const wrapMat = new THREE.MeshStandardMaterial({ color: 0x8B0000 })
    const wrap = new THREE.Mesh(wrapGeo, wrapMat)
    wrap.rotation.y = Math.PI / 2
    wrap.position.x = -0.35 + i * 0.1
    bladeGroup.add(wrap)
  }

  // Guard (tsuba)
  const guardGeo = new THREE.BoxGeometry(0.08, 0.25, 0.15)
  const guardMat = new THREE.MeshStandardMaterial({ 
    color: 0xffd700,
    metalness: 0.9,
    roughness: 0.2
  })
  const guard = new THREE.Mesh(guardGeo, guardMat)
  guard.position.x = 0.2
  bladeGroup.add(guard)

  // === BLADE ===
  // Main blade body - longer and tapered
  const bladeShape = new THREE.Shape()
  bladeShape.moveTo(0, 0)
  bladeShape.lineTo(1.8, 0)  // Length of blade
  bladeShape.lineTo(1.9, 0.02)  // Tip point
  bladeShape.lineTo(1.8, 0)
  bladeShape.lineTo(0, 0)
  bladeShape.lineTo(0, -0.08)  // Back edge
  bladeShape.lineTo(1.5, -0.06)
  bladeShape.lineTo(1.8, -0.02)
  bladeShape.lineTo(1.9, 0)
  bladeShape.lineTo(0, 0)

  const extrudeSettings = {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2
  }

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, extrudeSettings)
  const bladeMat = new THREE.MeshStandardMaterial({ 
    color: 0xe8e8e8,
    metalness: 0.95,
    roughness: 0.1,
    envMapIntensity: 1.5
  })
  const blade = new THREE.Mesh(bladeGeo, bladeMat)
  blade.position.x = 0.2
  blade.position.z = -0.02
  bladeGroup.add(blade)

  // Blade edge highlight (shinogi line)
  const edgeGeo = new THREE.BoxGeometry(1.7, 0.005, 0.045)
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xffffff })
  const edge = new THREE.Mesh(edgeGeo, edgeMat)
  edge.position.x = 1.05
  edge.position.y = 0.01
  bladeGroup.add(edge)

  // === GLOW EFFECT ===
  const glowGeo = new THREE.BoxGeometry(1.9, 0.15, 0.08)
  const glowMat = new THREE.MeshBasicMaterial({ 
    color: 0x00ffff,
    transparent: true,
    opacity: 0.2
  })
  const glow = new THREE.Mesh(glowGeo, glowMat)
  glow.position.x = 1.1
  bladeGroup.add(glow)

  // Outer glow
  const outerGlowGeo = new THREE.BoxGeometry(2.0, 0.25, 0.12)
  const outerGlowMat = new THREE.MeshBasicMaterial({ 
    color: 0x00aaff,
    transparent: true,
    opacity: 0.1
  })
  const outerGlow = new THREE.Mesh(outerGlowGeo, outerGlowMat)
  outerGlow.position.x = 1.1
  bladeGroup.add(outerGlow)

  const mesh = new THREE.Mesh()
  mesh.add(bladeGroup)
  return mesh
}

function calculateHandAngle(fingerTip: { x: number, y: number }, wrist: { x: number, y: number }): number {
  // Calculate angle from wrist to finger tip
  const dx = fingerTip.x - wrist.x
  const dy = fingerTip.y - wrist.y
  // atan2 returns angle in radians, convert to sword rotation
  // Note: Screen Y is inverted, so we negate dy
  const angle = Math.atan2(-dy, dx)
  return angle
}

function initBlades() {
  leftBlade = createBlade()
  rightBlade = createBlade()
  scene.add(leftBlade)
  scene.add(rightBlade)
  leftBlade.visible = false
  rightBlade.visible = false
}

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

  updateAvatarAnimation(dt * 1000)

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
    updateParticles(dt * 1000)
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
  if (!pose) {
    updateBladeTrail(null)
    if (leftBlade) leftBlade.visible = false
    if (rightBlade) rightBlade.visible = false
    return
  }

  if (isInState(GameState.PLAYING)) {
    updateAvatar(pose.landmarks)
  }

  const LEFT_INDEX_FINGER = 19
  const RIGHT_INDEX_FINGER = 20
  const LEFT_WRIST = 15
  const RIGHT_WRIST = 16

  const leftFinger = pose.landmarks[LEFT_INDEX_FINGER]
  const rightFinger = pose.landmarks[RIGHT_INDEX_FINGER]
  const leftWrist = pose.landmarks[LEFT_WRIST]
  const rightWrist = pose.landmarks[RIGHT_WRIST]

  let leftVisible = false
  let rightVisible = false

  if (leftFinger && leftFinger.visibility && leftFinger.visibility > 0.5 &&
      leftWrist && leftWrist.visibility && leftWrist.visibility > 0.5) {
    const mirroredX = 1 - leftFinger.x
    const wp = fingerToWorld(mirroredX, leftFinger.y)
    if (leftBlade) {
      leftBlade.position.set(wp.x, wp.y, 0)
      const handAngle = calculateHandAngle(
        { x: 1 - leftFinger.x, y: leftFinger.y },
        { x: 1 - leftWrist.x, y: leftWrist.y }
      )
      const bladeGroup = leftBlade.children[0]
      if (bladeGroup) {
        bladeGroup.rotation.z = handAngle
      }
      leftVisible = true
    }
  }

  if (rightFinger && rightFinger.visibility && rightFinger.visibility > 0.5 &&
      rightWrist && rightWrist.visibility && rightWrist.visibility > 0.5) {
    const mirroredX = 1 - rightFinger.x
    const wp = fingerToWorld(mirroredX, rightFinger.y)
    if (rightBlade) {
      rightBlade.position.set(wp.x, wp.y, 0)
      const handAngle = calculateHandAngle(
        { x: 1 - rightFinger.x, y: rightFinger.y },
        { x: 1 - rightWrist.x, y: rightWrist.y }
      )
      const bladeGroup = rightBlade.children[0]
      if (bladeGroup) {
        bladeGroup.rotation.z = handAngle
      }
      rightVisible = true
    }
    const trailPos = new THREE.Vector3(wp.x, wp.y, 0)
    updateBladeTrail(trailPos)
  } else {
    updateBladeTrail(null)
  }

  if (isInState(GameState.PLAYING)) {
    const lx = leftVisible && leftFinger ? 1 - leftFinger.x : 0
    const ly = leftVisible && leftFinger ? leftFinger.y : 0
    const rx = rightVisible && rightFinger ? 1 - rightFinger.x : 0
    const ry = rightVisible && rightFinger ? rightFinger.y : 0

    if (leftVisible || rightVisible) {
      checkDualBladeCollision(lx, ly, rx, ry)
    }
  }

  if (leftBlade) leftBlade.visible = false
  if (rightBlade) rightBlade.visible = false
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
  const loadingOverlay = document.createElement('div')
  loadingOverlay.id = 'loading-overlay'
  loadingOverlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0,0,0,0.9);
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    z-index: 99999;
    color: white;
    font-family: Arial, sans-serif;
  `
  loadingOverlay.innerHTML = '<h2>Loading ViMove...</h2><div id="loading-status">Starting...</div>'
  document.body.appendChild(loadingOverlay)
  
  const statusDiv = document.getElementById('loading-status')!
  
  const updateStatus = (msg: string) => {
    statusDiv.textContent = msg
    console.log('[Init]', msg)
  }
  
  updateStatus('Starting initialization...')
  console.log('[Init] ========== STARTING INITIALIZATION ==========')
  console.log('[Init] ViMove - Fruit Ninja with Pose Estimation')
  console.log('[Init] Canvas:', canvas.width, 'x', canvas.height)
  console.log('[Init] WebGL Renderer:', renderer.getContext().getParameter(renderer.getContext().VERSION))

  updateStatus('Starting game loop...')
  gameLoop()

  updateStatus('Initializing UI...')
  initUIOverlay()

  updateStatus('Initializing particles...')
  initParticles(scene)

  updateStatus('Initializing blade trail...')
  initBladeTrail(scene)

  updateStatus('Initializing blades...')
  initBlades()
  
  // Load avatar in background (don't block)
  updateStatus('Loading avatar...')
  initAvatar(scene).then(() => {
    showAvatar()
    updateStatus('Avatar loaded')
  }).catch((error) => {
    console.error('[Init] Avatar load failed:', error)
  })

  updateStatus('Initializing audio...')
  initAudio()

  gameState.scoreState.highScore = loadHighScore()

  setupStateMachineTransitions()

  updateStatus('Loading fruit models...')
  await loadFruitModels()
  showAssetsLoaded()

  updateStatus('Initializing physics...')
  await initPhysics()
  
  if (isPhysicsReady()) {
    showPhysicsReady()
    
    initSpawner(scene)
    initCutter(scene, camera)
    setupGameCallbacks()
  } else {
    console.error('[Init] Physics initialization failed')
  }

  updateStatus('Initializing pose capture...')
  try {
    console.log('[Init] About to call initPoseCapture...')
    await initPoseCapture()
    updateStatus('Pose capture ready!')

    onSwipe((event: SwipeEvent) => {
      if (isInState(GameState.PLAYING)) {
        console.log('[Game] Swipe detected:', event)
        handleSwipe(event)
      }
    })

    updateStatus('Complete!')
    setTimeout(() => {
      loadingOverlay.remove()
    }, 500)

    transitionTo(GameState.MENU)
  } catch (error) {
    console.error('[Init] initPoseCapture FAILED:', error)
    
    updateStatus('Camera Error: ' + error)
    loadingOverlay.innerHTML = `
      <h2 style="color: #ff6b6b;">Camera Error</h2>
      <p style="margin: 20px; font-size: 16px; max-width: 500px; text-align: center;">${error}</p>
      <div style="display: flex; gap: 15px; justify-content: center; margin-top: 30px;">
        <button id="retry-btn" style="padding: 15px 30px; font-size: 18px; cursor: pointer; border-radius: 8px; border: none; background: #4CAF50; color: white;">Retry</button>
        <button id="play-without-camera-btn" style="padding: 15px 30px; font-size: 18px; cursor: pointer; border-radius: 8px; border: none; background: #ff9800; color: white;">Play Without Camera</button>
      </div>
    `
    
    const retryBtn = document.getElementById('retry-btn')
    const playWithoutCameraBtn = document.getElementById('play-without-camera-btn')
    
    if (retryBtn) {
      retryBtn.addEventListener('click', () => {
        console.log('[Init] User clicked Retry')
        location.reload()
      })
    }
    
    if (playWithoutCameraBtn) {
      playWithoutCameraBtn.addEventListener('click', () => {
        console.log('[Init] User clicked Play Without Camera - continuing without pose capture...')
        loadingOverlay.remove()
        transitionTo(GameState.MENU)
      })
    }
  }

  console.log('[Init] ========== INITIALIZATION COMPLETE ==========')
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
    
    // Add skip button temporarily for debugging
    const skipBtn = document.createElement('button')
    skipBtn.textContent = 'Skip Calibration'
    skipBtn.style.cssText = 'position: fixed; bottom: 20px; right: 20px; padding: 10px 20px; font-size: 16px; z-index: 9999; background: #ff6b6b; color: white; border: none; border-radius: 4px; cursor: pointer;'
    skipBtn.onclick = () => {
      console.log('[Debug] Skipping calibration')
      transitionTo(GameState.PLAYING)
      skipBtn.remove()
    }
    document.body.appendChild(skipBtn)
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

function flashScreen(): void {
  const flash = document.createElement('div')
  flash.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: white;
    opacity: 0.3;
    pointer-events: none;
    z-index: 9999;
  `
  document.body.appendChild(flash)

  setTimeout(() => {
    flash.style.transition = 'opacity 0.15s'
    flash.style.opacity = '0'
    setTimeout(() => flash.remove(), 150)
  }, 50)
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

    createJuiceSplash(event.position, event.fruitType)
    flashScreen()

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
