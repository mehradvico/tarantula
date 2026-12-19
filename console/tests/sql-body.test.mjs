import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Readable} from 'node:stream'
import {readSqlBody} from '../server/utils/sqlBody.ts'
function event(chunks,headers={}){const req=Readable.from(chunks);req.headers={'content-type':'application/json',...headers};req.method='POST';return {node:{req,res:{setHeader(){}}}}}
test('private SQL bodies have bounded chunked and declared sizes and reject malformed JSON',async()=>{
 assert.deepEqual(await readSqlBody(event(['{"a":','1}']),32),{a:1})
 await assert.rejects(()=>readSqlBody(event(['{}'],{'content-length':'100'}),8),{statusCode:413})
 await assert.rejects(()=>readSqlBody(event(['x'.repeat(32)]),8),{statusCode:413})
 await assert.rejects(()=>readSqlBody(event(['{bad}']),32),{statusCode:400})
 await assert.rejects(()=>readSqlBody(event(['{}'],{'content-type':'text/plain'}),32),{statusCode:415})
})
