import {useEffect,useState} from 'react'
import {readHistoryPreference,saveHistoryPreference} from '../utils/historyPreferences.js'
function storage(){try{return window.localStorage}catch{return null}}
export function useHistoryPreferences(){
  const [includeCurrentSeason,setIncludeCurrentSeason]=useState(()=>readHistoryPreference(storage()))
  useEffect(()=>saveHistoryPreference(storage(),includeCurrentSeason),[includeCurrentSeason])
  return {includeCurrentSeason,setIncludeCurrentSeason}
}
