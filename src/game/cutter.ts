import * as THREE from 'three'
import type { SwipeEvent } from '../core/types'
import { getActiveBodies, removeBody, createFruitBody, type PhysicsBody } from './physics'
import { getFruitHalves } from './fruit-models'

const USE_2D_DETECTION = true
const BLADE_TIP_OFFSET = 0.95  // Blade tip is 0.95 units in front of finger

// Frame-to-frame collision detection (like open source fruit-ninja)
let prevFingerX = 0
let prevFingerY = 0
const MIN_MOVE_SPEED = 0.04  // Like open source
const SLICE_DISTANCE = 5     // Like open source

// Dual blade collision state
let prevLeftFingerX = 0
let prevLeftFingerY = 0
let prevRightFingerX = 0
let prevRightFingerY = 0

export interface CutEvent {
  fruitType: string
  position: THREE.Vector3
  direction: THREE.Vector3
  velocity: number
}

export interface MissEvent {
  position: THREE.Vector3
}

export interface DroppedEvent {
  fruitType: string
}

type CutEventCallback = (event: CutEvent) => void
type MissEventCallback = (event: MissEvent) => void
type DroppedEventCallback = (event: DroppedEvent) => void

const cutEventListeners: CutEventCallback[] = []
const missEventListeners: MissEventCallback[] = []
const droppedEventListeners: DroppedEventCallback[] = []

let scene: THREE.Scene | null = null
let camera: THREE.Camera | null = null

export function initCutter(threeScene: THREE.Scene, threeCamera: THREE.Camera): void {
  scene = threeScene
  camera = threeCamera
  console.log('[Cutter] Initialized')
}

export function onCut(callback: CutEventCallback): void {
  cutEventListeners.push(callback)
}

export function onMiss(callback: MissEventCallback): void {
  missEventListeners.push(callback)
}

export function onDropped(callback: DroppedEventCallback): void {
  droppedEventListeners.push(callback)
}

function emitCutEvent(event: CutEvent): void {
  for (const listener of cutEventListeners) {
    listener(event)
  }
}

function emitMissEvent(event: MissEvent): void {
  for (const listener of missEventListeners) {
    listener(event)
  }
}

function emitDroppedEvent(event: DroppedEvent): void {
  for (const listener of droppedEventListeners) {
    listener(event)
  }
}

export function checkFingerCollision(fingerX: number, fingerY: number): void {
  if (!scene || !camera) return
  
  const now = Date.now()
  
  // Calculate frame-to-frame speed
  const dx = fingerX - prevFingerX
  const dy = fingerY - prevFingerY
  const moveSpeed = Math.sqrt(dx * dx + dy * dy)
  
  // Only check collision if finger moved enough
  if (moveSpeed < MIN_MOVE_SPEED) {
    prevFingerX = fingerX
    prevFingerY = fingerY
    return
  }
  
  // Convert finger position to world coordinates
  // Match fruit spawn range: x from -5 to +5
  const worldX = (fingerX * 10) - 5
  // Match fruit height range: y from about -5 to +7
  const worldY = (0.5 - fingerY) * 12
  
  const activeBodies = getActiveBodies()
  
  for (const body of activeBodies) {
    if (body.fruitType.includes('half')) continue
    
    const translation = body.rigidBody.translation()
    const fruitX = translation.x
    const fruitY = translation.y
    
    // Simple 2D distance check
    const distX = fruitX - worldX
    const distY = fruitY - worldY
    const distance = Math.sqrt(distX * distX + distY * distY)
    
    if (distance < SLICE_DISTANCE) {
      // Create a fake swipe event for cutFruit
      const fakeSwipe: SwipeEvent = {
        startPos: { x: fingerX, y: fingerY },
        endPos: { x: fingerX, y: fingerY },
        velocity: moveSpeed,
        direction: 0,
        hand: 'right',
        timestamp: now
      }
      cutFruit(body, fakeSwipe)
    }
  }
  
  prevFingerX = fingerX
  prevFingerY = fingerY
}

