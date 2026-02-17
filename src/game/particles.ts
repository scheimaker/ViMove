import * as THREE from 'three'

// ============================================================================
// Particle Types
// ============================================================================

interface Particle {
  mesh: THREE.Mesh
  velocity: THREE.Vector3
  lifetime: number
  age: number
  type: 'droplet' | 'chunk' | 'mist' | 'trail'
  originalScale: number
}

const MAX_PARTICLES = 400
const GRAVITY = -15

let scene: THREE.Scene | null = null
const particles: Particle[] = []

// Fruit juice colors with gradients
const FRUIT_JUICE_COLORS: Record<string, { core: number, outer: number, mist: number }> = {
  apple: { core: 0xff3333, outer: 0xff6666, mist: 0xffaaaa },
  orange: { core: 0xff8800, outer: 0xffaa44, mist: 0xffddaa },
  watermelon: { core: 0xff5555, outer: 0x33aa33, mist: 0xaaffaa },
  banana: { core: 0xffee00, outer: 0xffff66, mist: 0xffffcc },
  pineapple: { core: 0xddaa00, outer: 0xffcc44, mist: 0xffeeaa },
}

// ============================================================================
// Initialization
// ============================================================================

export function initParticles(threeScene: THREE.Scene): void {
  scene = threeScene
  console.log('[Particles] Enhanced particle system initialized')
}

// ============================================================================
// Main Juice Splash Effect
// ============================================================================

export function createJuiceSplash(position: THREE.Vector3, fruitType: string): void {
  if (!scene) return
  
  const colors = FRUIT_JUICE_COLORS[fruitType] || { 
    core: 0xffffff, 
    outer: 0xffffff, 
    mist: 0xffffff 
  }
  
  // 1. CORE DROPLETS (big juicy drops) - 15 particles
  createDroplets(position, colors.core, 15, 0.15, 0.3, 8, 12)
  
  // 2. OUTER SPRAY (medium drops) - 25 particles
  createDroplets(position, colors.outer, 25, 0.08, 0.15, 10, 15)
  
  // 3. MIST PARTICLES (fine spray) - 40 particles
  createMist(position, colors.mist, 40)
  
  // 4. FRUIT CHUNKS (small solid pieces) - 8 particles
  createChunks(position, colors.core, 8)
  
  // 5. RADIAL BURST effect
  createRadialBurst(position, colors.core)
  
  console.log(`[Particles] Juice splash created for ${fruitType} at (${position.x.toFixed(1)}, ${position.y.toFixed(1)})`)
}

// ============================================================================
// Particle Creation Functions
// ============================================================================

function createDroplets(
  position: THREE.Vector3, 
  color: number, 
  count: number,
  minSize: number,
  maxSize: number,
  minSpeed: number,
  maxSpeed: number
): void {
  if (!scene) return
  
  for (let i = 0; i < count; i++) {
    if (particles.length >= MAX_PARTICLES) break
    
    const size = minSize + Math.random() * (maxSize - minSize)
    const geometry = new THREE.SphereGeometry(size, 8, 8)
    const material = new THREE.MeshBasicMaterial({ 
      color,
      transparent: true,
      opacity: 0.9
    })
    const mesh = new THREE.Mesh(geometry, material)
    
    mesh.position.copy(position)
    
    // Random velocity in all directions
    const angle = Math.random() * Math.PI * 2
    const upwardBias = 0.3 + Math.random() * 0.7  // Tendency to go up
    const speed = minSpeed + Math.random() * (maxSpeed - minSpeed)
    
    const velocity = new THREE.Vector3(
      Math.cos(angle) * speed * (1 - upwardBias),
      speed * upwardBias + Math.random() * 3,
      Math.sin(angle) * speed * 0.5
    )
    
    scene.add(mesh)
    
    particles.push({
      mesh,
      velocity,
      lifetime: 800 + Math.random() * 400,
      age: 0,
      type: 'droplet',
      originalScale: size
    })
  }
}

function createMist(position: THREE.Vector3, color: number, count: number): void {
  if (!scene) return
  
  for (let i = 0; i < count; i++) {
    if (particles.length >= MAX_PARTICLES) break
    
    const size = 0.03 + Math.random() * 0.08
    const geometry = new THREE.SphereGeometry(size, 6, 6)
    const material = new THREE.MeshBasicMaterial({ 
      color,
      transparent: true,
      opacity: 0.4
    })
    const mesh = new THREE.Mesh(geometry, material)
    
    mesh.position.copy(position)
    
    // Mist floats upward slowly
    const angle = Math.random() * Math.PI * 2
    const speed = 2 + Math.random() * 4
    
    const velocity = new THREE.Vector3(
      Math.cos(angle) * speed * 0.3,
      speed,
      Math.sin(angle) * speed * 0.2
    )
    
    scene.add(mesh)
    
    particles.push({
      mesh,
      velocity,
      lifetime: 600 + Math.random() * 300,
      age: 0,
      type: 'mist',
      originalScale: size
    })
  }
}

