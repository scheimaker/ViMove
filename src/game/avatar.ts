import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import type { NormalizedLandmark } from '../core/types'

// Avatar references
let girlModel: THREE.Group | null = null
let mixer: THREE.AnimationMixer | null = null
let skeleton: THREE.Skeleton | null = null
let bones: Map<string, THREE.Bone> = new Map()

// Store all bone names for debugging
let allBoneNames: string[] = []

// Current pose
let currentPose: {
  leftShoulder: THREE.Vector3
  leftElbow: THREE.Vector3
  leftWrist: THREE.Vector3
  rightShoulder: THREE.Vector3
  rightElbow: THREE.Vector3
  rightWrist: THREE.Vector3
} | null = null

// Smoothed positions for interpolation
let smoothedLeftShoulder = new THREE.Vector3()
let smoothedLeftElbow = new THREE.Vector3()
let smoothedLeftWrist = new THREE.Vector3()
let smoothedRightShoulder = new THREE.Vector3()
let smoothedRightElbow = new THREE.Vector3()
let smoothedRightWrist = new THREE.Vector3()
const SMOOTHING = 0.4  // Higher = smoother but more lag

// Default T-pose rotations (to restore when no tracking)
const defaultRotations: Map<string, THREE.Quaternion> = new Map()

// Initialize avatar
export function initAvatar(scene: THREE.Scene): Promise<void> {
  return new Promise((resolve) => {
    // Set timeout for large model (60 seconds)
    const timeout = setTimeout(() => {
      console.warn('[Avatar] Loading timeout - model may be too large')
      resolve() // Resolve anyway, game continues without avatar
    }, 60000)
    
    const loader = new GLTFLoader()
    
    // Setup Draco decoder for compressed models
    const dracoLoader = new DRACOLoader()
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/')
    dracoLoader.setDecoderConfig({ type: 'js' }) // Use JavaScript decoder
    loader.setDRACOLoader(dracoLoader)
    
    console.log('[Avatar] Loading girl.glb with Draco support...')
    
    loader.load(
      '/models/girl.glb',
      (gltf) => {
        clearTimeout(timeout)
        girlModel = gltf.scene
        girlModel.scale.setScalar(1.5)
        girlModel.position.set(0, -1.5, 0)
        
        console.log('[Avatar] Model loaded, searching for skeleton...')
        
        // Find skeleton and print all bones
        girlModel.traverse((child) => {
          if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
            const mesh = child as THREE.SkinnedMesh
            skeleton = mesh.skeleton
            
            console.log('[Avatar] Found skeleton with', skeleton.bones.length, 'bones:')
            
            skeleton.bones.forEach((bone, index) => {
              const name = bone.name
              allBoneNames.push(name)
              bones.set(name.toLowerCase(), bone)
              bones.set(name, bone) // Also store with exact case
              
              // Store default rotation
              defaultRotations.set(name, bone.quaternion.clone())
              
              console.log(`[Avatar] Bone ${index}: "${name}" (parent: ${bone.parent?.name || 'none'})`)
            })
          }
          
          // Also log all nodes for debugging
          if ((child as THREE.Bone).isBone) {
            console.log('[Avatar] Bone node found:', child.name, child.type)
          }
        })
        
        // Try to find armature root
        girlModel.traverse((child) => {
          if (child.type === 'Group' || child.type === 'Object3D') {
            if (child.name.toLowerCase().includes('armature') || 
                child.name.toLowerCase().includes('skeleton')) {
              console.log('[Avatar] Found armature root:', child.name)
            }
          }
        })
        
        // Setup animation mixer
        if (gltf.animations && gltf.animations.length > 0) {
          mixer = new THREE.AnimationMixer(girlModel)
          console.log('[Avatar] Animations available:', gltf.animations.map(a => a.name))
        }
        
        scene.add(girlModel)
        console.log('[Avatar] Girl model ready')
        resolve()
      },
      (progress) => {
        if (progress.total > 0) {
          console.log(`[Avatar] Loading: ${(progress.loaded / progress.total * 100).toFixed(0)}%`)
        }
      },
      (error) => {
        clearTimeout(timeout)
        console.error('[Avatar] Failed to load girl.glb:', error)
        console.log('[Avatar] Creating fallback avatar')
        
        // Create simple fallback avatar
        girlModel = new THREE.Group()
        
        // Body
        const bodyGeo = new THREE.BoxGeometry(0.5, 1, 0.3)
        const bodyMat = new THREE.MeshLambertMaterial({ color: 0xff8888 })
        const body = new THREE.Mesh(bodyGeo, bodyMat)
        body.position.y = 0.5
        girlModel.add(body)
        
        // Head
        const headGeo = new THREE.SphereGeometry(0.2, 16, 16)
        const head = new THREE.Mesh(headGeo, bodyMat)
        head.position.y = 1.2
        girlModel.add(head)
        
        girlModel.position.set(0, -1, 0)
        scene.add(girlModel)
        
        console.log('[Avatar] Fallback avatar created')
        resolve() // Don't reject, just use fallback
      }
    )
  })
}

