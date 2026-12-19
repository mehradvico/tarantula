export interface Rational{n:bigint;d:bigint}
type Expr={kind:'number';value:Rational}|{kind:'field';name:string}|{kind:'negate';child:Expr}|{kind:'binary';operator:string;left:Expr;right:Expr}
const zero=BigInt(0),one=BigInt(1),ten=BigInt(10),bound=ten**BigInt(64)
const abs=(v:bigint)=>v<zero?-v:v
function rational(n:bigint,d:bigint):Rational|null{
 if(d===zero)return null
 if(abs(n)>bound||abs(d)>bound)throw Error('bi_arithmetic_limit')
 if(d<zero){n=-n;d=-d}let a=abs(n),b=d
 while(b!==zero){const next=a%b;a=b;b=next}
 const divisor=a||one;return {n:n/divisor,d:d/divisor}
}
export function biNumber(text:string):Rational{
 if(text.length>128)throw Error('bi_invalid_number')
 const match=/^([+-]?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d{1,2}))?$/.exec(text)
 if(!match)throw Error('bi_invalid_number')
 const fraction=match[3]??'',scale=fraction.length-Number(match[4]??0),digits=match[2]+fraction
 if(digits.length>60||Math.abs(scale)>60)throw Error('bi_arithmetic_limit')
 const value=BigInt(digits)*(match[1]==='-'?-one:one)
 return rational(scale<0?value*ten**BigInt(-scale):value,scale>0?ten**BigInt(scale):one)!
}
export function biDecimal(value:Rational|null,places=6):string|null{
 if(!value)return null
 const sign=value.n<zero?'-':'',numerator=abs(value.n)*ten**BigInt(places),quotient=numerator/value.d,remainder=numerator%value.d
 const rounded=quotient+(remainder*BigInt(2)>value.d||remainder*BigInt(2)===value.d&&quotient%BigInt(2)!==zero?one:zero)
 let digits=rounded.toString().padStart(places+1,'0')
 if(places)digits=(digits.slice(0,-places)+'.'+digits.slice(-places)).replace(/\.?0+$/,'')
 return (rounded===zero?'':sign)+digits
}
export function biCompare(left:string,right:string):number{
 const a=biNumber(left),b=biNumber(right),difference=a.n*b.d-b.n*a.d;return difference<zero?-1:difference>zero?1:0
}
export interface BiExpression{references:string[];evaluate:(lookup:(field:string)=>string|null)=>Rational|null}
/** Small arithmetic grammar only. No function invocation, property access, eval or executable text. */
export function compileBiExpression(text:string):BiExpression{
 if(!text||text.length>1000)throw Error('bi_invalid_expression')
 const tokens:string[]=[];let position=0
 while(position<text.length){if(/\s/.test(text[position]!)){position++;continue}const part=text.slice(position).match(/^(?:\d+(?:\.\d+)?|[A-Za-z_][A-Za-z0-9_]{0,31}\.[A-Za-z_][A-Za-z0-9_]{0,63}|[()+*/-])/);if(!part)throw Error('bi_invalid_expression');tokens.push(part[0]);position+=part[0].length;if(tokens.length>64)throw Error('bi_expression_limit')}
 let index=0;const references=new Set<string>()
 function primary(depth:number):Expr{
  if(depth>16)throw Error('bi_expression_limit');const token=tokens[index++]
  if(token==='-')return {kind:'negate',child:primary(depth+1)}
  if(token==='('){const expression=sum(depth+1);if(tokens[index++]!==')')throw Error('bi_invalid_expression');return expression}
  if(token&&/^\d/.test(token))return {kind:'number',value:biNumber(token)}
  if(token&&token.includes('.')){references.add(token);return {kind:'field',name:token}}
  throw Error('bi_invalid_expression')
 }
 function product(depth:number):Expr{let left=primary(depth);while(tokens[index]==='*'||tokens[index]==='/'){const operator=tokens[index++]!;left={kind:'binary',operator,left,right:primary(depth+1)}}return left}
 function sum(depth:number):Expr{let left=product(depth);while(tokens[index]==='+'||tokens[index]==='-'){const operator=tokens[index++]!;left={kind:'binary',operator,left,right:product(depth+1)}}return left}
 const tree=sum(0);if(index!==tokens.length)throw Error('bi_invalid_expression')
 function evaluate(node:Expr,lookup:(field:string)=>string|null):Rational|null{
  if(node.kind==='number')return node.value
  if(node.kind==='field'){const value=lookup(node.name);return value===null?null:biNumber(value)}
  if(node.kind==='negate'){const value=evaluate(node.child,lookup);return value?{n:-value.n,d:value.d}:null}
  const a=evaluate(node.left,lookup),b=evaluate(node.right,lookup);if(!a||!b)return null
  if(node.operator==='+')return rational(a.n*b.d+b.n*a.d,a.d*b.d)
  if(node.operator==='-')return rational(a.n*b.d-b.n*a.d,a.d*b.d)
  if(node.operator==='*')return rational(a.n*b.n,a.d*b.d)
  return rational(a.n*b.d,a.d*b.n)
 }
 return {references:[...references],evaluate:lookup=>evaluate(tree,lookup)}
}
