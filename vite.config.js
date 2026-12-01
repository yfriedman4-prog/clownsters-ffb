import {parseNumericJSON} from './src/utils/decimal.js'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [{name:'validate-history-numeric-tokens',enforce:'pre',transform(source,id){if(/\/src\/data\/history\/.*\.json(?:\?|$)/.test(id))parseNumericJSON(source);return null}},react()],
})
