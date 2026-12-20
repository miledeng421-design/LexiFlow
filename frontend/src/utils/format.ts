export function getUtf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length
}

export function formatDate(dateString: string | null): string {
  if (!dateString) {
    return '—'
  }
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable'
  }
  return date.toLocaleDateString('en-MY', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatNextReview(nextReviewAt: string | null): {
  label: string
  isDue: boolean
} {
  if (!nextReviewAt) {
    return { label: 'Due now', isDue: true }
  }
  const target = new Date(nextReviewAt).getTime()
  if (Number.isNaN(target)) {
    return { label: 'Due now', isDue: true }
  }
  const diffMs = target - Date.now()
  if (diffMs <= 0) {
    return { label: 'Due now', isDue: true }
  }
  const diffHours = Math.round(diffMs / (1000 * 60 * 60))
  if (diffHours < 24) {
    return { label: `In ${Math.max(1, diffHours)}h`, isDue: false }
  }
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24))
  return {
    label: diffDays === 1 ? 'Tomorrow' : `In ${diffDays}d`,
    isDue: false,
  }
}

export function parseTagsInput(raw: string): string[] {
  const parts = raw
    .replace(/，/g, ',')
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean)
  return Array.from(new Set(parts)).slice(0, 10)
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
