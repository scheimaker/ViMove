console.log('[MotionDetector] ========== MODULE LOADING ==========')

import { poseBuffer } from './pose-buffer'
import type { SwipeEvent, Vector2D, WristHistory, CalibrationData, NormalizedLandmark } from './types'

const HISTORY_SIZE = 10
const VELOCITY_THRESHOLD = 0.04
const DIRECTION_CONSISTENCY_FRAMES = 3
const DIRECTION_CONE_DEGREES = 50
const DEBOUNCE_MS = 150
const CALIBRATION_DURATION_MS = 3000

let noPoseDataCount = 0

const LEFT_INDEX_FINGER_INDEX = 19
const RIGHT_INDEX_FINGER_INDEX = 20
const LEFT_SHOULDER_INDEX = 11
const RIGHT_SHOULDER_INDEX = 12
const LEFT_HIP_INDEX = 23
const RIGHT_HIP_INDEX = 24
const LEFT_ANKLE_INDEX = 27
const RIGHT_ANKLE_INDEX = 28

interface MotionDetectorState {
  leftFingerHistory: WristHistory[]
  rightFingerHistory: WristHistory[]
  lastSwipeTime: number
  calibration: CalibrationData
  calibrationStartTime: number
  isCalibrating: boolean
  swipeCallbacks: Array<(event: SwipeEvent) => void>
}

const state: MotionDetectorState = {
  leftFingerHistory: [],
  rightFingerHistory: [],
  lastSwipeTime: 0,
  calibration: {
    bodyHeight: 1.0,
    shoulderWidth: 0.5,
    hipHeight: 0.5,
    isCalibrated: false,
  },
  calibrationStartTime: 0,
  isCalibrating: false,
  swipeCallbacks: [],
}

export function startCalibration(): void {
  state.isCalibrating = true
  state.calibrationStartTime = Date.now()
  console.log('[MotionDetector] Calibration started')
  showCalibrationUI()
}

export function update(): void {
  const poseData = poseBuffer.getLatest()
  if (!poseData || !poseBuffer.isTracking()) {
    noPoseDataCount++
    if (noPoseDataCount % 60 === 1) {
      console.log('[MotionDetector] No pose data (frame', noPoseDataCount, ')')
    }
    return
  }

  if (state.isCalibrating) {
    console.log('[MotionDetector] Calibration update, elapsed:', Date.now() - state.calibrationStartTime)
    updateCalibration(poseData.landmarks)
    return
  }

  if (!state.calibration.isCalibrated) {
    return
  }

  const leftFinger = poseData.landmarks[LEFT_INDEX_FINGER_INDEX]
  const rightFinger = poseData.landmarks[RIGHT_INDEX_FINGER_INDEX]

  if (leftFinger && leftFinger.visibility && leftFinger.visibility > 0.5) {
    updateFingerHistory(state.leftFingerHistory, leftFinger, poseData.timestamp)
    const swipe = detectSwipe(state.leftFingerHistory, 'left')
    if (swipe) {
      emitSwipe(swipe)
    }
  }

  if (rightFinger && rightFinger.visibility && rightFinger.visibility > 0.5) {
    updateFingerHistory(state.rightFingerHistory, rightFinger, poseData.timestamp)
    const swipe = detectSwipe(state.rightFingerHistory, 'right')
    if (swipe) {
      emitSwipe(swipe)
    }
  }
}

function updateCalibration(landmarks: NormalizedLandmark[]): void {
  const elapsed = Date.now() - state.calibrationStartTime
  const progress = elapsed / CALIBRATION_DURATION_MS

  console.log('[Calibration] Progress:', (progress * 100).toFixed(0) + '%', 'Elapsed:', elapsed + 'ms')

  if (elapsed >= CALIBRATION_DURATION_MS) {
    const leftShoulder = landmarks[LEFT_SHOULDER_INDEX]
    const rightShoulder = landmarks[RIGHT_SHOULDER_INDEX]
    const leftHip = landmarks[LEFT_HIP_INDEX]
    const rightHip = landmarks[RIGHT_HIP_INDEX]
    const leftAnkle = landmarks[LEFT_ANKLE_INDEX]
    const rightAnkle = landmarks[RIGHT_ANKLE_INDEX]

    console.log('[Calibration] Checking landmarks:', {
      leftShoulder: leftShoulder?.visibility,
      rightShoulder: rightShoulder?.visibility,
      leftHip: leftHip?.visibility,
      rightHip: rightHip?.visibility,
      leftAnkle: leftAnkle?.visibility,
      rightAnkle: rightAnkle?.visibility
    })

    if (leftShoulder && rightShoulder && leftHip && rightHip && leftAnkle && rightAnkle) {
      const shoulderMidY = (leftShoulder.y + rightShoulder.y) / 2
      const ankleMidY = (leftAnkle.y + rightAnkle.y) / 2
      const hipMidY = (leftHip.y + rightHip.y) / 2

      state.calibration.bodyHeight = Math.abs(ankleMidY - shoulderMidY)
      state.calibration.shoulderWidth = Math.abs(rightShoulder.x - leftShoulder.x)
      state.calibration.hipHeight = Math.abs(hipMidY - ankleMidY)
      state.calibration.isCalibrated = true
      state.isCalibrating = false

      console.log('[MotionDetector] Calibration complete:', state.calibration)
      hideCalibrationUI()
      showCalibrationComplete()
    }
  } else {
    updateCalibrationProgress(elapsed / CALIBRATION_DURATION_MS)
  }
}

