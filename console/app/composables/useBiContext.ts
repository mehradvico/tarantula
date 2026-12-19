export function useBiContext(){
 const context=useState<{uid:number;role:'owner'|'analyst'|'viewer';policyEnabled:boolean}|null>('bi-context',()=>null),loaded=useState('bi-context-loaded',()=>false)
 async function load(){if(loaded.value)return context.value;try{context.value=await $fetch('/api/bi/context');loaded.value=true;return context.value}catch{return null}}
 const restricted=computed(()=>context.value!==null&&context.value.role!=='owner')
 return {context,restricted,load}
}
