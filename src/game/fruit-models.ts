import * as THREE from 'three'

export type FruitType = 'apple' | 'orange' | 'watermelon' | 'banana' | 'pineapple'

interface FruitConfig {
  color: number
  scale: number
  geometry: () => THREE.BufferGeometry
}

// Base radius increased from 0.8 to 2.0 to match open-source Fruit Ninja implementations
// Reference: collidingScopes/fruit-ninja uses 1.8-2.0 radius fruits
const FRUIT_CONFIGS: Record<FruitType, FruitConfig> = {
  apple: {
    color: 0xff3333,
    scale: 1.0,
    geometry: () => new THREE.SphereGeometry(2.0, 16, 16),
  },
  orange: {
    color: 0xff8800,
    scale: 0.9,
    geometry: () => new THREE.SphereGeometry(2.0, 16, 16),
  },
  watermelon: {
    color: 0x33aa33,
    scale: 1.5,
    geometry: () => new THREE.SphereGeometry(2.0, 16, 16),
  },
  banana: {
    color: 0xffee00,
    scale: 1.2,
    geometry: () => {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.5, 0.3, 0),
        new THREE.Vector3(1.0, 0, 0)
      )
      // Tube radius scaled proportionally: 0.25/0.8*2.0 = 0.625
      const tubeGeometry = new THREE.TubeGeometry(curve, 20, 0.625, 8, false)
      return tubeGeometry
    },
  },
  pineapple: {
    color: 0xddaa00,
    scale: 1.1,
    // Cylinder dimensions scaled proportionally: 0.5→1.25, 0.65→1.625, 1.2→3.0
    geometry: () => new THREE.CylinderGeometry(1.25, 1.625, 3.0, 8),
  },
}

export function getFruitMesh(type: FruitType): THREE.Group {
  const config = FRUIT_CONFIGS[type]
  const group = new THREE.Group()

  const geometry = config.geometry()
  const material = new THREE.MeshStandardMaterial({
    color: config.color,
    flatShading: true,
  })

  const mesh = new THREE.Mesh(geometry, material)
  mesh.scale.setScalar(config.scale)
  mesh.castShadow = true
  mesh.receiveShadow = true

  group.add(mesh)
  group.userData.fruitType = type

  return group
}

export function getFruitHalves(type: FruitType): [THREE.Group, THREE.Group] {
  const config = FRUIT_CONFIGS[type]

  const leftHalf = new THREE.Group()
  const rightHalf = new THREE.Group()

  const geometry = config.geometry()
  const material = new THREE.MeshStandardMaterial({
    color: config.color,
    flatShading: true,
  })

  const leftMesh = new THREE.Mesh(geometry.clone(), material.clone())
  leftMesh.scale.set(config.scale * 0.5, config.scale, config.scale)
  leftMesh.position.x = -0.25 * config.scale
  leftMesh.castShadow = true
  leftMesh.receiveShadow = true

  const rightMesh = new THREE.Mesh(geometry.clone(), material.clone())
  rightMesh.scale.set(config.scale * 0.5, config.scale, config.scale)
  rightMesh.position.x = 0.25 * config.scale
  rightMesh.castShadow = true
  rightMesh.receiveShadow = true

  const innerMaterial = new THREE.MeshStandardMaterial({
    color: getInnerColor(type),
    flatShading: true,
  })

  const leftInner = new THREE.Mesh(
    new THREE.PlaneGeometry(config.scale, config.scale),
    innerMaterial.clone()
  )
  leftInner.rotation.y = Math.PI / 2
  leftInner.position.x = -0.25 * config.scale

  const rightInner = new THREE.Mesh(
    new THREE.PlaneGeometry(config.scale, config.scale),
    innerMaterial.clone()
  )
  rightInner.rotation.y = -Math.PI / 2
  rightInner.position.x = 0.25 * config.scale

  leftHalf.add(leftMesh, leftInner)
  rightHalf.add(rightMesh, rightInner)

  leftHalf.userData.fruitType = type
  rightHalf.userData.fruitType = type

  return [leftHalf, rightHalf]
}

function getInnerColor(type: FruitType): number {
  switch (type) {
    case 'apple':
      return 0xffffcc
    case 'orange':
      return 0xffcc88
    case 'watermelon':
      return 0xff6666
    case 'banana':
      return 0xffffaa
    case 'pineapple':
      return 0xffffbb
    default:
      return 0xffffff
  }
}

export function preloadFruits(): Promise<void> {
  return new Promise((resolve) => {
    const types: FruitType[] = ['apple', 'orange', 'watermelon', 'banana', 'pineapple']

    for (const type of types) {
      getFruitMesh(type)
      getFruitHalves(type)
    }

    console.log('[FruitModels] All fruit models preloaded')
    resolve()
  })
}

export function getRandomFruitType(): FruitType {
  const types: FruitType[] = ['apple', 'orange', 'watermelon', 'banana', 'pineapple']
  return types[Math.floor(Math.random() * types.length)]
}
