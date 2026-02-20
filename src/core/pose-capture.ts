console.log('[PoseCapture] Module loading...')

import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'
import type { NormalizedLandmark } from './types'
import { poseBuffer } from './pose-buffer'

console.log('[PoseCapture] Imports complete')

const MODEL_PATH = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'
const WASM_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm'

console.log('[PoseCapture] Constants defined - MODEL_PATH:', MODEL_PATH)
console.log('[PoseCapture] Constants defined - WASM_PATH:', WASM_PATH)

interface PoseCaptureState {
  video: HTMLVideoElement | null
  canvas: HTMLCanvasElement | null
  ctx: CanvasRenderingContext2D | null
  poseLandmarker: PoseLandmarker | null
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
  [9, 10], [11, 12], [11, 13], [11, 23], [12, 14], [12, 24],
  [13, 15], [14, 16], [15, 17], [15, 19], [15, 21], [16, 18],
  [16, 20], [16, 22], [17, 19], [18, 20], [23, 24], [23, 25],
  [24, 26], [25, 27], [26, 28], [27, 29], [27, 31], [28, 30],
  [28, 32], [29, 31], [30, 32]
]

export async function initPoseCapture(): Promise<void> {
  // VERY FIRST LOG - before anything else
  console.log('[PoseCapture] ========== INIT POSE CAPTURE CALLED ==========')
  console.log('[PoseCapture] Date:', new Date().toISOString())
  console.log('[PoseCapture] Navigator.userAgent:', navigator.userAgent)
  
  try {
    console.log('[PoseCapture] About to load MediaPipe...')
    console.log('[PoseCapture] WASM_PATH:', WASM_PATH)
    console.log('[PoseCapture] MODEL_PATH:', MODEL_PATH)
    
    console.log('[PoseCapture] Calling FilesetResolver.forVisionTasks...')
    const vision = await FilesetResolver.forVisionTasks(WASM_PATH)
    console.log('[PoseCapture] FilesetResolver ready')
    
    console.log('[PoseCapture] Creating PoseLandmarker...')
    state.poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: MODEL_PATH,
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numPoses: 1,
    })

    console.log('[PoseCapture] MediaPipe initialized')

    console.log('[PoseCapture] Looking for DOM elements...')
    state.video = document.getElementById('camera-feed') as HTMLVideoElement
    state.canvas = document.getElementById('pose-overlay') as HTMLCanvasElement
    state.ctx = state.canvas.getContext('2d')

    console.log('[PoseCapture] DOM elements found - video:', !!state.video, 'canvas:', !!state.canvas, 'ctx:', !!state.ctx)

    if (!state.video || !state.canvas || !state.ctx) {
      throw new Error('Required DOM elements not found')
    }

    console.log('[PoseCapture] Requesting camera access...')
    await requestCamera()

    state.isInitialized = true
    console.log('[PoseCapture] State marked as initialized')
    
    console.log('[PoseCapture] Starting detection loop...')
    startDetectionLoop()

    console.log('[PoseCapture] Initialization complete')
  } catch (error) {
    console.error('[PoseCapture] Initialization failed:', error)
    console.error('[PoseCapture] Error stack:', error instanceof Error ? error.stack : 'no stack')
    showError('Failed to initialize pose tracking. Please refresh the page.')
    throw error
  }
}

async function requestCamera(): Promise<void> {
  try {
    console.log('[PoseCapture] Requesting camera...')

    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 24, max: 24 },
        facingMode: 'user',
      },
      audio: false,
    })

    if (!state.video) {
      throw new Error('Video element not found')
    }

    state.video.srcObject = stream
    await state.video.play()

    if (state.canvas) {
      state.canvas.width = state.video.videoWidth
      state.canvas.height = state.video.videoHeight
    }

    hideError()
    console.log('[PoseCapture] Camera ready:', state.video.videoWidth, 'x', state.video.videoHeight)
  } catch (error) {
    console.error('[PoseCapture] Camera request failed:', error)
    
    if (error instanceof Error && error.name === 'NotAllowedError') {
      showError('Camera access denied. Please allow camera access and refresh the page.')
    } else {
      showError('Failed to access camera. Please check your camera is not in use.')
    }
    
    throw error
  }
}

