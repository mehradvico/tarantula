import {createHash} from 'node:crypto'
const entries=new Map<string,{value:unknown;bytes:number;expires:number}>();let bytes=0
export const biCacheKey=(project:string,scope:string,query:unknown)=>createHash('sha256').update(JSON.stringify([project,scope,query])).digest('hex')
export function readBiCache<T>(key:string):T|undefined{const hit=entries.get(key);if(!hit)return;if(hit.expires<=Date.now()){entries.delete(key);bytes-=hit.bytes;return}entries.delete(key);entries.set(key,hit);return structuredClone(hit.value) as T}
export function writeBiCache(key:string,value:unknown){
 const size=Buffer.byteLength(JSON.stringify(value),'utf8');if(size>512*1024)return
 const previous=entries.get(key);if(previous){bytes-=previous.bytes;entries.delete(key)}
 while(entries.size>=32||bytes+size>8*1024*1024){const oldest=entries.keys().next().value as string|undefined;if(!oldest)break;bytes-=entries.get(oldest)!.bytes;entries.delete(oldest)}
 entries.set(key,{value:structuredClone(value),bytes:size,expires:Date.now()+15000});bytes+=size
}
export function clearBiCache(){entries.clear();bytes=0}
