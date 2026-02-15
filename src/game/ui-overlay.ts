let scoreDisplay: HTMLDivElement | null = null
let comboDisplay: HTMLDivElement | null = null
let livesDisplay: HTMLDivElement | null = null
let gameOverOverlay: HTMLDivElement | null = null
let finalScoreDisplay: HTMLDivElement | null = null
let highScoreDisplay: HTMLDivElement | null = null
let restartBtn: HTMLButtonElement | null = null

let comboTimeout: number | null = null
const restartCallbacks: (() => void)[] = []

export function initUIOverlay(): void {
  scoreDisplay = document.getElementById('score-display') as HTMLDivElement
  comboDisplay = document.getElementById('combo-display') as HTMLDivElement
  livesDisplay = document.getElementById('lives-display') as HTMLDivElement
  gameOverOverlay = document.getElementById('game-over-overlay') as HTMLDivElement
  finalScoreDisplay = document.getElementById('final-score') as HTMLDivElement
  highScoreDisplay = document.getElementById('high-score') as HTMLDivElement
  restartBtn = document.getElementById('restart-btn') as HTMLButtonElement

  if (restartBtn) {
    restartBtn.addEventListener('click', () => {
      hideGameOver()
      for (const cb of restartCallbacks) {
        cb()
      }
    })
  }

  console.log('[UI] Overlay initialized')
}

export function updateScore(score: number): void {
  if (scoreDisplay) {
    scoreDisplay.textContent = String(score)
    scoreDisplay.style.transform = 'translateX(-50%) scale(1.2)'
    setTimeout(() => {
      if (scoreDisplay) {
        scoreDisplay.style.transform = 'translateX(-50%) scale(1)'
      }
    }, 100)
  }
}

export function updateCombo(combo: number): void {
  if (!comboDisplay) return

  if (comboTimeout) {
    clearTimeout(comboTimeout)
  }

  if (combo > 1) {
    comboDisplay.textContent = `${combo}x COMBO!`
    comboDisplay.style.opacity = '1'
    comboDisplay.style.transform = 'translateX(-50%) scale(1.1)'
    setTimeout(() => {
      if (comboDisplay) {
        comboDisplay.style.transform = 'translateX(-50%) scale(1)'
      }
    }, 100)

    comboTimeout = window.setTimeout(() => {
      if (comboDisplay) {
        comboDisplay.style.opacity = '0'
      }
    }, 500)
  } else {
    comboDisplay.style.opacity = '0'
  }
}

export function updateLives(lives: number): void {
  if (!livesDisplay) return

  livesDisplay.textContent = '❤️'.repeat(Math.max(0, lives))

  if (lives < 3) {
    livesDisplay.style.animation = 'shake 0.3s ease-in-out'
    setTimeout(() => {
      if (livesDisplay) {
        livesDisplay.style.animation = ''
      }
    }, 300)
  }
}

export function showGameOver(finalScore: number, highScore: number): void {
  if (finalScoreDisplay) {
    finalScoreDisplay.textContent = `Score: ${finalScore}`
  }
  if (highScoreDisplay) {
    highScoreDisplay.textContent = `High Score: ${highScore}`
  }
  if (gameOverOverlay) {
    gameOverOverlay.style.display = 'flex'
  }
}

export function hideGameOver(): void {
  if (gameOverOverlay) {
    gameOverOverlay.style.display = 'none'
  }
}

export function onRestart(callback: () => void): void {
  restartCallbacks.push(callback)
}
