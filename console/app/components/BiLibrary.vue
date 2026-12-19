<template>
 <section class="card bi-library">
  <header class="section-head library-header">
   <h3><FolderOpen :size="17" aria-hidden="true" />{{ c('library') }}</h3>
   <div v-if="workspace.role!=='viewer'" class="bi-actions">
    <NuxtLink to="/reports/explore" class="primary"><Plus :size="16" aria-hidden="true" />{{ c('nativeBuilder') }}</NuxtLink>
    <NuxtLink v-if="workspace.role==='owner'" to="/reports/sql" class="secondary"><Database :size="16" aria-hidden="true" />{{ c('sqlBuilder') }}</NuxtLink>
    <NuxtLink to="/bi?tab=dashboard" class="secondary"><LayoutDashboard :size="16" aria-hidden="true" />{{ c('dashboardBuilder') }}</NuxtLink>
   </div>
  </header>
  <div class="bi-fields library-filters">
   <label>{{ c('search') }}<input v-model="search" type="search" :placeholder="c('search')" /></label>
   <label>{{ c('folder') }}<SearchableSelect v-model="folder" :options="folderOptions" :label="c('folder')" /></label>
   <label>{{ kindLabel }}<SearchableSelect v-model="kind" :options="kindOptions" :label="kindLabel" :searchable="false" /></label>
  </div>
  <p v-if="!visible.length" class="bi-empty">{{ c('empty') }}</p>
  <template v-else>
   <ul class="bi-list library-results">
    <li v-for="item in pageRows" :key="item.kind+item.id">
     <component :is="icons[item.kind]" :size="20" class="library-icon" aria-hidden="true" />
     <div class="bi-grow">
      <strong dir="auto">{{ item.name }}</strong>
      <small>{{ c(item.kind) }} · {{ c('version') }} {{ nf.format(item.version) }} · {{ item.folder ? workspace.folders.find(row => row.id === item.folder)?.name ?? c('unfiled') : c('unfiled') }}</small>
      <div v-if="item.tags.length" class="library-tags">
       <span v-for="tag in item.tags" :key="tag" class="bi-badge">{{ tag }}</span>
      </div>
     </div>
     <div class="bi-actions">
      <button class="secondary" type="button" :disabled="busy" @click="$emit('view',item)"><Eye :size="15" aria-hidden="true" />{{ c('open') }}</button>
      <button v-if="canEdit(item)" class="icon-button" type="button" :aria-label="c('metadata')" :disabled="busy" @click="select(item)"><Tags :size="16" aria-hidden="true" /></button>
      <button v-if="workspace.role!=='viewer'" class="icon-button" type="button" :aria-label="c('history')" :disabled="busy" @click="$emit('inspect',item,'history')"><History :size="16" aria-hidden="true" /></button>
      <button v-if="workspace.role!=='viewer'" class="icon-button" type="button" :aria-label="c('lineage')" :disabled="busy" @click="$emit('inspect',item,'lineage')"><GitBranch :size="16" aria-hidden="true" /></button>
      <NuxtLink :to="item.href" class="icon-button" :aria-label="c('edit')"><ExternalLink :size="16" aria-hidden="true" /></NuxtLink>
     </div>
    </li>
   </ul>
   <ReportPagination :total="visible.length" :page="page" :page-size="pageSize" @update:page="setPage" />
  </template>
  <form v-if="selected" class="bi-subsection" @submit.prevent="saveMeta"><h3>{{ c('metadata') }} · {{ selected.name }}</h3><fieldset :disabled="busy" class="bi-fields"><label>{{ c('folder') }}<SearchableSelect v-model="selectedFolder" :options="editFolders" :label="c('folder')" :disabled="busy"/></label><label>{{ c('tags') }}<input v-model="tags" :placeholder="c('tagHint')" maxlength="200"/></label><label v-if="workspace.role==='owner'">{{ c('ownerId') }}<input v-model="owner" inputmode="numeric" maxlength="10"/></label></fieldset><div class="bi-actions"><button class="primary" type="submit" :disabled="busy">{{ c('save') }}</button><button class="secondary" type="button" :disabled="busy" @click="selected=null">{{ c('cancel') }}</button></div></form>
  <form v-if="workspace.role==='owner'" class="bi-subsection bi-inline" @submit.prevent="addFolder"><label>{{ c('folderName') }}<input v-model="newFolder" maxlength="60" :disabled="busy"/></label><button class="secondary" type="submit" :disabled="busy||!newFolder.trim()"><FolderPlus :size="16"/>{{ c('addFolder') }}</button><div class="bi-actions"><button v-for="item in workspace.folders" :key="item.id" class="bi-badge" type="button" :disabled="busy" @click="deleteFolder(item.id)">{{ item.name }} <Trash2 :size="13"/></button></div></form>
 </section>
