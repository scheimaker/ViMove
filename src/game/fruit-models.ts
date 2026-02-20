import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'

console.log('[FruitModels] ========== MODULE LOADING ==========')

export type FruitType = 'watermelon'

interface FruitConfig {
  scale: number
  halfScale: number
}

const FRUIT_CONFIGS: Record<FruitType, FruitConfig> = {
  watermelon: {
    scale: 0.5,
    halfScale: 0.5,
  },
}

// Cached models
let watermelonModel: THREE.Group | null = null
let halfWatermelonModel: THREE.Group | null = null

// DRACO loader for compressed models
const dracoLoader = new DRACOLoader()
dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/')
dracoLoader.setDecoderConfig({ type: 'js' })

// Load all fruit models
export async function loadFruitModels(): Promise<void> {
  console.log('[FruitModels] Loading models...')
  const loader = new GLTFLoader()
  loader.setDRACOLoader(dracoLoader)
  
  try {
    // Load whole watermelon
    console.log('[FruitModels] Loading watermelon.glb...')
    const wholeGltf = await loader.loadAsync('/models/watermelon.glb')
    watermelonModel = wholeGltf.scene
    console.log('[FruitModels] watermelon.glb loaded')
    
    // Load half watermelon
    console.log('[FruitModels] Loading halfWatermelon.glb...')
    const halfGltf = await loader.loadAsync('/models/halfWatermelon.glb')
    halfWatermelonModel = halfGltf.scene
    console.log('[FruitModels] halfWatermelon.glb loaded')
    
    console.log('[FruitModels] ========== ALL MODELS LOADED ==========')
  } catch (error) {
    console.error('[FruitModels] FAILED to load models:', error)
    throw error
  }
}

// Clone a model for use in game
function cloneModel(model: THREE.Group): THREE.Group {
  const clone = model.clone()
  clone.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh
      mesh.material = (mesh.material as THREE.Material).clone()
    }
  })
  return clone
}

// Get a random fruit type
export function getRandomFruitType(): FruitType {
  return 'watermelon'
}

// Get fruit mesh
export function getFruitMesh(type: FruitType): THREE.Group {
  const config = FRUIT_CONFIGS[type]
  
  if (!watermelonModel) {
    console.warn('[FruitModels] Model not loaded, using fallback')
    const group = new THREE.Group()
    const geo = new THREE.SphereGeometry(1.4, 16, 16)
    const mat = new THREE.MeshLambertMaterial({ color: 0x33aa33 })
    const mesh = new THREE.Mesh(geo, mat)
    group.add(mesh)
    return group
  }
  
  const mesh = cloneModel(watermelonModel)
  mesh.scale.setScalar(config.scale)
  return mesh
}

// Get fruit halves
export function getFruitHalves(type: FruitType): [THREE.Group, THREE.Group] {
  const config = FRUIT_CONFIGS[type]
  
  if (!halfWatermelonModel) {
    console.warn('[FruitModels] Half model not loaded, using fallback')
    const geo = new THREE.SphereGeometry(1.4, 16, 16, 0, Math.PI)
    const mat = new THREE.MeshLambertMaterial({ color: 0x33aa33 })
    const leftHalf = new THREE.Group()
    leftHalf.add(new THREE.Mesh(geo, mat))
    const rightHalf = new THREE.Group()
    rightHalf.add(new THREE.Mesh(geo.clone(), mat.clone()))
    return [leftHalf, rightHalf]
  }
  
  const leftHalf = cloneModel(halfWatermelonModel)
  leftHalf.scale.setScalar(config.halfScale)
  leftHalf.name = 'watermelon-half-left'
  
  const rightHalf = cloneModel(halfWatermelonModel)
  rightHalf.scale.setScalar(config.halfScale)
  rightHalf.scale.x *= -1
  rightHalf.name = 'watermelon-half-right'
  
  return [leftHalf, rightHalf]
}

// Get fruit color for particles
export function getFruitColor(_type: FruitType): { core: number, outer: number, mist: number } {
  return {
    core: 0xff3333,
    outer: 0xff6666,
    mist: 0xffaaaa,
  }
}

console.log('[FruitModels] ========== MODULE LOADED ==========')
