import { playPronunciation } from '../utils/speech.ts'
import type { LanguageType } from '../types/vocabulary.ts'

interface PronounceButtonProps {
  text: string
  language: LanguageType
  audioUrl?: string | null
  label?: string
  compact?: boolean
  onError?: (message: string) => void
}

export function PronounceButton({
  text,
  language,
  audioUrl,
  label = 'Pronounce',
  compact = false,
  onError,
}: PronounceButtonProps) {
  return (
    <button
      type="button"
      onClick={() => playPronunciation(text, language, audioUrl, onError)}
      className={`inline-flex items-center gap-1.5 rounded-lg bg-blue-50 font-medium text-blue-700 transition hover:bg-blue-100 active:scale-[0.98] dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 ${
        compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm'
      }`}
      title={audioUrl ? 'Play dictionary audio' : 'Play pronunciation'}
    >
      <svg
        className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M11 5L6 9H2v6h4l5 4V5z" />
        <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
        <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
      </svg>
      <span>{label}</span>
    </button>
  )
}
