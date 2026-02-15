/**
 * Game State Machine
 * 
 * Manages the game flow through distinct states:
 * LOADING → MENU → CALIBRATION → PLAYING → GAME_OVER
 */

export enum GameState {
  LOADING = 'LOADING',
  MENU = 'MENU',
  CALIBRATION = 'CALIBRATION',
  PLAYING = 'PLAYING',
  GAME_OVER = 'GAME_OVER'
}

interface StateMachineState {
  current: GameState
  previous: GameState | null
  transitionCallbacks: Map<GameState, (() => void)[]>
}

const state: StateMachineState = {
  current: GameState.LOADING,
  previous: null,
  transitionCallbacks: new Map()
}

/**
 * Get current game state
 */
export function getCurrentState(): GameState {
  return state.current
}

/**
 * Get previous game state
 */
export function getPreviousState(): GameState | null {
  return state.previous
}

/**
 * Transition to a new state
 */
export function transitionTo(newState: GameState): void {
  if (state.current === newState) {
    console.warn(`[StateMachine] Already in ${newState} state`)
    return
  }

  console.log(`[StateMachine] Transitioning: ${state.current} → ${newState}`)
  state.previous = state.current
  state.current = newState

  // Execute callbacks for the new state
  const callbacks = state.transitionCallbacks.get(newState)
  if (callbacks) {
    for (const callback of callbacks) {
      callback()
    }
  }
}

/**
 * Register a callback for when entering a specific state
 */
export function onStateEnter(targetState: GameState, callback: () => void): void {
  const callbacks = state.transitionCallbacks.get(targetState) || []
  callbacks.push(callback)
  state.transitionCallbacks.set(targetState, callbacks)
}

/**
 * Check if currently in a specific state
 */
export function isInState(targetState: GameState): boolean {
  return state.current === targetState
}

/**
 * Check if in one of multiple states
 */
export function isInAnyState(...states: GameState[]): boolean {
  return states.includes(state.current)
}