</template>
<script setup lang="ts">
import {FolderOpen,FolderPlus,Database,LayoutDashboard,Plus,Eye,Tags,History,GitBranch,ExternalLink,Trash2,TableProperties,Network,Terminal} from 'lucide-vue-next'
import type {BiContent,BiKind} from '../../shared/bi/types'
import type {BiClientWorkspace} from '../composables/useBiWorkspace'
const props=defineProps<{workspace:BiClientWorkspace;busy:boolean;commit:(operation:string,payload?:Record<string,unknown>)=>Promise<unknown>}>()
defineEmits<{view:[item:BiContent];inspect:[item:BiContent,mode:'history'|'lineage']}>()
const {c,nf,language}=useBiCopy(),search=ref(''),folder=ref(''),kind=ref(''),newFolder=ref(''),selected=ref<BiContent|null>(null),selectedFolder=ref('unfiled'),tags=ref(''),owner=ref('')
const icons={report:TableProperties,explore:TableProperties,dashboard:LayoutDashboard,sql:Terminal,model:Network}
const folderOptions=computed(()=>[{value:'',label:c('all'),raw:true},{value:'unfiled',label:c('unfiled'),raw:true},...props.workspace.folders.map(row=>({value:row.id,label:row.name,raw:true}))]),editFolders=computed(()=>folderOptions.value.slice(1))
const kindLabel = computed(() => language.value === 'fa' ? 'نوع گزارش' : 'Report type')
const kindOptions = computed(() => [
 {value:'',label:c('all'),raw:true},
 ...(Object.keys(icons) as BiKind[]).map(value => ({value,label:c(value),raw:true})),
])
const normalize=(value:string)=>value.normalize('NFKC').replace(/ي/g,'ی').replace(/ك/g,'ک').toLowerCase()
const visible = computed(() => {
 const term = normalize(search.value.trim())
 return props.workspace.content.filter(item =>
  (!kind.value || item.kind === kind.value)
  && (!folder.value || (folder.value === 'unfiled' ? !item.folder : item.folder === folder.value))
  && normalize(item.name + ' ' + item.tags.join(' ')).includes(term))
})
const { page, pageSize, pageRows, setPage } = useReportPagination(visible, 12)
const canEdit=(item:BiContent)=>props.workspace.role==='owner'||props.workspace.role==='analyst'&&item.owner===props.workspace.uid
function select(item:BiContent){selected.value=item;selectedFolder.value=item.folder??'unfiled';tags.value=item.tags.join(', ');owner.value=String(item.owner??props.workspace.uid)}
async function saveMeta(){if(!selected.value||props.busy)return;try{await props.commit('metadata.save',{kind:selected.value.kind,id:selected.value.id,folder:selectedFolder.value==='unfiled'?null:selectedFolder.value,tags:tags.value.split(/[,،]/).map(value=>value.trim()).filter(Boolean),...(props.workspace.role==='owner'?{owner:Number(owner.value)}:{})});selected.value=null}catch{}}
async function addFolder(){try{await props.commit('folder.save',{name:newFolder.value.trim()});newFolder.value=''}catch{}}
async function deleteFolder(id:string){if(!window.confirm(c('confirmRemove')))return;try{await props.commit('folder.delete',{id})}catch{}}
</script>
<style scoped>
.library-header h3 { display: inline-flex; align-items: center; gap: 8px; }
.library-header { padding-block-end: 12px; border-block-end: 1px solid var(--separator-soft); }
.library-filters { grid-template-columns: minmax(0, 2fr) repeat(2, minmax(0, 1fr)); margin-block: 16px; }
.library-results { margin-block: 0 4px; }
.library-results > li { padding-inline: 8px; }
.library-results > li:hover { background: var(--tint-fill); }
.library-results strong { font-weight: 600; font-size: var(--t-subhead); }
.library-results small { color: var(--label-2); }
.library-icon { flex-shrink: 0; color: var(--tint-text); }
.library-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-block-start: 5px; }
@media (max-width: 850px) {
 .library-filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
 .library-filters > :first-child { grid-column: 1 / -1; }
}
@media (max-width: 480px) { .library-filters { grid-template-columns: minmax(0, 1fr); } }
</style>
