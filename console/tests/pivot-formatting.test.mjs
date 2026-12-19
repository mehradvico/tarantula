import assert from 'node:assert/strict'
import {test} from 'node:test'
import {parsePivotFormatRule,pivotCellFormat} from '../shared/reports/pivotFormatting.ts'
const draft={mode:'thresholds',lower:'۱۰',upper:'۲۰',direction:'higher'}
test('thresholds require bounded explicit numbers, preserve zero/negative values, and accept localized decimal digits',()=>{
 assert.deepEqual(parsePivotFormatRule(draft),{mode:'thresholds',lower:10,upper:20,direction:'higher'})
 assert.deepEqual(parsePivotFormatRule({...draft,lower:'−۲٫۵',upper:'0'}),{mode:'thresholds',lower:-2.5,upper:0,direction:'higher'})
 assert.equal(parsePivotFormatRule({...draft,mode:'off'}),null)
 for(const change of [{lower:''},{lower:'1e3'},{lower:'Infinity'},{lower:'1,000'},{upper:'9'},{upper:'9007199254740992'},{lower:'1'.repeat(41)},{direction:'automatic'}])assert.throws(()=>parsePivotFormatRule({...draft,...change}))
})
test('formatting never turns unknown or truncated cells into success or failure; thresholds do not change numeric values',()=>{
 const rule=parsePivotFormatRule(draft)
 for(const value of [null,undefined,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])assert.deepEqual(pivotCellFormat(value,rule),{tone:'unknown',label:''})
 assert.deepEqual(pivotCellFormat(15,rule,true),{tone:'unknown',label:''})
 assert.deepEqual(pivotCellFormat(15,undefined),{tone:'neutral',label:''})
 assert.deepEqual(pivotCellFormat(9,rule),{tone:'negative',label:'کمتر از حد پایین'})
 assert.deepEqual(pivotCellFormat(10,rule),{tone:'neutral',label:'در محدوده'})
 assert.deepEqual(pivotCellFormat(20,rule),{tone:'neutral',label:'در محدوده'})
 assert.deepEqual(pivotCellFormat(21,rule),{tone:'positive',label:'بیشتر از حد بالا'})
 assert.equal(pivotCellFormat(9,{...rule,direction:'lower'}).tone,'positive')
 assert.deepEqual(pivotCellFormat(0,{mode:'sign'}),{tone:'neutral',label:'صفر'})
 assert.deepEqual(pivotCellFormat(-1,{mode:'sign'}),{tone:'negative',label:'منفی'})
})
