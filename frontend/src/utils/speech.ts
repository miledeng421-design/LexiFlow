export function speakWithBrowser(
  text: string,
  language: 'English' | 'Chinese',
  onError?: (message: string) => void,
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onError?.('Speech playback is not supported by this browser.')
    return
  }

  window.speechSynthesis.cancel()

  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = language === 'Chinese' ? 'zh-CN' : 'en-US'
  utterance.rate = 0.92
  window.speechSynthesis.speak(utterance)
}

export function playPronunciation(
  text: string,
  language: 'English' | 'Chinese',
  audioUrl?: string | null,
  onError?: (message: string) => void,
): void {
  if (audioUrl) {
    const audio = new Audio(audioUrl)
    audio.play().catch(() => {
      speakWithBrowser(text, language, onError)
    })
    return
  }

  speakWithBrowser(text, language, onError)
}