// Update avatar from pose
export function updateAvatar(landmarks: NormalizedLandmark[] | null): void {
  if (!landmarks || landmarks.length < 33 || !girlModel || !skeleton) return
  
  // MediaPipe indices
  const LEFT_SHOULDER = 11
  const RIGHT_SHOULDER = 12
  const LEFT_ELBOW = 13
  const RIGHT_ELBOW = 14
  const LEFT_WRIST = 15
  const RIGHT_WRIST = 16
  
  // Convert landmarks to 3D positions
  const toPos = (lm: NormalizedLandmark | undefined): THREE.Vector3 => {
    return new THREE.Vector3(
      (lm?.x ?? 0.5 - 0.5) * 3,
      (0.5 - (lm?.y ?? 0.5)) * 3,
      -(lm?.z ?? 0) * 2
    )
  }
  
  // Get positions (mirrored)
  const leftShoulder = toPos(landmarks[RIGHT_SHOULDER])
  const rightShoulder = toPos(landmarks[LEFT_SHOULDER])
  const leftElbow = toPos(landmarks[RIGHT_ELBOW])
  const rightElbow = toPos(landmarks[LEFT_ELBOW])
  const leftWrist = toPos(landmarks[RIGHT_WRIST])
  const rightWrist = toPos(landmarks[LEFT_WRIST])
  
  // Smooth the positions
  smoothedLeftShoulder.lerp(leftShoulder, SMOOTHING)
  smoothedLeftElbow.lerp(leftElbow, SMOOTHING)
  smoothedLeftWrist.lerp(leftWrist, SMOOTHING)
  smoothedRightShoulder.lerp(rightShoulder, SMOOTHING)
  smoothedRightElbow.lerp(rightElbow, SMOOTHING)
  smoothedRightWrist.lerp(rightWrist, SMOOTHING)
  
  // Use smoothed positions for currentPose
  currentPose = {
    leftShoulder: smoothedLeftShoulder,
    leftElbow: smoothedLeftElbow,
    leftWrist: smoothedLeftWrist,
    rightShoulder: smoothedRightShoulder,
    rightElbow: smoothedRightElbow,
    rightWrist: smoothedRightWrist
  }
  
  // Apply to skeleton
  applyPoseToSkeleton()
}

