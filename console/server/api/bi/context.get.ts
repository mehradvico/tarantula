import {biPrincipal} from '../../utils/biAccess.ts'
export default defineEventHandler(async event=>{setHeader(event,'Cache-Control','no-store');const user=await biPrincipal(event);return {uid:user.uid,role:user.role,policyEnabled:user.policy.enabled,scope:user.scope}})
