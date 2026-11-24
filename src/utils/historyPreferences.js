export const HISTORY_PREFERENCE_KEY='clownsters-history-preferences-v1'
export function readHistoryPreference(storage) {
  try {const saved=JSON.parse(storage?.getItem(HISTORY_PREFERENCE_KEY)??'null');return saved?.version===1&&typeof saved.includeCurrentSeason==='boolean'?saved.includeCurrentSeason:true}catch{return true}
}
export function saveHistoryPreference(storage,includeCurrentSeason) {
  try {storage?.setItem(HISTORY_PREFERENCE_KEY,JSON.stringify({version:1,includeCurrentSeason}))}catch{/* Browsing still works without storage. */}
}
