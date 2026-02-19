import type { PoseData, PoseBufferState } from './types'

const STALE_THRESHOLD_MS = 500

class PoseBuffer {
  private state: PoseBufferState = {
    current: null,
    lastUpdate: 0,
    isTracking: false,
  }

  update(data: PoseData): void {
    console.log('[PoseBuffer] Received pose data, confidence:', data.confidence, 'landmarks:', data.landmarks?.length)
    
    this.state.current = data
    this.state.lastUpdate = Date.now()
    this.state.isTracking = data.confidence > 0.3
    
    console.log('[PoseBuffer] isTracking:', this.state.isTracking)
  }

  getLatest(): PoseData | null {
    if (!this.state.current) {
      return null
    }

    const age = Date.now() - this.state.lastUpdate
    if (age > STALE_THRESHOLD_MS) {
      return null
    }

    return this.state.current
  }

  isTracking(): boolean {
    const age = Date.now() - this.state.lastUpdate
    return this.state.isTracking && age < STALE_THRESHOLD_MS
  }

  getConfidence(): number {
    return this.state.current?.confidence ?? 0
  }

  getLatency(): number {
    if (!this.state.current) return 0
    return Date.now() - this.state.current.timestamp
  }
}

export const poseBuffer = new PoseBuffer()
