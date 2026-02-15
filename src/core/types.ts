export interface NormalizedLandmark {
  x: number
  y: number
  z: number
  visibility?: number
}

export interface Landmark {
  x: number
  y: number
  z: number
  visibility?: number
}

export interface PoseData {
  landmarks: NormalizedLandmark[]
  worldLandmarks: Landmark[]
  timestamp: number
  confidence: number
}

export interface PoseBufferState {
  current: PoseData | null
  lastUpdate: number
  isTracking: boolean
}

export interface Vector2D {
  x: number
  y: number
}

export interface SwipeEvent {
  startPos: Vector2D
  endPos: Vector2D
  velocity: number
  direction: number
  hand: 'left' | 'right'
  timestamp: number
}

export interface CalibrationData {
  bodyHeight: number
  shoulderWidth: number
  hipHeight: number
  isCalibrated: boolean
}

export interface WristHistory {
  position: Vector2D
  timestamp: number
}
