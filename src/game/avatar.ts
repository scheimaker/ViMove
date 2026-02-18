import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { NormalizedLandmark } from '../core/types'

// Avatar references
let girlModel: THREE.Group | null = null
let mixer: THREE.AnimationMixer | null = null
let skeleton: THREE.Skeleton | null = null
let bones: Map<string, THREE.Bone> = new Map()

// Current pose for smooth interpolation
let currentPose: {
  leftShoulder: THREE.Vector3
  leftElbow: THREE.Vector3
  leftWrist: THREE.Vector3
  rightShoulder: THREE.Vector3
  rightElbow: THREE.Vector3
  rightWrist: THREE.Vector3
} | null = null

// Initialize avatar - load girl model
export function initAvatar(scene: THREE.Scene): Promise<void> {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader()
    
    loader.load(
      '/models/girl.glb',
      (gltf) => {
        girlModel = gltf.scene
        
        // Scale and position
        girlModel.scale.setScalar(1.5)
        girlModel.position.set(0, -1.5, 0)
        
        // Find skeleton
        girlModel.traverse((child) => {
          if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
            const mesh = child as THREE.SkinnedMesh
            skeleton = mesh.skeleton
            
            // Store bone references
            skeleton.bones.forEach((bone) => {
              bones.set(bone.name.toLowerCase(), bone)
              console.log('[Avatar] Found bone:', bone.name)
            })
          }
        })
        
        // Setup animation mixer if animations exist
        if (gltf.animations && gltf.animations.length > 0) {
          mixer = new THREE.AnimationMixer(girlModel)
          console.log('[Avatar] Animations found:', gltf.animations.length)
        }
        
        scene.add(girlModel)
        console.log('[Avatar] Girl model loaded successfully')
        resolve()
      },
      (progress) => {
        const percent = (progress.loaded / progress.total * 100).toFixed(0)
        console.log(`[Avatar] Loading: ${percent}%`)
      },
      (error) => {
        console.error('[Avatar] Failed to load model:', error)
        reject(error)
      }
    )
  })
}

// Update avatar from pose landmarks
export function updateAvatar(landmarks: NormalizedLandmark[] | null): void {
  if (!landmarks || !girlModel) return
  
  // MediaPipe landmark indices
  const LEFT_SHOULDER = 11
  const RIGHT_SHOULDER = 12
  const LEFT_ELBOW = 13
  const RIGHT_ELBOW = 14
  const LEFT_WRIST = 15
  const RIGHT_WRIST = 16
  
  // Helper to convert landmark to 3D position
  const toPos = (lm: NormalizedLandmark): THREE.Vector3 => {
    return new THREE.Vector3(
      (lm.x - 0.5) * 3,
      (0.5 - lm.y) * 3,
      -lm.z * 2
    )
  }
  
  // Mirror: user's left = avatar's right (swap)
  const leftShoulder = toPos(landmarks[RIGHT_SHOULDER])
  const rightShoulder = toPos(landmarks[LEFT_SHOULDER])
  const leftElbow = toPos(landmarks[RIGHT_ELBOW])
  const rightElbow = toPos(landmarks[LEFT_ELBOW])
  const leftWrist = toPos(landmarks[RIGHT_WRIST])
  const rightWrist = toPos(landmarks[LEFT_WRIST])
  
  // Store current pose
  currentPose = {
    leftShoulder, leftElbow, leftWrist,
    rightShoulder, rightElbow, rightWrist
  }
  
  // Apply to skeleton if found
  if (skeleton) {
    applyPoseToSkeleton()
  }
}

function applyPoseToSkeleton(): void {
  if (!currentPose || !skeleton) return
  
  // Try to find arm bones by common naming conventions
  const findBone = (names: string[]): THREE.Bone | null => {
    for (const name of names) {
      const bone = bones.get(name.toLowerCase())
      if (bone) return bone
    }
    return null
  }
  
  // Common bone names in different models
  const leftUpperArm = findBone(['leftupperarm', 'upperarm_l', 'l_upperarm', 'arm_l', 'left_arm'])
  const leftLowerArm = findBone(['leftlowerarm', 'lowerarm_l', 'l_lowerarm', 'forearm_l', 'left_forearm'])
  
  const rightUpperArm = findBone(['rightupperarm', 'upperarm_r', 'r_upperarm', 'arm_r', 'right_arm'])
  const rightLowerArm = findBone(['rightlowerarm', 'lowerarm_r', 'r_lowerarm', 'forearm_r', 'right_forearm'])
  
  // Apply rotations based on pose
  if (leftUpperArm && leftLowerArm) {
    const shoulderToElbow = currentPose.leftElbow.clone().sub(currentPose.leftShoulder).normalize()
    applyRotationToBone(leftUpperArm, shoulderToElbow)
  }
  
  if (rightUpperArm && rightLowerArm) {
    const shoulderToElbow = currentPose.rightElbow.clone().sub(currentPose.rightShoulder).normalize()
    applyRotationToBone(rightUpperArm, shoulderToElbow)
  }
}

function applyRotationToBone(bone: THREE.Bone, direction: THREE.Vector3): void {
  // Calculate rotation to point bone in direction
  const up = new THREE.Vector3(0, 1, 0)
  const quaternion = new THREE.Quaternion()
  quaternion.setFromUnitVectors(up, direction)
  
  // Smoothly interpolate
  bone.quaternion.slerp(quaternion, 0.3)
}

// Update animation mixer
export function updateAvatarAnimation(deltaTime: number): void {
  if (mixer) {
    mixer.update(deltaTime / 1000)
  }
}

// Hide/show avatar
export function hideAvatar(): void {
  if (girlModel) girlModel.visible = false
}

export function showAvatar(): void {
  if (girlModel) girlModel.visible = true
}

// Get hand world positions for sword attachment
export function getLeftHandPosition(): THREE.Vector3 | null {
  if (!girlModel || !currentPose) return null
  return currentPose.leftWrist.clone()
}

export function getRightHandPosition(): THREE.Vector3 | null {
  if (!girlModel || !currentPose) return null
  return currentPose.rightWrist.clone()
}
