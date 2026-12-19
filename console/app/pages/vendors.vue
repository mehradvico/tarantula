<template>
  <div class="page">
    <div class="intro">
      <h2 class="large-title">کسب‌وکار</h2>
      <p class="sub">{{ $t("فروشگاه‌ها، کلینیک‌ها، آرایشگاه‌ها، مربی‌ها، پانسیون‌ها و مدرسه‌ها؛ هر کدام با علامت‌هایی که می‌گوید اول سراغ کدام بروید") }}</p>
    </div>

    <BusinessState :state="state" @retry="reload" />

    <template v-if="data">
      <div class="toolbar">
        <div class="seg-scroll"><SegmentedControl v-model="kind" :options="kinds" :label="$t(&quot;نوع کسب‌وکار&quot;)" /></div>
        <p class="count"><strong class="tabular">{{ $t(nf.format(shown.length)) }}</strong> کسب‌وکار ·
          <strong class="tabular">{{ $t(nf.format(attention)) }}</strong> {{ $t("نیازمند توجه") }}</p>
      </div>

      <section class="card vendor-results" :aria-label="$t(&quot;فهرست کسب‌وکارها&quot;)">
        <p v-if="!shown.length" class="empty" role="status">{{ localeUi.language.value === 'fa' ? 'در این گروه کسب‌وکاری پیدا نشد.' : 'No vendors found in this category.' }}</p>
        <div v-else :key="pageSize + ':' + page" class="table-wrap" tabindex="0" :aria-label="$t('فهرست کسب‌وکارها')">
          <table>
            <thead>
              <tr>
                <th scope="col">کسب‌وکار</th>
                <th scope="col">{{ $t("نوع") }}</th>
                <th scope="col">{{ $t("شهر") }}</th>
                <th scope="col">{{ $t("امتیاز") }}</th>
                <th scope="col">{{ $t("فروش ۳۰ روز") }}</th>
                <th scope="col">{{ $t("علامت‌ها") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="v in pageRows" :key="`${v.facts.kind}-${v.facts.id}`">
                <th scope="row" class="name">{{ v.facts.name || $t('—') }}</th>
                <td>{{ $t(KIND_LABEL[v.facts.kind]) }}</td>
                <td>{{ $t(v.facts.city ?? '—') }}</td>
                <td class="tabular">{{ $t(v.facts.ratingCount ? `${nf.format(Math.round(v.facts.rating * 10) / 10)} (${nf.format(v.facts.ratingCount)})` : '—') }}</td>
                <td class="tabular">{{ $t(sales(v)) }}</td>
                <td>
                  <span v-if="!v.signals.length" class="ok">{{ $t("سالم") }}</span>
                  <ul v-else class="tags"><li v-for="s in v.signals" :key="s" :class="tone(s)">{{ $t(SIGNAL_LABEL[s] ?? s) }}</li></ul>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <ReportPagination :total="shown.length" :page="page" :page-size="pageSize" :sizes="[25, 50, 100]" @update:page="setPage" @update:page-size="setPageSize" />
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { KIND_LABEL, SIGNAL_LABEL, useBusiness, type VendorRow, type VendorsReport } from '~/composables/useBusiness'
const localeUi = useLocale()


definePageMeta({ title: 'کسب‌وکارها' })

const nf = localeUi.numberFormatter()
const { data, state, reload } = useBusiness<VendorsReport>('vendors')

const kind = ref('all')
const kinds = [{ label: 'همه', value: 'all' }, ...Object.entries(KIND_LABEL).map(([value, label]) => ({ label, value }))]
const shown = computed(() => (data.value?.vendors ?? []).filter((v) => kind.value === 'all' || v.facts.kind === kind.value))
const { page, pageSize, pageRows, setPage, setPageSize } = useReportPagination(shown)
const attention = computed(() => shown.value.filter((v) => v.signals.length).length)

const sales = (v: VendorRow) =>
  v.facts.kind === 'school' ? '—' : `${nf.format(v.facts.sales30DaysCount)} · ${nf.format(v.facts.sales30DaysAmount)} تومان`
const tone = (s: string) => (s === 'low_rating' || s === 'no_sales_30d' ? 'warn' : 'bad')
</script>

<style scoped>
.page { max-width: 1180px; margin-inline: auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.large-title { font-size: var(--t-large-title); font-weight: 600; line-height: 1.2; }
.sub { margin-top: 4px; color: var(--label-2); font-size: var(--t-callout); line-height: 1.7; }
.seg-scroll { max-width: 100%; overflow-x: auto; scrollbar-width: none; }
.toolbar { display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
.count { color: var(--label-2); font-size: var(--t-subhead); }
.count strong { color: var(--label); }
.vendor-results { padding: 12px; display: grid; gap: 9px; min-inline-size: 0; border-radius: 14px; }
.vendor-results .empty { padding: 18px 8px; text-align: center; color: var(--label-2); }
.table-wrap { overflow: auto; max-block-size: 560px; border: 1px solid var(--separator); border-radius: 9px; min-inline-size: 0; }
.table-wrap:focus-visible { outline: 2px solid var(--tint); outline-offset: 2px; }
thead th { position: sticky; inset-block-start: 0; background: var(--surface-2); color: var(--label-2); }
tbody tr:hover { background: var(--tint-fill); }
table { width: 100%; border-collapse: collapse; font-size: var(--t-subhead); min-width: 720px; }
th { text-align: start; color: var(--label-3); font-weight: 600; font-size: var(--t-footnote); padding: 12px 10px; }
td, th[scope='row'] { padding: 12px 10px; border-top: 1px solid var(--separator-soft); vertical-align: middle; }
.name { color: var(--label); font-weight: 600; font-size: var(--t-subhead); }
.ok { color: var(--ok); font-weight: 600; }
.tags { margin: 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 6px; }
.tags li { padding: 3px 10px; border-radius: var(--r-pill); font-size: var(--t-caption); font-weight: 600; }
.tags .bad { background: rgb(255 69 58 / 0.14); color: #ff9b94; }
.tags .warn { background: rgb(255 214 10 / 0.12); color: var(--warn); }
</style>
