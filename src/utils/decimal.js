// Arithmetic on the exact base-ten representation supplied by JSON numbers.
// No epsilon or league precision is assumed. Results return as JS numbers; inputs
// beyond Number's representable range require a future string-decimal contract.
function parts(n) {
 if(!Number.isFinite(n))throw new Error('Decimal arithmetic requires finite numbers')
 const [mantissa,exp='0']=String(n).toLowerCase().split('e'),[whole,fraction='']=mantissa.split('.')
 return [BigInt(whole+fraction),fraction.length-Number(exp)]
}
export function decimalSum(values) {
 if(!values.length)return 0
 const rows=values.map(parts),scale=Math.max(0,...rows.map(([,p])=>p))
 const total=rows.reduce((n,[v,p])=>n+v*10n**BigInt(scale-p),0n)
 // Convert only once, after exact addition; division of converted large integers
 // would round twice and can manufacture distinctions between equivalent totals.
 const negative=total<0n,raw=(negative?-total:total).toString().padStart(scale+1,'0')
 return Number(`${negative?'-':''}${scale?raw.slice(0,-scale)+'.'+raw.slice(-scale):raw}`)
}
