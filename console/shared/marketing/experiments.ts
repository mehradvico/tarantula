import type {MarketingConversion, MarketingEvent, MarketingFacts} from './contracts.ts'

/** Exact published snapshot metadata. Salts, targeting conditions and drafts never enter this contract. */
export interface MarketingExperimentDefinition {
  experiment:string; name:string; revision:number; publishedAt:string; endsAt:string|null; windowHours:number; variants:string[]
}
export interface MarketingExperimentOutcome {
  experiment:string; name:string; revision:number; variant:string
  paidConversions:number; purchases:number; bookings:number; netRevenue:number|null; refunds:number|null
}
export interface MarketingExperimentReport {
  status:'descriptive'; rows:MarketingExperimentOutcome[]
  coverage:{matchedConversions:number; unmatchedConversions:number; ambiguousConversions:number; invalidExposures:number}
  warnings:string[]
}
type ExposureEvent=MarketingEvent & {experiment?:string|null;variant?:string|null;revision?:number|null}
type Bucket={definition:MarketingExperimentDefinition;variant:string;firstAt:number}
type Group={pairs:Map<string,Bucket>;variants:Map<string,Set<string>>;invalid:Set<string>}
const HOUR=3600000
const publicKey=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(value)&&!['constructor','prototype','__proto__'].includes(value)
const revisionKey=(experiment:string,revision:number)=>JSON.stringify([experiment,revision])
const pairKey=(experiment:string,revision:number,variant:string)=>JSON.stringify([experiment,revision,variant])

