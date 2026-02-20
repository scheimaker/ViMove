type PoseLandmarkerType = any

// PINNED version
const MODEL_PATH = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'
const WASM_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/wasm'

import type { NormalizedLandmark } from './types'
import { poseBuffer } from './pose-buffer'

console.log('[PoseCapture] ========== MODULE LOADING ==========')

// Utility: Promise with timeout
function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      console.error('[PoseCapture] TIMEOUT:', message)
      reject(new Error(message))
    }, ms)
    promise.then(
      (val) => { clearTimeout(timer); resolve(val) },
      (err) => { clearTimeout(timer); reject(err) }
    )
  })
}

interface PoseCaptureState {
  video: HTMLVideoElement | null
  canvas: HTMLCanvasElement | null
  ctx: CanvasRenderingContext2D | null
  poseLandmarker: PoseLandmarkerType | null
  isInitialized: boolean
  lastDetectionTime: number
  trackingLostStart: number
  showSkeleton: boolean
}

const state: PoseCaptureState = {
  video: null,
  canvas: null,
  ctx: null,
  poseLandmarker: null,
  isInitialized: false,
  lastDetectionTime: 0,
  trackingLostStart: 0,
  showSkeleton: false,
}

const POSE_CONNECTIONS = [
  [0, 1], [0, 4], [1, 2], [2, 3], [3, 7], [4, 5], [5, 6], [6, 8],
  [9, 10], [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [24, 26], [25, 27], [26, 28],
  [27, 29], [28, 30], [29, 31], [30, 32]
]

export async function initPoseCapture(): Promise<void> {
  console.log('[PoseCapture] ========== INIT POSE CAPTURE CALLED ==========')
  console.log('[PoseCapture] Date:', new Date().toISOString())
  
  try {
    // STEP 1: Dynamic import MediaPipe
    console.log('[PoseCapture] Step 1: Loading MediaPipe module...')
    const visionModule = await withTimeout(
      import('@mediapipe/tasks-vision'),
      30000,  // 30 seconds for module
      'MediaPipe module import timed out after 30s'
    )
    const { FilesetResolver, PoseLandmarker } = visionModule
    console.log('[PoseCapture] Step 1 COMPLETE: MediaPipe module loaded')

    // STEP 2: Load WASM
    console.log('[PoseCapture] Step 2: Loading WASM from:', WASM_PATH)
    const vision = await withTimeout(
      FilesetResolver.forVisionTasks(WASM_PATH),
      30000,  // 30 seconds for WASM
      'WASM loading timed out after 30s - check network connection'
    )
    console.log('[PoseCapture] Step 2 COMPLETE: WASM loaded')

    // STEP 3: Create PoseLandmarker (try GPU, fallback to CPU)
    console.log('[PoseCapture] Step 3: Creating PoseLandmarker...')
    let poseLandmarker: PoseLandmarkerType
    
    // Try GPU first
    try {
      console.log('[PoseCapture] Trying GPU delegate...')
      poseLandmarker = await withTimeout(
        PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_PATH,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
        }),
        45000,  // 45 seconds for model (can be slow)
        'PoseLandmarker GPU creation timed out'
      )
      console.log('[PoseCapture] GPU delegate SUCCESS')
    } catch (gpuError) {
      console.warn('[PoseCapture] GPU delegate FAILED, trying CPU:', gpuError)
      // Fallback to CPU
      poseLandmarker = await withTimeout(
        PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_PATH,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
        }),
        60000,  // 60 seconds for CPU (slower)
        'PoseLandmarker CPU creation timed out'
      )
      console.log('[PoseCapture] CPU delegate SUCCESS (fallback)')
    }
    
    state.poseLandmarker = poseLandmarker
    console.log('[PoseCapture] Step 3 COMPLETE: PoseLandmarker ready')

    // STEP 4: Get DOM elements
    console.log('[PoseCapture] Step 4: Getting DOM elements...')
    state.video = document.getElementById('camera-feed') as HTMLVideoElement
    state.canvas = document.getElementById('pose-overlay') as HTMLCanvasElement
    state.ctx = state.canvas?.getContext('2d')

    if (!state.video || !state.canvas || !state.ctx) {
      throw new Error('Required DOM elements not found (camera-feed, pose-overlay)')
    }
    console.log('[PoseCapture] Step 4 COMPLETE: DOM elements found')

    // STEP 5: Request camera
    console.log('[PoseCapture] Step 5: Requesting camera...')
    await requestCamera()
    console.log('[PoseCapture] Step 5 COMPLETE: Camera ready')

    // STEP 6: Start detection
    state.isInitialized = true
    startDetectionLoop()
    console.log('[PoseCapture] Step 6 COMPLETE: Detection loop started')

    console.log('[PoseCapture] ========== INITIALIZATION COMPLETE ==========')
  } catch (error) {
    console.error('[PoseCapture] ========== INITIALIZATION FAILED ==========')
    console.error('[PoseCapture] Error:', error)
    throw error
  }
}

