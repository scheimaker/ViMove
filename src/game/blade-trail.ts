import * as THREE from 'three'

const MAX_TRAIL_POINTS = 20
const trailPositions: THREE.Vector3[] = []
let trailLine: THREE.Line | null = null

export function initBladeTrail(scene: THREE.Scene): void {
  const geometry = new THREE.BufferGeometry()
  const material = new THREE.LineBasicMaterial({
    color: 0x00ffff,
    transparent: true,
    opacity: 0.8,
  })

  trailLine = new THREE.Line(geometry, material)
  trailLine.frustumCulled = false
  scene.add(trailLine)

  console.log('[BladeTrail] Initialized')
}

export function updateBladeTrail(wristPos: THREE.Vector3 | null): void {
  if (!trailLine) return

  if (wristPos === null) {
    trailPositions.length = 0
    trailLine.geometry.setFromPoints([])
    return
  }

  trailPositions.push(wristPos.clone())

  if (trailPositions.length > MAX_TRAIL_POINTS) {
    trailPositions.shift()
  }

  trailLine.geometry.setFromPoints(trailPositions)

  const opacity = Math.min(0.8, trailPositions.length / MAX_TRAIL_POINTS)
  ;(trailLine.material as THREE.LineBasicMaterial).opacity = opacity
}

export function clearTrail(): void {
  trailPositions.length = 0
  if (trailLine) {
    trailLine.geometry.setFromPoints([])
  }
}