function applyPoseToSkeleton(): void {
  if (!currentPose || !skeleton) return
  
  // Helper to find bone by multiple possible names
  const findBone = (possibleNames: string[]): THREE.Bone | null => {
    for (const name of possibleNames) {
      // Try exact match first
      let bone = bones.get(name)
      if (bone) return bone
      
      // Try lowercase
      bone = bones.get(name.toLowerCase())
      if (bone) return bone
      
      // Try partial match
      for (const [key, b] of bones.entries()) {
        if (key.includes(name.toLowerCase()) || name.toLowerCase().includes(key)) {
          return b
        }
      }
    }
    return null
  }
  
  // Exact bone names from the girl model
  const leftArmBones = ['LeftArm', 'leftarm']
  
  const leftForearmBones = ['LeftForeArm', 'leftforearm', 'LeftForearm']
  
  const rightArmBones = ['RightArm', 'rightarm']
  
  const rightForearmBones = ['RightForeArm', 'rightforearm', 'RightForearm']
  
  // Also try to find hand bones for sword attachment
  const leftHandBones = ['LeftHand', 'lefthand']
  const rightHandBones = ['RightHand', 'righthand']
  
  // Find bones
  const leftUpperArm = findBone(leftArmBones)
  const leftForearm = findBone(leftForearmBones)
  const rightUpperArm = findBone(rightArmBones)
  const rightForearm = findBone(rightForearmBones)
  const leftHand = findBone(leftHandBones)
  const rightHand = findBone(rightHandBones)
  
  // Log found bones once
  if (!(applyPoseToSkeleton as any)['logged']) {
    console.log('[Avatar] Bone mapping results:')
    console.log('  Left Upper Arm:', leftUpperArm?.name || 'NOT FOUND', leftUpperArm ? '✓' : '✗')
    console.log('  Left Forearm:', leftForearm?.name || 'NOT FOUND', leftForearm ? '✓' : '✗')
    console.log('  Right Upper Arm:', rightUpperArm?.name || 'NOT FOUND', rightUpperArm ? '✓' : '✗')
    console.log('  Right Forearm:', rightForearm?.name || 'NOT FOUND', rightForearm ? '✓' : '✗')
    console.log('  Left Hand:', leftHand?.name || 'NOT FOUND', leftHand ? '✓' : '✗')
    console.log('  Right Hand:', rightHand?.name || 'NOT FOUND', rightHand ? '✓' : '✗')
    ;(applyPoseToSkeleton as any)['logged'] = true
  }
  
  // Apply rotations
  const leftDir = leftUpperArm ? currentPose.leftElbow.clone().sub(currentPose.leftShoulder).normalize() : null
  const rightDir = rightUpperArm ? currentPose.rightElbow.clone().sub(currentPose.rightShoulder).normalize() : null
  
  if (Math.random() < 0.01) {
    console.log('[Avatar] Direction leftArm:', leftDir?.x?.toFixed(2), leftDir?.y?.toFixed(2))
  }
  
  if (leftUpperArm && leftDir) {
    applyRotationToBone(leftUpperArm, leftDir, 'leftArm')
  }
  
  if (leftForearm) {
    const dir = currentPose.leftWrist.clone().sub(currentPose.leftElbow).normalize()
    applyRotationToBone(leftForearm, dir, 'leftForearm')
  }
  
  if (rightUpperArm && rightDir) {
    applyRotationToBone(rightUpperArm, rightDir, 'rightArm')
  }
  
  if (rightForearm) {
    const dir = currentPose.rightWrist.clone().sub(currentPose.rightElbow).normalize()
    applyRotationToBone(rightForearm, dir, 'rightForearm')
  }
}

// Store logged flag
;(applyPoseToSkeleton as any)['logged'] = false

function applyRotationToBone(bone: THREE.Bone, direction: THREE.Vector3, _debugName: string): void {
  if (!direction || !Number.isFinite(direction.x) || !Number.isFinite(direction.y)) {
    return
  }
  
  const defaultDir = new THREE.Vector3(0, -1, 0)
  const normalizedDir = direction.clone().normalize()
  
  const targetQuat = new THREE.Quaternion()
  targetQuat.setFromUnitVectors(defaultDir, normalizedDir)
  
  bone.quaternion.slerp(targetQuat, 0.3)
}

export function updateAvatarAnimation(deltaTime: number): void {
  if (mixer) {
    mixer.update(deltaTime / 1000)
  }
}

export function hideAvatar(): void {
  if (girlModel) girlModel.visible = false
}

export function showAvatar(): void {
  if (girlModel) girlModel.visible = true
}

export function getLeftHandPosition(): THREE.Vector3 | null {
  return currentPose?.leftWrist.clone() || null
}

export function getRightHandPosition(): THREE.Vector3 | null {
  return currentPose?.rightWrist.clone() || null
}
