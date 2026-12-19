import type {ExploreFilter,ExploreQuery,Visualization} from '../reports/exploration.ts'
export type BiKind='report'|'explore'|'dashboard'|'sql'|'model'
export type BiRole='owner'|'analyst'|'viewer'
export type Cell=string|null
export interface BiColumn{id:string;label:string;type:'text'|'number'|'date'|'path';additive?:boolean}
export interface BiTable{columns:BiColumn[];rows:Record<string,Cell>[];truncated:boolean;generatedAt:string;groupBy?:'day'|'week'|'month';title?:string;visualization?:Visualization;lineage?:string[]}
export interface BiRule{source:string;columns:string[];filters:ExploreFilter[]}
export interface BiMember{uid:number;role:BiRole;folders:string[];rules:BiRule[]}
export interface BiPolicy{enabled:boolean;revision:number;members:BiMember[]}
export interface BiFolder{id:string;name:string;owner:number}
export interface BiMeta{kind:BiKind;id:string;folder:string|null;tags:string[];owner:number;updatedAt:string}
export interface BiInput{alias:string;kind:'query'|'source'|'sql';query?:ExploreQuery;sourceId?:string;queryId?:string}
export interface BiJoin{left:string;leftField:string;right:string;rightField:string;kind:'left'|'inner';many?:boolean}
export interface BiOutput{id:string;label:string;field?:string;expression?:string;places:number}
export interface BiModelSpec{inputs:BiInput[];joins:BiJoin[];outputs:BiOutput[];filters:ExploreFilter[];sortBy:string;descending:boolean;limit:number;visualization?:Visualization}
export interface BiModelRevision{version:number;name:string;spec:BiModelSpec;updatedAt:string}
export interface BiModel extends BiModelRevision{id:string;owner:number;createdAt:string;history:BiModelRevision[]}
export interface BiSourceSync{enabled:boolean;minutes:number;nextAt:string;lastRun?:string;lastError?:string}
export interface BiSource{id:string;name:string;kind:'table'|'http';version:number;owner:number;createdAt:string;updatedAt:string;table:BiTable;privateConfig?:string;endpointHost?:string;sync?:BiSourceSync}
export interface BiShare{id:string;hash:string;kind:BiKind;contentId:string;contentVersion:number;contentHash:string;owner:number;expiresAt:string;origins:string[];createdAt:string;revoked:boolean;mode?:'admin'|'external';boundScope?:string}
export interface BiSubscription{id:string;kind:BiKind;contentId:string;owner:number;frequency:'daily'|'weekly';hour:number;timeZone?:'UTC'|'Asia/Tehran';enabled:boolean;nextAt:string;lastRun?:string;lastError?:string;emailTo?:string[]}
export interface BiDelivery{id:string;subscriptionId:string;owner:number;createdAt:string;title:string;rows:number;truncated:boolean;preview:BiTable;read:boolean;scope:string;contentVersion:number;email?:{to:string[];status:'pending'|'sending'|'accepted'|'failed'|'unknown'|'blocked';fingerprint:string}}
export interface BiWorkspace{version:number;folders:BiFolder[];metadata:BiMeta[];models:BiModel[];sources:BiSource[];policy:BiPolicy;shares:BiShare[];subscriptions:BiSubscription[];inbox:BiDelivery[]}
export interface BiPrincipal{uid:number;role:BiRole;policy:BiPolicy;member?:BiMember;scope:string;system:boolean}
export interface BiContent{kind:BiKind;id:string;name:string;version:number;owner:number|null;folder:string|null;tags:string[];updatedAt:string;href:string}
export const biObject=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
export const biId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v)
export const biField=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v)
export const biName=(v:unknown,max=80):v is string=>typeof v==='string'&&v.trim()===v&&!!v&&v.length<=max&&!/[<>\x00-\x1f\x7f]/.test(v)
export const biKinds:BiKind[]=['report','explore','dashboard','sql','model']
export const emptyBiWorkspace=():BiWorkspace=>({version:0,folders:[],metadata:[],models:[],sources:[],policy:{enabled:false,revision:0,members:[]},shares:[],subscriptions:[],inbox:[]})
