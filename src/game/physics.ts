import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'

// ============================================================================
// Physics World
// ============================================================================

let world: RAPIER.World | null = null
let isInitialized = false

export interface PhysicsBody {
  rigidBody: RAPIER.RigidBody
  collider: RAPIER.Collider
  mesh: THREE.Group
  fruitType: string
}

const activeBodies: PhysicsBody[] = []

/**
 * Initialize Rapier3D WASM physics world
 * Must be called before any physics operations
 */
export async function initPhysics(): Promise<void> {
  const startTime = performance.now()
  console.log('[Physics] Initializing Rapier3D WASM...')

  await RAPIER.init()
  
  // Create world with gravity
  const gravity = { x: 0.0, y: -9.81, z: 0.0 }
  world = new RAPIER.World(gravity)
  
  isInitialized = true
  
  const initTime = performance.now() - startTime
  console.log(`[Physics] Rapier3D initialized in ${initTime.toFixed(2)}ms`)
  
  if (initTime > 3000) {
    console.warn('[Physics] WASM init took longer than 3 seconds!')
  }
}

/**
 * Create a physics body for a fruit
 */
export function createFruitBody(
  mesh: THREE.Group,
  fruitType: string,
  position: THREE.Vector3,
  velocity: THREE.Vector3,
  angularVelocity: THREE.Vector3
): PhysicsBody | null {
  if (!world || !isInitialized) {
    console.error('[Physics] World not initialized. Call initPhysics() first.')
    return null
  }

  // Create rigid body descriptor
  const rigidBodyDesc = RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(position.x, position.y, position.z)
    .setLinvel(velocity.x, velocity.y, velocity.z)
    .setAngvel(angularVelocity)

  const rigidBody = world.createRigidBody(rigidBodyDesc)

  // Create sphere collider (radius 2.0 matches fruit scale)
  const colliderDesc = RAPIER.ColliderDesc.ball(2.0)
  const collider = world.createCollider(colliderDesc, rigidBody)

  const physicsBody: PhysicsBody = {
    rigidBody,
    collider,
    mesh,
    fruitType,
  }

  activeBodies.push(physicsBody)

  return physicsBody
}

/**
 * Remove a physics body from the world
 */
export function removeBody(body: PhysicsBody): void {
  if (!world) return

  const index = activeBodies.indexOf(body)
  if (index !== -1) {
    activeBodies.splice(index, 1)
  }

  world.removeCollider(body.collider, false)
  world.removeRigidBody(body.rigidBody)
}

/**
 * Step the physics simulation
 * Should be called in fixed timestep loop
 */
export function stepPhysics(_deltaTime: number): void {
  if (!world || !isInitialized) return

  world.step()

  // Sync Three.js mesh positions with Rapier3D bodies
  // Clamp Z to 0 to maintain 2D plane for fruit cutting detection
  for (const body of activeBodies) {
    const translation = body.rigidBody.translation()
    const rotation = body.rigidBody.rotation()

    // Clamp Z position to 0 to keep fruits on 2D plane
    body.mesh.position.set(translation.x, translation.y, 0)
    body.mesh.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w)
  }
}

/**
 * Clean up off-screen fruits
 * Returns array of removed bodies
 */
export function cleanupOffscreenBodies(threshold: number = -10): PhysicsBody[] {
  const removed: PhysicsBody[] = []

  for (let i = activeBodies.length - 1; i >= 0; i--) {
    const body = activeBodies[i]
    const translation = body.rigidBody.translation()

    if (translation.y < threshold) {
      removed.push(body)
      removeBody(body)
    }
  }

  return removed
}

/**
 * Get all active physics bodies
 */
export function getActiveBodies(): PhysicsBody[] {
  return activeBodies
}

/**
 * Get number of active bodies
 */
export function getActiveBodyCount(): number {
  return activeBodies.length
}

/**
 * Check if physics is initialized
 */
export function isPhysicsReady(): boolean {
  return isInitialized && world !== null
}
