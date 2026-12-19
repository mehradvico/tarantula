import {biNumber} from '../bi/arithmetic.ts'
/** Decimal inputs are added as rationals; a missing amount invalidates the aggregate. */
export function sumExploreNumbers(values:(number|null)[]):number|null {
 let n=BigInt(0),d=BigInt(1)
 const gcd=(a:bigint,b:bigint)=>{if(a<BigInt(0))a=-a;while(b!==BigInt(0)){const next=a%b;a=b;b=next}return a||BigInt(1)}
 for(const value of values){if(value===null||!Number.isFinite(value))return null;const next=biNumber(String(value));n=n*next.d+next.n*d;d*=next.d;const divisor=gcd(n,d);n/=divisor;d/=divisor;if(n.toString().length>128||d.toString().length>128)return null}
 const result=Number(n)/Number(d);return Number.isFinite(result)&&Math.abs(result)<=Number.MAX_SAFE_INTEGER?result:null
}
