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
  spawnRate: 600, // Faster spawn (was 1000ms)
  maxFruits: 20, // More fruits at once (was 15)
  spawnArea: {
    xMin: -5,
    xMax: 5,
    y: -5,
    z: 0,
  },
  velocity: {
    xMin: -4,  // More horizontal variation (was -2)
    xMax: 4,   // More horizontal variation (was 2)
    yMin: 12,  // Faster upward (was 8)
    yMax: 20,  // Much faster upward (was 12)
  },
  angularVelocity: {
    min: -5,  // More spin (was -2)
    max: 5,   // More spin (was 2)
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

  const fruitType: FruitType = getRandomFruitType()
  const mesh = getFruitMesh(fruitType)
  scene.add(mesh)

  // Random spawn zone: 0=left-bottom, 1=center-bottom, 2=right-bottom
  const spawnZone = Math.floor(Math.random() * 3)
  
  let spawnX: number
  let velocityX: number
  
  switch (spawnZone) {
    case 0: // Left bottom - throws to right
      spawnX = randomRange(-5, -2)
      velocityX = randomRange(2, 5)  // Throw right
      break
    case 1: // Center bottom - throws straight up or slight angle
      spawnX = randomRange(-1.5, 1.5)
      velocityX = randomRange(-2, 2)
      break
    case 2: // Right bottom - throws to left
      spawnX = randomRange(2, 5)
      velocityX = randomRange(-5, -2)  // Throw left
      break
    default:
      spawnX = randomRange(-5, 5)
      velocityX = randomRange(-4, 4)
  }

  const position = new THREE.Vector3(
    spawnX,
    config.spawnArea.y,
    config.spawnArea.z
  )

  // Faster, more varied velocity
  const velocity = new THREE.Vector3(
    velocityX,
    randomRange(config.velocity.yMin, config.velocity.yMax),
    0
  )

  // More spin
  const angularVelocity = new THREE.Vector3(
    randomRange(config.angularVelocity.min, config.angularVelocity.max),
    randomRange(config.angularVelocity.min, config.angularVelocity.max),
    randomRange(config.angularVelocity.min, config.angularVelocity.max)
  )

  const body = createFruitBody(mesh, fruitType, position, velocity, angularVelocity)

  if (body) {
    console.log(`[Spawner] Spawned ${fruitType} from zone ${spawnZone} at (${position.x.toFixed(2)}, ${position.y.toFixed(2)})`)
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