/** Descriptive payment association only. Does not estimate lift, significance or experiment winners. */
export function buildMarketingExperimentReport(facts:MarketingFacts, selectedConversions:MarketingConversion[], definitions:MarketingExperimentDefinition[]):MarketingExperimentReport {
  if(definitions.length>420||facts.events.length>100000||facts.sessions.length>100000||selectedConversions.length>100000)throw new Error('Marketing experiment quota exceeded')
  const result:MarketingExperimentReport={status:'descriptive',rows:[],coverage:{matchedConversions:0,unmatchedConversions:0,ambiguousConversions:0,invalidExposures:0},warnings:[]}
  const exact=new Map<string,MarketingExperimentDefinition>(),outcomes=new Map<string,MarketingExperimentOutcome>()
  for(const definition of definitions){
    if(!publicKey(definition.experiment)||!Number.isSafeInteger(definition.revision)||definition.revision<1||!Number.isFinite(Date.parse(definition.publishedAt))||definition.endsAt!==null&&!Number.isFinite(Date.parse(definition.endsAt))||!Number.isInteger(definition.windowHours)||definition.windowHours<1||definition.windowHours>168||definition.variants.length<2||definition.variants.length>4||definition.variants.some(variant=>!publicKey(variant))||new Set(definition.variants).size!==definition.variants.length)throw new Error('Invalid marketing experiment definition')
    const key=revisionKey(definition.experiment,definition.revision)
    if(exact.has(key))throw new Error('Duplicate marketing experiment revision')
    exact.set(key,definition)
    for(const variant of definition.variants){const row={experiment:definition.experiment,name:definition.name,revision:definition.revision,variant,paidConversions:0,purchases:0,bookings:0,netRevenue:0,refunds:0};result.rows.push(row);outcomes.set(pairKey(definition.experiment,definition.revision,variant),row)}
  }
  const sessions=new Map(facts.sessions.map(session=>[session.id,session])),groups=new Map<string,Group>()
  function group(identity:string):Group{let value=groups.get(identity);if(!value){value={pairs:new Map(),variants:new Map(),invalid:new Set()};groups.set(identity,value)}return value}
  function identities(sessionId:string):string[]{const session=sessions.get(sessionId);return ['s:'+sessionId,...(session?.userKey?['u:'+session.userKey]:[]),...(session?.anonymousId?['a:'+session.anonymousId]:[])]}
  const seenEvents=new Set<string>()
  for(const event of facts.events as ExposureEvent[]){
    if(event.name!=='experiment_exposure'||seenEvents.has(event.id))continue
    seenEvents.add(event.id)
    const at=Date.parse(event.occurredAt),definition=typeof event.experiment==='string'&&typeof event.revision==='number'?exact.get(revisionKey(event.experiment,event.revision)):undefined
    if(!event.sessionId||!Number.isFinite(at)||!definition||typeof event.variant!=='string'||!definition.variants.includes(event.variant)||at<Date.parse(definition.publishedAt)||definition.endsAt!==null&&at>=Date.parse(definition.endsAt)){
      result.coverage.invalidExposures++
      // A retained revision unknown to this console cannot silently credit a known competing revision.
      if(event.sessionId&&publicKey(event.experiment))for(const identity of identities(event.sessionId))group(identity).invalid.add(event.experiment)
      continue
    }
    const key=pairKey(definition.experiment,definition.revision,event.variant),revision=revisionKey(definition.experiment,definition.revision)
    for(const identity of identities(event.sessionId)){
      const target=group(identity),previous=target.pairs.get(key)
      if(!previous||at<previous.firstAt)target.pairs.set(key,{definition,variant:event.variant,firstAt:at})
      const variants=target.variants.get(revision)??new Set<string>();variants.add(event.variant);target.variants.set(revision,variants)
    }
  }
  const seenIds=new Set<string>(),seenPayments=new Set<string>()
  const sum=(current:number|null,value:number|null):number|null=>current===null||value===null||!Number.isFinite(value)||!Number.isSafeInteger(Math.trunc(current+value))?null:current+value
  for(const conversion of selectedConversions){
    const id=conversion.type+':'+conversion.id,payment=conversion.type+':'+conversion.paymentId
    if(seenIds.has(id)||seenPayments.has(payment))continue
    seenIds.add(id);seenPayments.add(payment)
    const paid=Date.parse(conversion.paidAt),linked=[...(conversion.sessionId?['s:'+conversion.sessionId]:[]),...(conversion.userKey?['u:'+conversion.userKey]:[])]
    const candidates=new Map<string,Map<string,Bucket>>(),checks=new Set<Group>()
    // Anonymous ids may reject contamination, but never create a conversion/exposure join.
    if(conversion.sessionId)for(const identity of identities(conversion.sessionId)){const known=groups.get(identity);if(known)checks.add(known)}
    for(const identity of linked){
      const target=groups.get(identity);if(!target)continue
      checks.add(target)
      for(const [key,bucket] of target.pairs){
        let first=bucket.firstAt
        if(identity.startsWith('s:'))for(const related of identities(identity.slice(2))){const same=groups.get(related)?.pairs.get(key);if(same)first=Math.min(first,same.firstAt)}
        if(!(paid>first&&paid<=first+bucket.definition.windowHours*HOUR))continue
        const byExperiment=candidates.get(bucket.definition.experiment)??new Map<string,Bucket>();byExperiment.set(key,bucket);candidates.set(bucket.definition.experiment,byExperiment)
      }
    }
    const sessionUser=conversion.sessionId?sessions.get(conversion.sessionId)?.userKey:null
    const contradictoryUser=!!sessionUser&&!!conversion.userKey&&sessionUser!==conversion.userKey
    let matched=false,ambiguous=false
    for(const [experiment,pairs] of candidates){
      const contaminated=contradictoryUser||pairs.size!==1||[...pairs.values()].some(bucket=>[...checks].some(target=>target.invalid.has(experiment)||(target.variants.get(revisionKey(experiment,bucket.definition.revision))?.size??0)>1))
      if(contaminated){ambiguous=true;continue}
      const [key]=pairs.keys(),row=outcomes.get(key!)!
      row.paidConversions++;if(conversion.type==='purchase')row.purchases++;else row.bookings++
      row.netRevenue=sum(row.netRevenue,conversion.netRevenue);row.refunds=sum(row.refunds,conversion.refund);matched=true
    }
    // Counters partition financial conversions, while a payment may be associated with independent experiments.
    if(ambiguous)result.coverage.ambiguousConversions++
    else if(matched)result.coverage.matchedConversions++
    else result.coverage.unmatchedConversions++
  }
  const available=(ids:string[])=>facts.sources.some(source=>ids.includes(source.id)&&source.available)
  const complete=!facts.truncated&&available(['commerce','conversions'])&&available(['events','marketing_events'])&&available(['sessions','marketing_sessions'])
  if(!complete){for(const row of result.rows){row.netRevenue=null;row.refunds=null}result.warnings.push('Experiment exposure or commerce coverage is partial; counts are observed only and money is unavailable.')}
  if(result.coverage.invalidExposures)result.warnings.push('Some exposures lack a known exact published revision, valid variant, session or exposure interval; they were excluded.')
  result.warnings.push('Descriptive paid-outcome association only; no causal uplift, significance or winner is inferred.','Payments join exposures only through an explicit session or a full-consent session user key. Anonymous identity never creates a payment session.','The outcome window starts at the first observed exposure for the linked identity and revision; repeated exposures do not renew it. Conflicting variants and overlapping revisions are excluded.','Money uses the original payment cohort, including recorded refunds; missing amounts are not zero. Different experiments may share payments, so experiment totals are not additive.','Only retained published snapshots and observed exposure history are covered; older unknown revisions and earlier identity history may be unavailable.')
  return result
}
