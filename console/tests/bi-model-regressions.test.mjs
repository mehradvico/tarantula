import assert from 'node:assert/strict'
import {test} from 'node:test'
import {importBiCsv,importBiJson} from '../shared/bi/sources.ts'
import {typeBiSource} from '../shared/bi/schema.ts'
import {evaluateBiModel,parseBiModel} from '../shared/bi/model.ts'
import {suggestBiQuestion} from '../shared/bi/assistant.ts'
import {dashboardFilters} from '../server/utils/dashboardParameters.ts'
const now='2026-11-22T00:00:00Z'
test('source names with fallback collisions terminate and preserve every original column',()=>{
 const table=importBiCsv('c2,not a field,c2_1\n1,2,3')
 assert.equal(new Set(table.columns.map(column=>column.id)).size,3)
 assert.deepEqual(Object.values(table.rows[0]),['1','2','3'])
 const json=importBiJson('[{"c2":"1","not a field":"2","c2_1":"3"}]')
 assert.equal(new Set(json.columns.map(column=>column.id)).size,3)
})
test('explicit source typing preserves leading-zero identifiers and exact decimal values',()=>{
 const input=importBiCsv('id,amount,day\n001,9007199254740993.25,2026-11-22')
 const typed=typeBiSource(input,{id:'text',amount:'number',day:'date'})
 assert.deepEqual(typed.rows[0],{id:'001',amount:'9007199254740993.25',day:'2026-11-22'})
 assert.throws(()=>typeBiSource(importBiCsv('day\n2026-02-30'),{day:'date'}))
 assert.throws(()=>typeBiSource(input,{id:'text'}))
})
test('many-to-one model preserves exact arithmetic and rejects fanout or incomplete lookup',()=>{
 const spec={inputs:[{alias:'main',kind:'source',sourceId:'a'},{alias:'lookup',kind:'source',sourceId:'b'}],joins:[{left:'main',leftField:'id',right:'lookup',rightField:'id',kind:'left'}],outputs:[{id:'id',label:'ID',field:'main.id',places:0},{id:'ratio',label:'Ratio',expression:'main.amount / lookup.divisor',places:2}],filters:[],sortBy:'id',descending:false,limit:100,visualization:{kind:'bar',measure:'ratio'}}
 const main={...typeBiSource(importBiCsv('id,amount\na,9007199254740993'),{id:'text',amount:'number'}),generatedAt:now},lookup=typeBiSource(importBiCsv('id,divisor\na,3'),{id:'text',divisor:'number'})
 const inputs=new Map([['main',main],['lookup',lookup]])
 assert.ok(parseBiModel(spec));assert.equal(evaluateBiModel(spec,inputs).rows[0].ratio,'3002399751580331')
 assert.throws(()=>evaluateBiModel(spec,new Map([['main',main],['lookup',{...lookup,rows:[...lookup.rows,...lookup.rows]}]])),/bi_join_not_unique/)
 assert.throws(()=>evaluateBiModel(spec,new Map([['main',main],['lookup',{...lookup,truncated:true}]])),/bi_model_incomplete_source/)
})
test('typed shared dashboard values reject invalid date/unknown parameter without ignoring input',()=>{
 globalThis.createError=options=>Object.assign(new Error(options.statusMessage),options)
 const board={spec:{parameters:[{id:'day',label:'Day',field:'day',operator:'eq',type:'date',defaultValue:'',cards:['card']}]}}
 assert.deepEqual(dashboardFilters(board,'card',{day:'2026-11-22'}),[{field:'day',operator:'eq',value:'2026-11-22'}])
 assert.throws(()=>dashboardFilters(board,'card',{day:'2026-02-30'}))
 assert.throws(()=>dashboardFilters(board,'card',{other:'IR'}))
})
test('plain language helper refuses unsupported periods and financial metrics instead of guessing',()=>{
 assert.throws(()=>suggestBiQuestion('most viewed pages in 14 days'),/bi_question_unsupported/)
 assert.throws(()=>suggestBiQuestion('product revenue in 30 days'),/bi_question_unsupported/)
 assert.equal(suggestBiQuestion('least viewed pages in 30 days').query.descending,false)
})
