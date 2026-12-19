<template>
  <div class="behavior-page settings-page">
    <header class="intro"><div><h2>{{ $t("تنظیمات") }}</h2><p class="sub">{{ $t("زبان و نمایش پنل تارانتولا") }}</p></div><Languages :size="24" aria-hidden="true" /></header>
    <section class="card" aria-labelledby="language-title">
      <div class="section-head"><h3 id="language-title"><Languages :size="18" aria-hidden="true" />{{ $t("زبان رابط کاربری") }}</h3></div>
      <p class="hint">{{ $t("انتخاب زبان روی متن‌ها، اعداد و جهت نمایش پنل اعمال می‌شود.") }}</p>
      <div class="language-options" role="radiogroup" :aria-label="$t(&quot;زبان رابط کاربری&quot;)">
        <button type="button" role="radio" :aria-checked="language === 'fa'" :class="{selected:language==='fa'}" @click="setLanguage('fa')"><span class="language-name" lang="fa">{{ $t("فارسی") }}</span><span class="hint">{{ $t("راست‌به‌چپ") }}</span><Check v-if="language==='fa'" :size="18" aria-hidden="true" /></button>
        <button type="button" role="radio" :aria-checked="language === 'en'" :class="{selected:language==='en'}" @click="setLanguage('en')"><span class="language-name" lang="en">English</span><span class="hint">{{ $t("چپ‌به‌راست") }}</span><Check v-if="language==='en'" :size="18" aria-hidden="true" /></button>
      </div>
      <p class="hint" role="status">{{ $t("انتخاب شما در همین مرورگر ذخیره می‌شود.") }}</p>
    </section>
  </div>
</template>
<script setup lang="ts">
import { Check, Languages } from 'lucide-vue-next'
import '~/assets/css/behavior.css'
definePageMeta({title:'تنظیمات'})
const { language, setLanguage } = useLocale()
</script>
<style scoped>
.settings-page { max-width: 860px; }
.language-options { display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-block:20px; }
.language-options button { display:grid;grid-template-columns:1fr auto;gap:6px;padding:16px;text-align:start;min-block-size:88px;border:1px solid var(--separator);border-radius:var(--r-sm);background:var(--surface-2); }
.language-options button:hover { border-color:var(--label-3); }
.language-options .selected { border-color:var(--tint);background:var(--tint-fill); }
.language-name { font-size:16px;font-weight:500; }
.language-options .hint { grid-row:2; }
.language-options svg { grid-column:2;grid-row:1/3;align-self:center;color:var(--tint-text); }
@media(max-width:500px){.language-options{grid-template-columns:1fr;}}
</style>
