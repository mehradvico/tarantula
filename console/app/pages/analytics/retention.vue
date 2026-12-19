<template>
  <div class="workspace-page">
    <header class="workspace-heading">
      <div><h2>گروه ورود و بازگشت</h2><p>بازدیدکنندگان هر روز، در چه روزهایی دوباره به پاستیل برگشته‌اند؟</p></div>
      <NuxtLink class="workspace-button" to="/analytics/events">تحلیل رویدادها</NuxtLink>
    </header>
    <section class="card workspace-panel workspace-list">
      <label>بازه
        <select v-model.number="days">
          <option :value="7">۷ روز کامل و امروز</option><option :value="30">۳۰ روز کامل و امروز</option>
        </select>
      </label>
      <p v-if="status === 'pending'" role="status">در حال محاسبهٔ بازگشت…</p>
      <div v-else-if="error">
        <p role="alert">{{ behaviorError(error) }}</p><button class="workspace-button" @click="refresh()">تلاش دوباره</button>
      </div>
      <template v-else-if="data">
        <p v-if="!data.cohorts.some(row => row.visitors)">گروه ورود تازه‌ای در داده‌های این بازه دیده نشد.</p>
        <div class="retention-scroll" tabindex="0" role="region" aria-label="جدول بازگشت روزانه">
          <table>
            <thead><tr><th scope="col">روز ورود</th><th scope="col">بازدیدکنندگان</th><th v-for="offset in data.offsets" :key="offset" scope="col">روز {{ numbers.format(offset) }}</th></tr></thead>
            <tbody>
              <tr v-for="row in data.cohorts" :key="row.day">
                <th scope="row">{{ dayLabel(row.day) }}<small v-if="row.day === data.today">امروز</small></th>
                <td>{{ numbers.format(row.visitors) }}</td>
                <td v-for="(count, index) in row.returning" :key="data.offsets[index]"
                  :style="count !== null && row.visitors ? { '--intensity': count / row.visitors } : undefined">
                  <template v-if="count !== null && row.visitors">
                    <strong>{{ share(count, row.visitors) }}</strong><small>{{ numbers.format(count) }} نفر</small>
                  </template>
                  <span v-else-if="count === null" aria-label="روز کامل نشده">—</span>
                  <span v-else aria-label="گروه بدون بازدیدکننده">—</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>روز ورود از اولین فعالیت در داده‌های نگهداری‌شده می‌آید. شناسهٔ مرورگر مبنای شمارش است و روز جاری برای بازگشت تا پایان روز تهران کامل محسوب نمی‌شود.</p>
      </template>
    </section>
  </div>
</template>

<script setup lang="ts">
import { dayLabel, numbers, share } from '~/utils/dashboard'
import { behaviorError } from '~/utils/behavior'
import type { RetentionReport } from '~/utils/activity'

definePageMeta({ title: 'گروه ورود و بازگشت' })
const days = ref(7)
const { data, status, error, refresh } = useFetch<RetentionReport>('/api/analytics/retention', { query: { days } })
</script>

<style scoped>
.retention-scroll { overflow: auto; }
table { border-collapse: separate; border-spacing: 3px; inline-size: 100%; text-align: center; }
th, td { min-inline-size: 5.2rem; padding: 8px; border-radius: 6px; white-space: nowrap; }
td { background: rgb(26 112 176 / calc(.07 + .65 * var(--intensity, 0))); }
th[scope=row] { text-align: start; }
small { display: block; color: var(--label-2); }
</style>
