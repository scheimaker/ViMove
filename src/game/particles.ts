import * as THREE from 'three'

interface Particle {
  mesh: THREE.Mesh
  velocity: THREE.Vector3
  lifetime: number
  age: number
}

const particles: Particle[] = []
let sceneRef: THREE.Scene | null = null
const sharedGeometry = new THREE.SphereGeometry(0.12, 6, 6)
const MAX_PARTICLES = 200

export function initParticles(scene: THREE.Scene): void {
  sceneRef = scene
  console.log('[Particles] Initialized')
}

export function createJuiceSplash(position: THREE.Vector3, color: number): void {
  if (!sceneRef) return

  const count = 12 + Math.floor(Math.random() * 4)

  for (let i = 0; i < count; i++) {
    if (particles.length >= MAX_PARTICLES) break

    const material = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 1.0,
    })

    const mesh = new THREE.Mesh(sharedGeometry, material)
    mesh.position.copy(position)

    const theta = Math.random() * Math.PI * 2
    const phi = Math.random() * Math.PI
    const speed = 3 + Math.random() * 3

    const velocity = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta) * speed,
      Math.cos(phi) * speed * 0.5 + 2,
      Math.sin(phi) * Math.sin(theta) * speed
    )

    const lifetime = 0.5 + Math.random() * 0.3

    particles.push({ mesh, velocity, lifetime, age: 0 })
    sceneRef.add(mesh)
  }
}

export function updateParticles(deltaTime: number): void {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]

    p.age += deltaTime
    p.velocity.y -= 9.81 * deltaTime

    p.mesh.position.add(p.velocity.clone().multiplyScalar(deltaTime))

    const opacity = 1 - (p.age / p.lifetime)
    ;(p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, opacity)

    if (p.age >= p.lifetime) {
      if (sceneRef) {
        sceneRef.remove(p.mesh)
      }
      ;(p.mesh.material as THREE.MeshBasicMaterial).dispose()
      particles.splice(i, 1)
    }
  }
}
