import * as THREE from 'three'
import type { NormalizedLandmark } from '../core/types'

// Avatar configuration
const AVATAR_SCALE = 1.2

// Body part references
let avatarGroup: THREE.Group
let head: THREE.Mesh
let torso: THREE.Mesh
let leftUpperArm: THREE.Mesh
let leftLowerArm: THREE.Mesh
let leftHand: THREE.Mesh
let rightUpperArm: THREE.Mesh
let rightLowerArm: THREE.Mesh
let rightHand: THREE.Mesh
let leftSword: THREE.Group
let rightSword: THREE.Group

// Initialize avatar
export function initAvatar(scene: THREE.Scene): void {
  avatarGroup = new THREE.Group()

  // Materials
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xffdbac,
    roughness: 0.8,
  })
  const clothMat = new THREE.MeshStandardMaterial({
    color: 0x2244aa,
    roughness: 0.6,
  })
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xe8e8e8,
    metalness: 0.9,
    roughness: 0.1,
  })
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0x00ffff,
    transparent: true,
    opacity: 0.3,
  })

  // === HEAD ===
  const headGeo = new THREE.SphereGeometry(0.25, 16, 16)
  head = new THREE.Mesh(headGeo, skinMat)
  head.position.y = 1.6
  avatarGroup.add(head)

  // === TORSO ===
  const torsoGeo = new THREE.BoxGeometry(0.5, 0.7, 0.25)
  torso = new THREE.Mesh(torsoGeo, clothMat)
  torso.position.y = 1.1
  avatarGroup.add(torso)

  // === LEFT ARM ===
  const upperArmGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.35, 8)
  leftUpperArm = new THREE.Mesh(upperArmGeo, skinMat)
  leftUpperArm.position.set(-0.35, 1.3, 0)
  avatarGroup.add(leftUpperArm)

  leftLowerArm = new THREE.Mesh(upperArmGeo.clone(), skinMat)
  leftLowerArm.position.set(-0.35, 0.95, 0)
  avatarGroup.add(leftLowerArm)

  const handGeo = new THREE.SphereGeometry(0.1, 8, 8)
  leftHand = new THREE.Mesh(handGeo, skinMat)
  leftHand.position.set(-0.35, 0.7, 0)
  avatarGroup.add(leftHand)

  // === RIGHT ARM ===
  rightUpperArm = new THREE.Mesh(upperArmGeo.clone(), skinMat)
  rightUpperArm.position.set(0.35, 1.3, 0)
  avatarGroup.add(rightUpperArm)

  rightLowerArm = new THREE.Mesh(upperArmGeo.clone(), skinMat)
  rightLowerArm.position.set(0.35, 0.95, 0)
  avatarGroup.add(rightLowerArm)

  rightHand = new THREE.Mesh(handGeo.clone(), skinMat)
  rightHand.position.set(0.35, 0.7, 0)
  avatarGroup.add(rightHand)

  // === SWORDS ===
  leftSword = createSword(metalMat, glowMat)
  leftHand.add(leftSword)

  rightSword = createSword(metalMat, glowMat)
  rightHand.add(rightSword)

  // Position avatar
  avatarGroup.position.set(0, -0.5, 0)
  avatarGroup.scale.setScalar(AVATAR_SCALE)

  scene.add(avatarGroup)
  console.log('[Avatar] Initialized')
}

function createSword(
  metalMat: THREE.Material,
  glowMat: THREE.Material,
): THREE.Group {
  const sword = new THREE.Group()

  // Handle
  const handleGeo = new THREE.CylinderGeometry(0.03, 0.04, 0.3, 8)
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x2a1a0a })
  const handle = new THREE.Mesh(handleGeo, handleMat)
  handle.rotation.z = Math.PI / 2
  sword.add(handle)

  // Guard
  const guardGeo = new THREE.BoxGeometry(0.05, 0.12, 0.08)
  const guardMat = new THREE.MeshStandardMaterial({
    color: 0xffd700,
    metalness: 0.9,
  })
  const guard = new THREE.Mesh(guardGeo, guardMat)
  guard.position.x = 0.15
  sword.add(guard)

  // Blade
  const bladeGeo = new THREE.BoxGeometry(0.8, 0.02, 0.06)
  const blade = new THREE.Mesh(bladeGeo, metalMat)
  blade.position.x = 0.55
  sword.add(blade)

  // Glow
  const glowGeo = new THREE.BoxGeometry(0.85, 0.04, 0.08)
  const glow = new THREE.Mesh(glowGeo, glowMat)
  glow.position.x = 0.55
  sword.add(glow)

  // Offset from hand
  sword.position.x = 0.1
  sword.rotation.z = Math.PI / 4 // Diagonal grip

  return sword
}

