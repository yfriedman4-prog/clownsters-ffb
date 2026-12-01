// Application representation contract, not an official league precision rule.
// Exact decimal operations use coefficient/scale until the complete total exists.
// Numbers are admitted only when their canonical base-ten value is lossless.
const syntax=/^[+-]?(?:\d+)(?:\.\d+)?(?:e[+-]?\d+)?$/i
function parts(token){
 const [mantissa,exp='0']=token.toLowerCase().replace(/^\+/,'').split('e'),[whole,fraction='']=mantissa.split('.')
 let coefficient=BigInt(whole+fraction),scale=fraction.length-Number(exp)
 if(coefficient===0n)return [0n,0]
 while(coefficient%10n===0n){coefficient/=10n;scale--}
 return [coefficient,scale]
}
export function decimalNumber(token,label='numeric input'){
 token=String(token).trim()
 if(token.length>1024||!syntax.test(token))throw new Error(`${label}: unsupported decimal syntax/length`)
 const number=Number(token)
 if(!Number.isFinite(number))throw new Error(`${label}: decimal must be finite`)
 const [a,p]=parts(token),[b,q]=parts(String(number))
 if(a!==b||p!==q)throw new Error(`${label}: unsupported precision; decimal cannot round-trip through the numeric schema without loss`)
 return number
}
export function parseNumericJSON(text){
 // Skip complete quoted strings (including escapes). Validate raw numeric tokens
 // BEFORE JSON.parse is allowed to erase their source representation.
 for(const match of String(text).matchAll(/"(?:\\[\s\S]|[^"\\])*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/g)){
  if(match[0][0]!=='"')decimalNumber(match[0],`JSON number at offset ${match.index}`)
 }
 return JSON.parse(text)
}
export function decimalSum(values){
 if(!values.length)return 0
 const rows=values.map(n=>{if(typeof n!=='number'||!Number.isFinite(n))throw new Error('Decimal arithmetic requires finite numbers');return parts(String(n))})
 const scale=Math.max(0,...rows.map(([,p])=>p)),total=rows.reduce((n,[v,p])=>n+v*10n**BigInt(scale-p),0n)
 const negative=total<0n,raw=(negative?-total:total).toString().padStart(scale+1,'0')
 return decimalNumber(`${negative?'-':''}${scale?raw.slice(0,-scale)+'.'+raw.slice(-scale):raw}`,'complete decimal total')
}
