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
