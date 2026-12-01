import {parseScoringJSON} from './src/utils/scoringCents.js'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [{name:'validate-history-score-tokens',enforce:'pre',transform(source,id){if(/\/src\/data\/history\/.*\.json(?:\?|$)/.test(id))parseScoringJSON(source);return null}},react()],
})
