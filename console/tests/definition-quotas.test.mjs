import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,resolve,dirname} from 'node:path'
import {readDefinitions,updateDefinitions} from '../server/utils/projectDefinitions.ts'
test('definition byte quotas reject oversized reads and preserve old data after oversized writes',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'tarantula-def-quota-')),file=join(folder,'definitions.json')
 try{
  await updateDefinitions(file,'a',()=>({rows:[{name:'original'}],result:true}))
  await assert.rejects(()=>updateDefinitions(file,'a',()=>({rows:[{value:'آ'.repeat(3*1024*1024)}],result:true})),{statusCode:413})
  assert.deepEqual(await readDefinitions(file,'a'),[{name:'original'}])
  await updateDefinitions(file,'a',()=>({rows:[{name:'next'}],result:true}));assert.ok((await readFile(file,'utf8')).includes('next'))
  await writeFile(file,'x'.repeat(4*1024*1024+1),'utf8');await assert.rejects(()=>readDefinitions(file,'a'),{statusCode:503})
 }finally{assert.equal(resolve(dirname(folder)),resolve(tmpdir()));await rm(folder,{recursive:true,force:true})}
})
