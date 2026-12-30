import { ref } from 'vue'

const isVideoOpen = ref(false)
const videoConceptId = ref('K30')

export function useAiVideo() {
  function openAiVideo(conceptId: string) {
    videoConceptId.value = conceptId || 'K30'
    isVideoOpen.value = true
  }

  function closeAiVideo() {
    isVideoOpen.value = false
  }

  return {
    isVideoOpen,
    videoConceptId,
    openAiVideo,
    closeAiVideo,
  }
}
