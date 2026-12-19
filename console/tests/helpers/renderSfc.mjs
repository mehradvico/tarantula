import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, resolve } from 'node:path'
import { stripTypeScriptTypes } from 'node:module'
import { parse, compileScript } from '@vue/compiler-sfc'
export async function loadSfc(relative, ssr=true) {
  const file=new URL('../../'+relative, import.meta.url)
  const {descriptor,errors}=parse(readFileSync(file,'utf8'),{filename:fileURLToPath(file)})
  if(errors.length)throw Error(String(errors[0]))
  let code=compileScript(descriptor,{id:'locale-render',inlineTemplate:true,templateOptions:{ssr}}).content
  code=code.replace(/^import ['"][^'"]+\.css['"]\s*;?\s*$/gm,'')
  code=code.replace(/from\s+(['"])([^'"]+)\1/g,(_all,_quote,spec)=>{
    if(spec.startsWith('~/'))spec=resolve(dirname(fileURLToPath(new URL('../../package.json',import.meta.url))),'app',spec.slice(2))
    else if(spec.startsWith('.'))spec=resolve(dirname(fileURLToPath(file)),spec)
    else return 'from '+JSON.stringify(import.meta.resolve(spec))
    if(!existsSync(spec)&&existsSync(spec+'.ts'))spec+='.ts'
    return 'from '+JSON.stringify(pathToFileURL(spec).href)
  })
  return (await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(code)+'\n//# sourceURL='+file.href+'\n').toString('base64'))).default
}
