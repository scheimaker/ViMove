import * as THREE from 'three'
import { getFruitMesh, getRandomFruitType, type FruitType } from './fruit-models'
import { createFruitBody, type PhysicsBody } from './physics'

// ============================================================================
// Spawner Configuration
// ============================================================================

export interface SpawnerConfig {
  spawnRate: number // milliseconds between spawns
  maxFruits: number // maximum simultaneous fruits
  spawnArea: {
    xMin: number
    xMax: number
    y: number
    z: number
  }
  velocity: {
    xMin: number
    xMax: number
    yMin: number
    yMax: number
  }
  angularVelocity: {
    min: number
    max: number
  }
}

const DEFAULT_CONFIG: SpawnerConfig = {
  spawnRate: 2000, // 1 fruit every 2 seconds
  maxFruits: 10,
  spawnArea: {
    xMin: -5,
    xMax: 5,
    y: -5,
    z: 0,
  },
  velocity: {
    xMin: -2,
    xMax: 2,
    yMin: 8,
    yMax: 12,
  },
  angularVelocity: {
    min: -2,
    max: 2,
  },
}

// ============================================================================
// Spawner State
// ============================================================================

let config: SpawnerConfig = { ...DEFAULT_CONFIG }
let lastSpawnTime = 0
let isActive = false
let scene: THREE.Scene | null = null

/**
 * Initialize the spawner
 */
export function initSpawner(threeScene: THREE.Scene, customConfig?: Partial<SpawnerConfig>): void {
  scene = threeScene
  
  if (customConfig) {
    config = { ...DEFAULT_CONFIG, ...customConfig }
  }
  
  console.log('[Spawner] Initialized with config:', config)
}

/**
 * Start spawning fruits
 */
export function startSpawning(): void {
  isActive = true
  lastSpawnTime = Date.now()
  console.log('[Spawner] Started')
}

/**
 * Stop spawning fruits
 */
export function stopSpawning(): void {
  isActive = false
  console.log('[Spawner] Stopped')
}

/**
 * Update spawner (call in game loop)
 */
export function updateSpawner(activeBodies: PhysicsBody[]): void {
  if (!isActive || !scene) return

  const now = Date.now()
  const timeSinceLastSpawn = now - lastSpawnTime

  // Check if it's time to spawn and we haven't hit the limit
  if (timeSinceLastSpawn >= config.spawnRate && activeBodies.length < config.maxFruits) {
    spawnFruit()
    lastSpawnTime = now
  }
}

/**
 * Spawn a single fruit
 */
function spawnFruit(): PhysicsBody | null {
  if (!scene) {
    console.error('[Spawner] Scene not initialized')
    return null
  }

  // Random fruit type
  const fruitType: FruitType = getRandomFruitType()
  
  // Create mesh
  const mesh = getFruitMesh(fruitType)
  scene.add(mesh)

  // Random spawn position
  const position = new THREE.Vector3(
    randomRange(config.spawnArea.xMin, config.spawnArea.xMax),
    config.spawnArea.y,
    config.spawnArea.z
  )

  // Random velocity (upward arc)
  const velocity = new THREE.Vector3(
    randomRange(config.velocity.xMin, config.velocity.xMax),
    randomRange(config.velocity.yMin, config.velocity.yMax),
    0
  )

  // Random angular velocity
  const angularVelocity = new THREE.Vector3(
    randomRange(config.angularVelocity.min, config.angularVelocity.max),
    randomRange(config.angularVelocity.min, config.angularVelocity.max),
    randomRange(config.angularVelocity.min, config.angularVelocity.max)
  )

  // Create physics body
  const body = createFruitBody(mesh, fruitType, position, velocity, angularVelocity)

  if (body) {
    console.log(`[Spawner] Spawned ${fruitType} at (${position.x.toFixed(2)}, ${position.y.toFixed(2)})`)
  }

  return body
}

/**
 * Remove a fruit from the scene
 */
export function removeFruit(body: PhysicsBody, scene: THREE.Scene): void {
  scene.remove(body.mesh)
}

/**
 * Get spawner configuration
 */
export function getSpawnerConfig(): SpawnerConfig {
  return { ...config }
}

/**
 * Update spawner configuration
 */
export function updateSpawnerConfig(newConfig: Partial<SpawnerConfig>): void {
  config = { ...config, ...newConfig }
  console.log('[Spawner] Config updated:', config)
}

/**
 * Check if spawner is active
 */
export function isSpawnerActive(): boolean {
  return isActive
}

// ============================================================================
// Utility Functions
// ============================================================================

function randomRange(min: number, max: number): number {
  return Math.random() * (max - min) + min
}
