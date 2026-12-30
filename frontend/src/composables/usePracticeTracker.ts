import { computed, ref, watch } from 'vue'
import { useAuth } from './useAuth'

export interface PracticeAnswerRecord {
  qid: string
  concept: string
  choice: string | null
  correct: boolean | null
  cause: string
  updatedAt: string
}

const PREFIX = 'deeptutor.practice_records.v1'

function isGuestUser(uid?: string): boolean {
  return !uid || uid.startsWith('guest_')
}

function loadRecords(uid?: string): Record<string, PracticeAnswerRecord> {
  if (!uid) return {}
  try {
    const store = isGuestUser(uid) ? sessionStorage : localStorage
    const raw = store.getItem(`${PREFIX}:${uid}`)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, PracticeAnswerRecord>) : {}
  } catch {
    return {}
  }
}

const { currentUser } = useAuth()
const records = ref<Record<string, PracticeAnswerRecord>>(loadRecords(currentUser.value?.userId))

watch(
  () => currentUser.value?.userId,
  (uid) => {
    records.value = loadRecords(uid)
  },
)

function persist() {
  const uid = currentUser.value?.userId
  if (!uid) return
  try {
    const store = isGuestUser(uid) ? sessionStorage : localStorage
    store.setItem(`${PREFIX}:${uid}`, JSON.stringify(records.value))
  } catch {
    // ignore storage quota
  }
}

export function usePracticeTracker() {
  const byConcept = computed(() => {
    const map: Record<string, { answered: number; hits: number; lastCause: string }> = {}
    for (const rec of Object.values(records.value)) {
      if (rec.choice === null) continue
      const cur = map[rec.concept] ?? { answered: 0, hits: 0, lastCause: '' }
      cur.answered += 1
      if (rec.correct === true) cur.hits += 1
      if (rec.correct === false && rec.cause) cur.lastCause = rec.cause
      map[rec.concept] = cur
    }
    return map
  })

  function recordPractice(entry: Omit<PracticeAnswerRecord, 'updatedAt'>) {
    records.value = {
      ...records.value,
      [entry.qid]: { ...entry, updatedAt: new Date().toISOString() },
    }
    persist()
  }

  function clearConceptPractice(conceptId: string) {
    const next: Record<string, PracticeAnswerRecord> = {}
    for (const [k, v] of Object.entries(records.value)) {
      if (v.concept !== conceptId) next[k] = v
    }
    records.value = next
    persist()
  }

  return {
    records,
    byConcept,
    recordPractice,
    clearConceptPractice,
  }
}
