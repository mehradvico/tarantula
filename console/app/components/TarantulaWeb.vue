<template>
  <svg class="silk" viewBox="-600 -600 1200 1200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path v-for="(strand, i) in strands" :key="i" :d="strand.d" pathLength="1"
      :class="{ spoke: strand.spoke }"
      :style="{ animationDelay: strand.delay + 's', animationDuration: strand.duration + 's' }" />
  </svg>
</template>

<script setup lang="ts">
// Twenty-one supporting threads and fifteen continuous scalloped rings; geometry is computed once.
const count = 21
const tau = 2 * Math.PI
const levels = Array.from({ length: 15 }, (_, j) => .034 + .966*(j/14)**1.27)
function angleAt(i: number) {
  return i*tau/count - 1.22 + .049*Math.sin(i*9.17)
}
const angles = Array.from({ length: count }, (_, i) => angleAt(i))
function node(i: number, r: number) {
  const angle = angleAt(i) + .025*r*Math.sin(i*2.17)
  const reach = 1070*r*(1 + .076*Math.cos(i*3.6) + .033*Math.sin(i*2.1 + r*7.5))
  return { x: reach*Math.cos(angle), y: reach*Math.sin(angle)*.96 }
}
type Strand = { d: string; delay: number; duration: number; spoke: boolean }
const strands: Strand[] = angles.map((angle, i) => {
  const points = levels.map(r => node(i,r)).map(p => `L${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
  return { d: 'M0 0 '+points.join(' '),
    delay: 1.16 + .29*(.5+.5*Math.sin(angle*2+.9)), duration: .87, spoke: true }
})
for (const [j,r] of levels.entries()) {
  const start = Math.floor(j*1.60) % count
  const p = node(start,r)
  let d = `M${p.x.toFixed(1)} ${p.y.toFixed(1)}`
  for (let k = 0; k < count; k++) {
    const i = (start + k) % count
    const a = node(i,r), b = node((i+1)%count,r)
    const sag = .955 + .015*Math.sin(i*3.67+j*2.43)
    const x = sag*(a.x+b.x)/2, y = sag*(a.y+b.y)/2 + 3*r
    d += ` Q${x.toFixed(1)} ${y.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`
  }
  strands.push({ d, delay: 1.30 + r*1.29, duration: .24 + .31*r, spoke: false })
}
</script>

<style scoped>
.silk { position: absolute; inset: 0; inline-size: 100%; block-size: 100%; pointer-events: none; }
path {
  fill: none;
  stroke: #c55c1d;
  stroke-opacity: .78;
  stroke-width: 1.13;
  stroke-linecap: round;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  animation: weave linear both;
}
.spoke { stroke: #ef7425; stroke-width: 1.31; stroke-opacity: .87; }
@keyframes weave {
  0% { opacity: 0; stroke-dashoffset: 1; }
  0.5% { opacity: 1; }
  100% { opacity: 1; stroke-dashoffset: 0; }
}
</style>
