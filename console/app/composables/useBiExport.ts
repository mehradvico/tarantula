export function useBiExport(){
 const {language,error}=useBiCopy(),exporting=ref(false),exportError=ref('');let disposed=false,controller:AbortController|undefined
 async function download(format:'csv'|'xlsx'|'print'|'pdf',body:Record<string,unknown>){if(exporting.value)return;exporting.value=true;exportError.value='';const popup=format==='print'?window.open('about:blank','_blank'):null;if(popup)popup.opener=null;controller=new AbortController()
  try{const response=await $fetch.raw<Blob>('/api/bi/export',{method:'POST',body:{...body,format,language:language.value},responseType:'blob',signal:controller.signal});if(disposed){popup?.close();return}const blob=response._data;if(!blob)throw Error();if(format==='print'){if(!popup)throw Error();const html=await blob.text();popup.document.open();popup.document.write(html);popup.document.close()}else{const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=response.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1]??'tarantula-report.'+format;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000)}}catch(reason){popup?.close();if(!disposed)exportError.value=error(reason)}finally{if(!disposed)exporting.value=false}
 }
 onBeforeUnmount(()=>{disposed=true;controller?.abort()});return {download,exporting,exportError}
}
