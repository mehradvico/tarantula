import assert from 'node:assert/strict'
import {test} from 'node:test'
import {parseExperimentSpec,parseExperimentSnapshot,experimentVariant} from '../shared/growth/experiments.ts'
const experiment={key:'checkout',name:'Checkout',enabled:true,salt:'fixed_salt',goal:'checkout:complete',conditions:{countries:[],languages:[],appVersions:[]},variants:[{key:'control',weight:50},{key:'variant',weight:50}]}
const snapshot={schemaVersion:1,projectId:'pastil',version:1,publishedAt:'2026-11-22T00:00:00Z',experiments:[experiment]}
test('experiment validation matches actual objective event names and bounded allocations',()=>{
 assert.ok(parseExperimentSpec({experiments:[experiment]}));assert.ok(parseExperimentSpec({experiments:[{...experiment,goal:'$pageview'}]}));assert.ok(parseExperimentSnapshot(snapshot))
 for(const change of [{goal:'$heartbeat'},{goal:'experiment_exposure'},{goal:'invalid space'},{key:'constructor'},{variants:[{key:'a',weight:40},{key:'b',weight:40}]},{variants:[{key:'a',weight:50},{key:'a',weight:50}]}])assert.equal(parseExperimentSpec({experiments:[{...experiment,...change}]}),null)
})
test('assignment is stable for a subject and revision, missing subjects and ineligible targets use no variant',()=>{
 const variants=[];for(let i=0;i<1000;i++){const value=experimentVariant(snapshot,'checkout','anon'+i);assert.equal(value,experimentVariant(snapshot,'checkout','anon'+i));variants.push(value)}
 const control=variants.filter(value=>value==='control').length;assert.ok(control>350&&control<650);assert.equal(experimentVariant(snapshot,'checkout',undefined),null);assert.equal(experimentVariant({...snapshot,experiments:[{...experiment,enabled:false}]},'checkout','anon'),null)
 const targeted={...snapshot,experiments:[{...experiment,conditions:{countries:['IR'],languages:['fa'],appVersions:[]}}]};assert.equal(experimentVariant(targeted,'checkout','anon',{country:'US',language:'fa'}),null);assert.ok(experimentVariant(targeted,'checkout','anon',{country:'IR',language:'fa-IR'}))
})