function updateFingerHistory(history: WristHistory[], finger: NormalizedLandmark, timestamp: number): void {
  const normalized = normalizePosition({ x: finger.x, y: finger.y })

  history.push({
    position: normalized,
    timestamp,
  })

  if (history.length > HISTORY_SIZE) {
    history.shift()
  }
}

function normalizePosition(pos: Vector2D): Vector2D {
  const bodyHeight = state.calibration.bodyHeight || 1.0
  return {
    x: pos.x / bodyHeight,
    y: pos.y / bodyHeight,
  }
}

function detectSwipe(history: WristHistory[], hand: 'left' | 'right'): SwipeEvent | null {
  if (history.length < DIRECTION_CONSISTENCY_FRAMES) {
    return null
  }

  const now = Date.now()
  if (now - state.lastSwipeTime < DEBOUNCE_MS) {
    return null
  }

  const recentHistory = history.slice(-DIRECTION_CONSISTENCY_FRAMES)
  const velocities: number[] = []
  const directions: number[] = []

  for (let i = 1; i < recentHistory.length; i++) {
    const prev = recentHistory[i - 1]
    const curr = recentHistory[i]

    const dx = curr.position.x - prev.position.x
    const dy = curr.position.y - prev.position.y
    const dt = (curr.timestamp - prev.timestamp) / 1000

    if (dt === 0) continue

    const velocity = Math.sqrt(dx * dx + dy * dy) / dt
    const direction = Math.atan2(dy, dx) * (180 / Math.PI)

    velocities.push(velocity)
    directions.push(direction)
  }

  if (velocities.length === 0) {
    return null
  }

  const avgVelocity = velocities.reduce((a, b) => a + b, 0) / velocities.length

  if (avgVelocity < VELOCITY_THRESHOLD) {
    return null
  }

  const isDirectionConsistent = checkDirectionConsistency(directions)
  if (!isDirectionConsistent) {
    return null
  }

  const avgDirection = directions.reduce((a, b) => a + b, 0) / directions.length
  const startPos = history[0].position
  const endPos = history[history.length - 1].position

  return {
    startPos,
    endPos,
    velocity: avgVelocity,
    direction: avgDirection,
    hand,
    timestamp: now,
  }
}

function checkDirectionConsistency(directions: number[]): boolean {
  if (directions.length < 2) return false

  const firstDir = directions[0]

  for (let i = 1; i < directions.length; i++) {
    const diff = Math.abs(angleDifference(firstDir, directions[i]))
    if (diff > DIRECTION_CONE_DEGREES) {
      return false
    }
  }

  return true
}

function angleDifference(a: number, b: number): number {
  let diff = b - a
  while (diff > 180) diff -= 360
  while (diff < -180) diff += 360
  return diff
}

function emitSwipe(swipe: SwipeEvent): void {
  state.lastSwipeTime = swipe.timestamp
  console.log('[MotionDetector] Swipe detected:', swipe)

  for (const callback of state.swipeCallbacks) {
    callback(swipe)
  }

  renderSwipeDebug(swipe)
}

export function onSwipe(callback: (event: SwipeEvent) => void): void {
  state.swipeCallbacks.push(callback)
}

function showCalibrationUI(): void {
  const element = document.querySelector('[data-testid="calibration-overlay"]')
  if (element) {
    ;(element as HTMLElement).style.display = 'block'
  }
}

function hideCalibrationUI(): void {
  const element = document.querySelector('[data-testid="calibration-overlay"]')
  if (element) {
    ;(element as HTMLElement).style.display = 'none'
  }
}

function updateCalibrationProgress(progress: number): void {
  const element = document.querySelector('[data-testid="calibration-progress"]')
  if (element) {
    const remaining = Math.ceil((1 - progress) * (CALIBRATION_DURATION_MS / 1000))
    element.textContent = `Stand still... ${remaining}s`
  }
}

function showCalibrationComplete(): void {
  const element = document.querySelector('[data-testid="calibration-complete"]')
  if (element) {
    ;(element as HTMLElement).style.display = 'block'
    setTimeout(() => {
      ;(element as HTMLElement).style.display = 'none'
    }, 2000)
  }
}

function renderSwipeDebug(swipe: SwipeEvent): void {
  const debugElement = document.querySelector('[data-testid="swipe-debug"]')
  if (!debugElement) return

  const canvas = debugElement as HTMLCanvasElement
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.clearRect(0, 0, canvas.width, canvas.height)

  const startX = swipe.startPos.x * canvas.width
  const startY = swipe.startPos.y * canvas.height
  const endX = swipe.endPos.x * canvas.width
  const endY = swipe.endPos.y * canvas.height

  ctx.strokeStyle = swipe.hand === 'left' ? '#00FF00' : '#FF00FF'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(startX, startY)
  ctx.lineTo(endX, endY)
  ctx.stroke()

  ctx.fillStyle = ctx.strokeStyle
  ctx.beginPath()
  ctx.arc(endX, endY, 8, 0, 2 * Math.PI)
  ctx.fill()

  setTimeout(() => {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
  }, 500)
}

export function getCalibrationData(): CalibrationData {
  return state.calibration
}

export function isCalibrated(): boolean {
  return state.calibration.isCalibrated
}
