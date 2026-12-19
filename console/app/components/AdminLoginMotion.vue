<template>
  <div v-if="active" ref="overlay" class="login-motion" :class="{ gentle: reduced }"
    :style="{ '--rush': rush }" role="dialog" aria-modal="true" :aria-label="$t('تارانتولا')"
    tabindex="-1" @keydown.esc.prevent="finish">
    <TarantulaWeb v-if="!reduced" />
    <div class="anchor">
      <div class="flight">
        <div class="strike">
          <img :src="pose" class="mascot" width="250" height="250" alt="" draggable="false" />
        </div>
      </div>
    </div>
    <button type="button" class="skip-motion" @click="finish">{{ $t('ادامه') }}</button>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{ active: boolean }>()
const emit = defineEmits<{ done: [] }>()
const still = '/motion/tarantula-still.webp'
const overlay = ref<HTMLDivElement>()
const reduced = ref(false)
function cameraScale() {
  return Math.max(window.innerWidth, window.innerHeight) * 1.08 / Math.min(250, window.innerWidth * .86)
}
// Give the compositor the final scale before the overlay and its keyframes first exist.
const rush = ref(import.meta.client ? cameraScale() : 1)
const pose = ref(still)
let performanceBlob: Blob | undefined
let playUrl = ''
let preference: MediaQueryList | undefined
let request: AbortController | undefined
let deadline: ReturnType<typeof setTimeout> | undefined
let started = 0

function usePerformance() {
  if (!performanceBlob || playUrl) return
  // A fresh image timeline for each successful login, including a second login in the same tab.
  playUrl = URL.createObjectURL(performanceBlob)
  pose.value = playUrl
}

async function preload() {
  if (reduced.value || performanceBlob || request) return
  const controller = new AbortController()
  request = controller
  try {
    const response = await fetch('/motion/tarantula-performance.webp', { signal: controller.signal })
    if (!response.ok) return
    performanceBlob = await response.blob()
    if (started && performance.now() - started < 100) usePerformance()
  } catch {
    // The transparent still follows the same descent and jump if the animation is unavailable.
  } finally {
    if (request === controller) request = undefined
  }
}

function measure() {
  rush.value = cameraScale()
}

function stop() {
  clearTimeout(deadline)
  started = 0
  pose.value = still
  if (playUrl) URL.revokeObjectURL(playUrl)
  playUrl = ''
}

function finish() {
  if (!props.active) return
  stop()
  emit('done')
}

function play() {
  if (!props.active || started) return
  if (document.hidden) return finish()
  measure()
  started = performance.now()
  if (!reduced.value) usePerformance()
  overlay.value?.focus({ preventScroll: true })
  deadline = setTimeout(finish, reduced.value ? 280 : 4000)
}

function motionPreference() {
  reduced.value = preference?.matches ?? false
  if (reduced.value) {
    request?.abort()
    if (started) finish()
  } else {
    void preload()
  }
}

function visibilityChanged() {
  if (document.hidden) finish()
}

watch(() => props.active, active => active ? play() : stop(), { flush: 'post' })
onMounted(() => {
  preference = matchMedia('(prefers-reduced-motion: reduce)')
  motionPreference()
  preference.addEventListener('change', motionPreference)
  window.addEventListener('resize', measure)
  document.addEventListener('visibilitychange', visibilityChanged)
  if (props.active) play()
})
onBeforeUnmount(() => {
  stop()
  request?.abort()
  preference?.removeEventListener('change', motionPreference)
  window.removeEventListener('resize', measure)
  document.removeEventListener('visibilitychange', visibilityChanged)
})
</script>

<style scoped>
.login-motion {
  --size: min(250px, 86vw);
  position: fixed;
  inset: 0;
  z-index: 1000;
  overflow: hidden;
  outline: none;
  isolation: isolate;
  contain: strict;
  background: radial-gradient(ellipse at 27% 15%, #32251e88, transparent 57%),
              radial-gradient(ellipse at 69% 42%, #22293b99, transparent 62%), #0d0e12;
  animation: reveal-console 4s linear both;
}
.anchor { position: absolute; top: 50%; left: 50%; width: var(--size); height: var(--size); transform: translate(-50%, -50%); }
.flight { position: relative; width: 100%; height: 100%; animation: descend 4s both; }
.flight::before {
  content: '';
  position: absolute;
  bottom: 72%;
  left: 50%;
  width: 1px;
  height: 110vmax;
  background: #eb7728;
  transform-origin: top;
  animation: release 4s linear both;
}
.strike { width: 100%; height: 100%; animation: spring 4s linear both; will-change: transform; }
.mascot { display: block; width: 100%; height: 100%; object-fit: contain; }
@keyframes descend {
  0% { transform: translate(-4px, calc(-50vh - var(--size)*.42)) rotate(-3deg); animation-timing-function: cubic-bezier(.33,.04,.24,1); }
  31.5% { transform: translate(0, 4px) rotate(.9deg); animation-timing-function: ease-in-out; }
  35% { transform: translate(0, -2px) rotate(-.45deg); animation-timing-function: ease-out; }
  40%, 100% { transform: none; }
}
@keyframes release {
  0%, 81% { transform: scaleY(1); opacity: 1; }
  88%, 100% { transform: scaleY(.1); opacity: 0; }
}
@keyframes spring {
  0%, 77% { transform: scale(1); }
  81% { transform: scale(.96); animation-timing-function: ease-in; }
  83.5% { transform: scale(1.02); }
  85.5% { transform: scale(calc(.94 + .06 * var(--rush))); }
  87.5% { transform: scale(calc(.66 + .34 * var(--rush))); }
  89.8%, 100% { transform: scale(var(--rush)); }
}
@keyframes reveal-console {
  0%, 94% { opacity: 1; }
  99%, 100% { opacity: 0; }
}
.gentle.login-motion { animation: gentle-reveal 280ms ease-out both; }
.gentle .flight, .gentle .strike { animation: none; will-change: auto; }
.gentle .flight::before { display: none; }
@media (prefers-reduced-motion: reduce) {
  .login-motion.gentle { animation-duration: 280ms !important; }
}
@keyframes gentle-reveal { from { opacity: 1; } to { opacity: 0; } }
.skip-motion {
  position: absolute;
  inset-block-end: max(18px, env(safe-area-inset-bottom));
  inset-inline-end: 18px;
  min-block-size: 44px;
  padding-inline: 16px;
  color: #fff;
  background: #211c18;
  border: 1px solid var(--tint);
  border-radius: var(--r-md);
}
.skip-motion:not(:focus-visible) { clip-path: inset(50%); pointer-events: none; }
</style>