export function handleSwipe(swipeEvent: SwipeEvent): void {
  if (!scene || !camera) {
    console.error('[Cutter] Scene or camera not initialized')
    return
  }

  const startWorld = screenToWorld(swipeEvent.startPos, camera)
  const endWorld = screenToWorld(swipeEvent.endPos, camera)

  const activeBodies = getActiveBodies()
  const hitBodies: PhysicsBody[] = []

  for (const body of activeBodies) {
    const translation = body.rigidBody.translation()
    const fruitPos = new THREE.Vector3(
      translation.x,
      translation.y,
      0  // FORCE Z=0 for 2D plane detection
    )

    if (USE_2D_DETECTION) {
      if (checkCollision2D(endWorld.x, endWorld.y, fruitPos, 4.0)) {
        hitBodies.push(body)
      }
    } else {
      if (lineSegmentIntersectsSphere(startWorld, endWorld, fruitPos, 3.0)) {
        hitBodies.push(body)
      }
    }
  }

  if (hitBodies.length > 0) {
    for (const body of hitBodies) {
      cutFruit(body, swipeEvent)
    }
  } else {
    emitMissEvent({ position: endWorld })
    console.log('[Cutter] Miss - no fruit hit')
  }

  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    if (hitBodies.length > 0) {
      navigator.vibrate(50)
    }
  }
}

function cutFruit(body: PhysicsBody, swipeEvent: SwipeEvent): void {
  if (!scene) return

  const translation = body.rigidBody.translation()
  const fruitPos = new THREE.Vector3(
    translation.x,
    translation.y,
    0  // FORCE Z=0 for 2D plane detection
  )

  scene.remove(body.mesh)
  removeBody(body)

  const [leftHalf, rightHalf] = getFruitHalves(body.fruitType as any)

  const cutDirection = new THREE.Vector3()
    .subVectors(
      screenToWorld(swipeEvent.endPos, camera!),
      screenToWorld(swipeEvent.startPos, camera!)
    )
    .normalize()

  const perpendicular = new THREE.Vector3(-cutDirection.y, cutDirection.x, 0).normalize()

  const separationSpeed = 3.0
  const leftVelocity = perpendicular.clone().multiplyScalar(separationSpeed)
  const rightVelocity = perpendicular.clone().multiplyScalar(-separationSpeed)

  const angularVel = new THREE.Vector3(
    (Math.random() - 0.5) * 4,
    (Math.random() - 0.5) * 4,
    (Math.random() - 0.5) * 4
  )

  createFruitBody(leftHalf, `${body.fruitType}-half-left`, fruitPos, leftVelocity, angularVel)
  createFruitBody(rightHalf, `${body.fruitType}-half-right`, fruitPos, rightVelocity, angularVel)

  scene.add(leftHalf)
  scene.add(rightHalf)

  emitCutEvent({
    fruitType: body.fruitType,
    position: fruitPos.clone(),
    direction: cutDirection.clone(),
    velocity: swipeEvent.velocity,
  })

  console.log(`[Cutter] Cut ${body.fruitType} at (${fruitPos.x.toFixed(2)}, ${fruitPos.y.toFixed(2)})`)
}

export function checkDroppedFruits(): void {
  const activeBodies = getActiveBodies()

  for (const body of activeBodies) {
    const y = body.rigidBody.translation().y

    if (y < -10 && !body.fruitType.includes('half')) {
      emitDroppedEvent({ fruitType: body.fruitType })
      console.log(`[Cutter] Dropped ${body.fruitType}`)
    }
  }
}

function checkCollision2D(
  fingerX: number,
  fingerY: number,
  fruitPos: THREE.Vector3,
  threshold: number
): boolean {
  const dx = fruitPos.x - fingerX
  const dy = fruitPos.y - fingerY
  const distance = Math.sqrt(dx * dx + dy * dy)
  return distance < threshold
}

function screenToWorld(screenPos: { x: number; y: number }, camera: THREE.Camera): THREE.Vector3 {
  // Convert from normalized coordinates [0, 1] to NDC [-1, 1]
  // screenPos comes from MediaPipe (0-1 range), need to convert to Three.js NDC
  const ndcX = screenPos.x * 2 - 1
  const ndcY = -(screenPos.y * 2 - 1) // Flip Y: screen Y goes down, NDC Y goes up
  
  const vector = new THREE.Vector3(ndcX, ndcY, 0.5)

  vector.unproject(camera)

  if (camera instanceof THREE.PerspectiveCamera) {
    const dir = vector.sub(camera.position).normalize()
    const distance = -camera.position.z / dir.z
    return camera.position.clone().add(dir.multiplyScalar(distance))
  }

  return vector
}