// Update avatar from pose landmarks
export function updateAvatar(landmarks: NormalizedLandmark[] | null): void {
  if (!landmarks || !avatarGroup) return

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
      (lm.x - 0.5) * 3, // Center and scale X
      (0.5 - lm.y) * 3, // Center and flip Y
      -lm.z * 2, // Z depth
    )
  }

  // Get positions
  // Mirror: user's left = avatar's right
  const leftShoulder = toPos(landmarks[RIGHT_SHOULDER])
  const rightShoulder = toPos(landmarks[LEFT_SHOULDER])
  const leftElbow = toPos(landmarks[RIGHT_ELBOW])
  const rightElbow = toPos(landmarks[LEFT_ELBOW])
  const leftWrist = toPos(landmarks[RIGHT_WRIST])
  const rightWrist = toPos(landmarks[LEFT_WRIST])

  // Update left arm
  updateLimb(
    leftUpperArm,
    leftLowerArm,
    leftHand,
    leftShoulder,
    leftElbow,
    leftWrist,
  )

  // Update right arm
  updateLimb(
    rightUpperArm,
    rightLowerArm,
    rightHand,
    rightShoulder,
    rightElbow,
    rightWrist,
  )

  // Update swords to follow hand rotation
  const leftAngle = Math.atan2(
    leftWrist.y - leftElbow.y,
    leftWrist.x - leftElbow.x,
  )
  const rightAngle = Math.atan2(
    rightWrist.y - rightElbow.y,
    rightWrist.x - rightElbow.x,
  )

  if (leftSword) leftSword.rotation.z = leftAngle + Math.PI / 4
  if (rightSword) rightSword.rotation.z = rightAngle + Math.PI / 4
}

function updateLimb(
  upper: THREE.Mesh,
  lower: THREE.Mesh,
  hand: THREE.Mesh,
  shoulder: THREE.Vector3,
  elbow: THREE.Vector3,
  wrist: THREE.Vector3,
): void {
  // Position upper arm (midpoint between shoulder and elbow)
  const upperMid = shoulder.clone().add(elbow).multiplyScalar(0.5)
  upper.position.copy(upperMid)

  // Rotate upper arm to point from shoulder to elbow
  upper.lookAt(elbow)
  upper.rotateX(Math.PI / 2)

  // Position lower arm
  const lowerMid = elbow.clone().add(wrist).multiplyScalar(0.5)
  lower.position.copy(lowerMid)

  // Rotate lower arm
  lower.lookAt(wrist)
  lower.rotateX(Math.PI / 2)

  // Position hand
  hand.position.copy(wrist)
}

// Hide avatar
export function hideAvatar(): void {
  if (avatarGroup) avatarGroup.visible = false
}

// Show avatar
export function showAvatar(): void {
  if (avatarGroup) avatarGroup.visible = true
}

// Get sword world positions for collision
export function getSwordTipPositions(): {
  left: THREE.Vector3 | null
  right: THREE.Vector3 | null
} {
  const leftTip = new THREE.Vector3(1.5, 0, 0) // Blade tip local position
  const rightTip = new THREE.Vector3(1.5, 0, 0)

  if (leftSword) {
    leftSword.localToWorld(leftTip)
  }
  if (rightSword) {
    rightSword.localToWorld(rightTip)
  }

  return {
    left: leftSword ? leftTip : null,
    right: rightSword ? rightTip : null,
  }
}
