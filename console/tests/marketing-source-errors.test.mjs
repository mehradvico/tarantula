import assert from 'node:assert/strict'
import {test} from 'node:test'
import {marketingSourceFailure,marketingRequestError} from '../shared/marketing/sourceErrors.ts'

test('source transport, contract, authorization and capacity failures remain distinguishable',()=>{
 const cases=[[404,'marketing_api_not_loaded'],[401,'marketing_source_auth_failed'],[403,'marketing_source_auth_failed'],[429,'marketing_source_busy'],[504,'marketing_source_timeout'],[400,'marketing_source_request_rejected']]
 for(const [status,code] of cases)assert.equal(marketingSourceFailure({statusCode:status},'transport').statusMessage,code)
 assert.equal(marketingSourceFailure(Error('raw private payload'),'response').statusMessage,'marketing_source_invalid')
 assert.equal(marketingSourceFailure({cause:{code:'ETIMEDOUT'}},'transport').statusCode,504)
 assert.equal(marketingSourceFailure(null,'transport',true).statusMessage,'marketing_request_cancelled')
})
test('display errors retain the source cause without exposing raw responses',()=>{
 const secret='private-read-key-and-url'
 const missing=marketingRequestError({statusCode:503,data:{statusMessage:'marketing_api_not_loaded',message:secret}})
 const invalid=marketingRequestError({statusCode:502,data:{statusMessage:'marketing_source_invalid',message:secret}})
 assert.notEqual(missing,invalid);assert.ok(missing.includes('API'));assert.ok(!missing.includes(secret));assert.ok(!invalid.includes(secret))
 assert.ok(marketingRequestError({statusCode:403}).includes('مالک'))
})