function lineSegmentIntersectsSphere(
  lineStart: THREE.Vector3,
  lineEnd: THREE.Vector3,
  sphereCenter: THREE.Vector3,
  sphereRadius: number
): boolean {
  const lineDir = new THREE.Vector3().subVectors(lineEnd, lineStart)
  const lineLength = lineDir.length()

  if (lineLength === 0) {
    return lineStart.distanceTo(sphereCenter) <= sphereRadius
  }

  lineDir.normalize()

  const toSphere = new THREE.Vector3().subVectors(sphereCenter, lineStart)
  const projection = toSphere.dot(lineDir)

  const clampedProjection = Math.max(0, Math.min(lineLength, projection))

  const closestPoint = lineStart.clone().add(lineDir.multiplyScalar(clampedProjection))

  const distance = closestPoint.distanceTo(sphereCenter)

  return distance <= sphereRadius
}

export function checkDualBladeCollision(
  leftFingerX: number,
  leftFingerY: number,
  rightFingerX: number,
  rightFingerY: number
): { leftHit: boolean; rightHit: boolean; leftSpeed: number; rightSpeed: number } {
  if (!scene || !camera) {
    return { leftHit: false, rightHit: false, leftSpeed: 0, rightSpeed: 0 }
  }

  const leftSpeed = Math.sqrt(
    Math.pow(leftFingerX - prevLeftFingerX, 2) +
    Math.pow(leftFingerY - prevLeftFingerY, 2)
  )
  const rightSpeed = Math.sqrt(
    Math.pow(rightFingerX - prevRightFingerX, 2) +
    Math.pow(rightFingerY - prevRightFingerY, 2)
  )

  const MIN_SPEED = 0.03
  let leftHit = false
  let rightHit = false

  // Convert finger positions to BLADE TIP world coordinates
  const leftTipX = (leftFingerX * 10) - 5 + BLADE_TIP_OFFSET
  const leftTipY = (0.5 - leftFingerY) * 12
  const rightTipX = (rightFingerX * 10) - 5 + BLADE_TIP_OFFSET
  const rightTipY = (0.5 - rightFingerY) * 12

  const activeBodies = getActiveBodies()
  const HIT_DISTANCE = 2.0

  for (const body of activeBodies) {
    if (body.fruitType.includes('half')) continue

    const translation = body.rigidBody.translation()
    const fruitX = translation.x
    const fruitY = translation.y

    if (!leftHit && leftSpeed > MIN_SPEED) {
      const dist = Math.sqrt(
        Math.pow(fruitX - leftTipX, 2) +
        Math.pow(fruitY - leftTipY, 2)
      )
      if (dist < HIT_DISTANCE) {
        const fakeSwipe: SwipeEvent = {
          startPos: { x: leftFingerX, y: leftFingerY },
          endPos: { x: leftFingerX, y: leftFingerY },
          velocity: leftSpeed,
          direction: 0,
          hand: 'left',
          timestamp: Date.now()
        }
        cutFruit(body, fakeSwipe)
        leftHit = true
      }
    }

    if (!rightHit && rightSpeed > MIN_SPEED) {
      const dist = Math.sqrt(
        Math.pow(fruitX - rightTipX, 2) +
        Math.pow(fruitY - rightTipY, 2)
      )
      if (dist < HIT_DISTANCE) {
        const fakeSwipe: SwipeEvent = {
          startPos: { x: rightFingerX, y: rightFingerY },
          endPos: { x: rightFingerX, y: rightFingerY },
          velocity: rightSpeed,
          direction: 0,
          hand: 'right',
          timestamp: Date.now()
        }
        cutFruit(body, fakeSwipe)
        rightHit = true
      }
    }
  }

  prevLeftFingerX = leftFingerX
  prevLeftFingerY = leftFingerY
  prevRightFingerX = rightFingerX
  prevRightFingerY = rightFingerY

  return { leftHit, rightHit, leftSpeed, rightSpeed }
}

export function fingerToWorld(fingerX: number, fingerY: number, withBladeTip: boolean = false): { x: number; y: number } {
  const baseX = (fingerX * 10) - 5
  const baseY = (0.5 - fingerY) * 12
  
  if (withBladeTip) {
    return {
      x: baseX + BLADE_TIP_OFFSET,
      y: baseY
    }
  }
  return { x: baseX, y: baseY }
}
