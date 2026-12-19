import {biObject,type BiTable,type BiColumn} from './types.ts'
import {biNumber} from './arithmetic.ts'
/** Explicit typing; never coerce IDs, discard cells or silently round imported numbers. */
export function typeBiSource(table:BiTable,raw:unknown):BiTable{
 if(!biObject(raw)||Object.keys(raw).length!==table.columns.length||Object.keys(raw).some(key=>!table.columns.some(column=>column.id===key)))throw Error('bi_source_shape')
 const columns=table.columns.map(column=>{const type=raw[column.id];if(!['text','number','date','path'].includes(String(type)))throw Error('bi_source_shape');return {...column,type:type as BiColumn['type']}})
 for(const row of table.rows)for(const column of columns){const value=row[column.id];if(value===null||value===undefined)continue;if(column.type==='number')biNumber(value);if(column.type==='date'&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value+'T00:00:00Z').toISOString().slice(0,10)!==value))throw Error('bi_source_shape')}
 return {...table,columns}
}
