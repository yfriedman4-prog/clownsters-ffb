import test from 'node:test'
import assert from 'node:assert/strict'
import {readHistoryPreference,saveHistoryPreference,HISTORY_PREFERENCE_KEY} from '../src/utils/historyPreferences.js'
test('history preference defaults on, persists independently of navigation, and rejects malformed state',()=>{
 const values=new Map([['clownsters-navigation-v1','navigation untouched']]),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}
 assert.equal(readHistoryPreference(storage),true);saveHistoryPreference(storage,false);assert.equal(readHistoryPreference(storage),false)
 assert.equal(values.get('clownsters-navigation-v1'),'navigation untouched')
 for(const value of ['broken','{}','{"version":1,"includeCurrentSeason":"false"}','{"version":99,"includeCurrentSeason":false}']){values.set(HISTORY_PREFERENCE_KEY,value);assert.equal(readHistoryPreference(storage),true)}
 const unavailable={getItem(){throw Error('denied')},setItem(){throw Error('denied')}}
 assert.equal(readHistoryPreference(unavailable),true);assert.doesNotThrow(()=>saveHistoryPreference(unavailable,false))
})