function startDetectionLoop(): void {
   console.log('[PoseCapture] Starting detection loop')
   const detect = () => {
     if (!state.isInitialized || !state.video || !state.poseLandmarker) {
       requestAnimationFrame(detect)
       return
     }

     const startTime = performance.now()
     const timestamp = Date.now()

     try {
       const result = state.poseLandmarker.detectForVideo(state.video, startTime)
       console.log('[PoseCapture] detectForVideo called, result:', result ? 'received' : 'null')

      if (result.landmarks && result.landmarks.length > 0) {
        console.log('[PoseCapture] Detection result received, landmarks:', result.landmarks.length)
        const landmarks = result.landmarks[0]
        const worldLandmarks = result.worldLandmarks?.[0] || []

        const confidence = calculateConfidence(landmarks)
        console.log('[PoseCapture] Calculated confidence:', confidence)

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
    }

    requestAnimationFrame(detect)
  }

  detect()
}

function calculateConfidence(landmarks: NormalizedLandmark[]): number {
  const visibilitySum = landmarks.reduce((sum, lm) => sum + (lm.visibility ?? 0), 0)
  return visibilitySum / landmarks.length
}

function handleTrackingLost(): void {
  const now = Date.now()
  
  if (state.trackingLostStart === 0) {
    state.trackingLostStart = now
  }

  const lostDuration = now - state.trackingLostStart

  if (lostDuration > 500) {
    showTrackingLost()
    hidePoseReady()
  }

  if (state.ctx && state.canvas) {
    state.ctx.clearRect(0, 0, state.canvas.width, state.canvas.height)
  }
}

function drawSkeleton(landmarks: NormalizedLandmark[]): void {
  if (!state.ctx || !state.canvas) return

  const ctx = state.ctx
  const width = state.canvas.width
  const height = state.canvas.height

  ctx.clearRect(0, 0, width, height)

  ctx.strokeStyle = '#00FF00'
  ctx.lineWidth = 2

  for (const [startIdx, endIdx] of POSE_CONNECTIONS) {
    const start = landmarks[startIdx]
    const end = landmarks[endIdx]

    if (!start || !end) continue

    const startVis = start.visibility ?? 0
    const endVis = end.visibility ?? 0

    if (startVis < 0.3 || endVis < 0.3) continue

    ctx.beginPath()
    ctx.moveTo(start.x * width, start.y * height)
    ctx.lineTo(end.x * width, end.y * height)
    ctx.stroke()
  }

  ctx.fillStyle = '#FF0000'
  
  for (const landmark of landmarks) {
    const vis = landmark.visibility ?? 0
    if (vis < 0.3) continue

    ctx.beginPath()
    ctx.arc(landmark.x * width, landmark.y * height, 3, 0, 2 * Math.PI)
    ctx.fill()
  }
}

function updateLatencyDisplay(latency: number): void {
  const element = document.querySelector('[data-testid="pose-latency"]')
  if (element) {
    element.textContent = `Pose: ${Math.round(latency)}ms`
  }
}

function showError(message: string): void {
  const element = document.querySelector('[data-testid="camera-error"]')
  if (element) {
    element.textContent = message
    ;(element as HTMLElement).style.display = 'block'
  }
}

function hideError(): void {
  const element = document.querySelector('[data-testid="camera-error"]')
  if (element) {
    ;(element as HTMLElement).style.display = 'none'
  }
}

function showTrackingLost(): void {
  const element = document.querySelector('[data-testid="tracking-lost"]')
  if (element) {
    ;(element as HTMLElement).style.display = 'block'
  }
}

function hideTrackingLost(): void {
  const element = document.querySelector('[data-testid="tracking-lost"]')
  if (element) {
    ;(element as HTMLElement).style.display = 'none'
  }
}

function showPoseReady(): void {
  const element = document.querySelector('[data-testid="pose-ready"]')
  if (element) {
    ;(element as HTMLElement).style.display = 'block'
  }
}

function hidePoseReady(): void {
  const element = document.querySelector('[data-testid="pose-ready"]')
  if (element) {
    ;(element as HTMLElement).style.display = 'none'
  }
}

export function toggleSkeleton(): void {
  state.showSkeleton = !state.showSkeleton
  console.log('[PoseCapture] Skeleton overlay:', state.showSkeleton ? 'ON' : 'OFF')
}