function createChunks(position: THREE.Vector3, color: number, count: number): void {
  if (!scene) return
  
  for (let i = 0; i < count; i++) {
    if (particles.length >= MAX_PARTICLES) break
    
    // Irregular chunk shapes
    const size = 0.1 + Math.random() * 0.2
    const geometry = Math.random() > 0.5 
      ? new THREE.BoxGeometry(size, size * 0.6, size * 0.8)
      : new THREE.TetrahedronGeometry(size)
    
    const material = new THREE.MeshLambertMaterial({ 
      color,
      transparent: true,
      opacity: 0.95
    })
    const mesh = new THREE.Mesh(geometry, material)
    
    mesh.position.copy(position)
    mesh.rotation.set(
      Math.random() * Math.PI,
      Math.random() * Math.PI,
      Math.random() * Math.PI
    )
    
    // Chunks fly fast and spin
    const angle = Math.random() * Math.PI * 2
    const speed = 6 + Math.random() * 10
    
    const velocity = new THREE.Vector3(
      Math.cos(angle) * speed,
      speed * 0.8,
      Math.sin(angle) * speed * 0.5
    )
    
    scene.add(mesh)
    
    particles.push({
      mesh,
      velocity,
      lifetime: 1000 + Math.random() * 500,
      age: 0,
      type: 'chunk',
      originalScale: size
    })
  }
}

function createRadialBurst(position: THREE.Vector3, color: number): void {
  if (!scene) return
  
  // Quick burst ring
  const ringCount = 12
  for (let i = 0; i < ringCount; i++) {
    if (particles.length >= MAX_PARTICLES) break
    
    const angle = (i / ringCount) * Math.PI * 2
    const geometry = new THREE.SphereGeometry(0.12, 6, 6)
    const material = new THREE.MeshBasicMaterial({ 
      color,
      transparent: true,
      opacity: 0.8
    })
    const mesh = new THREE.Mesh(geometry, material)
    
    mesh.position.copy(position)
    
    const speed = 15
    const velocity = new THREE.Vector3(
      Math.cos(angle) * speed,
      3 + Math.random() * 2,
      Math.sin(angle) * speed * 0.3
    )
    
    scene.add(mesh)
    
    particles.push({
      mesh,
      velocity,
      lifetime: 400,
      age: 0,
      type: 'droplet',
      originalScale: 0.12
    })
  }
}

// ============================================================================
// Update Loop
// ============================================================================

export function updateParticles(deltaTime: number): void {
  const dt = deltaTime / 1000  // Convert to seconds
  
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]
    
    // Apply gravity
    p.velocity.y += GRAVITY * dt
    
    // Update position
    p.mesh.position.x += p.velocity.x * dt
    p.mesh.position.y += p.velocity.y * dt
    p.mesh.position.z += p.velocity.z * dt
    
    // Rotate chunks
    if (p.type === 'chunk') {
      p.mesh.rotation.x += dt * 5
      p.mesh.rotation.y += dt * 3
    }
    
    // Age and fade
    p.age += deltaTime
    const lifeRatio = p.age / p.lifetime
    
    // Scale down near end
    if (lifeRatio > 0.7) {
      const fadeScale = 1 - ((lifeRatio - 0.7) / 0.3)
      p.mesh.scale.setScalar(fadeScale * p.originalScale / p.originalScale)
    }
    
    // Fade opacity
    if (p.mesh.material instanceof THREE.MeshBasicMaterial ||
        p.mesh.material instanceof THREE.MeshLambertMaterial) {
      p.mesh.material.opacity = (1 - lifeRatio) * (p.type === 'mist' ? 0.4 : 0.9)
    }
    
    // Remove dead particles
    if (p.age >= p.lifetime || p.mesh.position.y < -10) {
      if (scene) scene.remove(p.mesh)
      p.mesh.geometry.dispose()
      if (p.mesh.material instanceof THREE.Material) {
        p.mesh.material.dispose()
      }
      particles.splice(i, 1)
    }
  }
}

// ============================================================================
// Cleanup
// ============================================================================

export function clearParticles(): void {
  if (!scene) return
  
  for (const p of particles) {
    scene.remove(p.mesh)
    p.mesh.geometry.dispose()
    if (p.mesh.material instanceof THREE.Material) {
      p.mesh.material.dispose()
    }
  }
  particles.length = 0
}