async function requestCamera(): Promise<void> {
  try {
    console.log('[PoseCapture] Requesting camera permission...')
    
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 24, max: 24 },
      },
    })

    state.video!.srcObject = stream
    await state.video!.play()

    console.log('[PoseCapture] Camera permission granted')
    console.log('[PoseCapture] Video dimensions:', state.video!.videoWidth, 'x', state.video!.videoHeight)

    state.canvas!.width = state.video!.videoWidth
    state.canvas!.height = state.video!.videoHeight
  } catch (error) {
    console.error('[PoseCapture] Camera request failed:', error)
    throw new Error('Camera access denied. Please allow camera permission and refresh.')
  }
}

function startDetectionLoop(): void {
  console.log('[PoseCapture] Starting detection loop...')

  async function detect() {
    if (!state.isInitialized || !state.video || !state.poseLandmarker) {
      requestAnimationFrame(detect)
      return
    }

    const startTime = performance.now()
    const timestamp = Date.now()

    try {
      if (state.video.readyState < 2) {
        // Video not ready yet
        requestAnimationFrame(detect)
        return
      }
      
      const result = state.poseLandmarker.detectForVideo(state.video, startTime)

      if (result && result.landmarks && result.landmarks.length > 0) {
        const landmarks = result.landmarks[0]
        const worldLandmarks = result.worldLandmarks?.[0] || []

        const confidence = calculateConfidence(landmarks)

        poseBuffer.update({
          landmarks,
          worldLandmarks,
          timestamp,
          confidence,
        })

        state.lastDetectionTime = timestamp
        state.trackingLostStart = 0

        if (state.showSkeleton) {
          drawSkeleton(landmarks)
        }

        hideTrackingLost()
        showPoseReady()
      } else {
        handleTrackingLost()
      }

      const latency = performance.now() - startTime
      updateLatencyDisplay(latency)
    } catch (error) {
      console.error('[PoseCapture] Detection error:', error)
      // Don't stop the loop - keep trying
    }

    requestAnimationFrame(detect)
  }

  detect()
}

function calculateConfidence(landmarks: NormalizedLandmark[]): number {
  const keyIndices = [11, 12, 15, 16, 23, 24] // shoulders, wrists, hips
  let totalVisibility = 0
  let count = 0

  for (const idx of keyIndices) {
    if (landmarks[idx] && landmarks[idx].visibility !== undefined) {
      totalVisibility += landmarks[idx].visibility!
      count++
    }
  }

  return count > 0 ? totalVisibility / count : 0
}

function handleTrackingLost(): void {
  if (state.trackingLostStart === 0) {
    state.trackingLostStart = Date.now()
  }

  const elapsed = Date.now() - state.trackingLostStart
  if (elapsed > 500) {
    showTrackingLost()
  }

  poseBuffer.update({
    landmarks: [],
    worldLandmarks: [],
    timestamp: Date.now(),
    confidence: 0,
  })
}

function drawSkeleton(landmarks: NormalizedLandmark[]): void {
  if (!state.ctx || !state.canvas) return

  state.ctx.clearRect(0, 0, state.canvas.width, state.canvas.height)

  // Draw connections
  state.ctx.strokeStyle = '#00ff00'
  state.ctx.lineWidth = 2

  for (const [i, j] of POSE_CONNECTIONS) {
    const p1 = landmarks[i]
    const p2 = landmarks[j]
    if (p1 && p2) {
      state.ctx.beginPath()
      state.ctx.moveTo(p1.x * state.canvas.width, p1.y * state.canvas.height)
      state.ctx.lineTo(p2.x * state.canvas.width, p2.y * state.canvas.height)
      state.ctx.stroke()
    }
  }

  // Draw points
  state.ctx.fillStyle = '#ff0000'
  for (const lm of landmarks) {
    state.ctx.beginPath()
    state.ctx.arc(lm.x * state.canvas.width, lm.y * state.canvas.height, 3, 0, 2 * Math.PI)
    state.ctx.fill()
  }
}

function showTrackingLost(): void {
  const el = document.querySelector('[data-testid="tracking-lost"]') as HTMLElement
  if (el) el.style.display = 'flex'
}

function hideTrackingLost(): void {
  const el = document.querySelector('[data-testid="tracking-lost"]') as HTMLElement
  if (el) el.style.display = 'none'
}

function showPoseReady(): void {
  const el = document.getElementById('pose-status')
  if (el) {
    el.textContent = 'Pose Ready'
    el.style.color = '#00ff00'
  }
}

function updateLatencyDisplay(latency: number): void {
  const el = document.getElementById('pose-latency')
  if (el) {
    el.textContent = `${Math.round(latency)}ms`
  }
}

export function toggleSkeleton(): void {
  state.showSkeleton = !state.showSkeleton
  console.log('[PoseCapture] Skeleton overlay:', state.showSkeleton ? 'ON' : 'OFF')
}

export function isPoseReady(): boolean {
  return state.isInitialized
}
