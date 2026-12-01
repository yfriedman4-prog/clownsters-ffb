// Application representation contract, not an official league precision rule.
// Inspect original decimal tokens before Number conversion whenever available.
export function tokenCents(token) {
  token=String(token).trim()
  const m=token.length<=1024 && /^([+-]?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(token)
  if(!m)throw new Error('Score requires a finite decimal token')
  const exponent=Number(m[4]??0)
  if(!Number.isSafeInteger(exponent)||Math.abs(exponent)>1000)throw new Error('Unsupported score exponent')
  let digits=(m[2]+(m[3]??'')).replace(/^0+/,'')
  if(!digits)return 0
  let power=2+exponent-(m[3]?.length??0)
  while(digits.endsWith('0')){digits=digits.slice(0,-1);power++}
  if(power<0)throw new Error('Unsupported score precision: at most two meaningful decimal places')
  if(digits.length+power>16)throw new Error('Unsafe integer-cent magnitude')
  const cents=Number(digits+'0'.repeat(power))*(m[1]==='-'?-1:1)
  if(!Number.isSafeInteger(cents))throw new Error('Unsafe integer-cent magnitude')
  return cents
}
export function toCents(value) {
  if(typeof value!=='number'||!Number.isFinite(value))throw new Error('Score must be a finite number')
  return tokenCents(String(value))
}
export function fromCents(cents) {
  if(!Number.isSafeInteger(cents))throw new Error('Unsafe accumulated integer-cent total')
  const value=cents/100
  if(toCents(value)!==cents)throw new Error('Integer cents cannot round-trip through numeric JSON')
  return value
}
export function scoreNumber(token) { return fromCents(tokenCents(token)) }
export function addCents(a,b) {
  const result=a+b
  if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||!Number.isSafeInteger(result))throw new Error('Unsafe accumulated integer-cent total')
  return result
}
export function sumScores(values) { return fromCents(values.reduce((sum,value)=>addCents(sum,toCents(value)),0)) }
export function addScores(a,b) { return sumScores([a,b]) }
export function parseScoringJSON(text) {
  // Canonical files contain decimal scores/totals and integer metadata. Strings
  // are skipped; raw numeric spellings are checked before JSON.parse erases them.
  for(const m of String(text).matchAll(/"(?:\\[\s\S]|[^"\\])*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/g))if(m[0][0]!=='"')scoreNumber(m[0])
  return JSON.parse(text)
}
