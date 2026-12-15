import { week10Season } from '../playoffFixtures.mjs'

// Supply the in-season snapshot to Vite without modifying the live data.
export async function useWeek10(page) {
  await page.route('**/src/data/history/seasons/2026.json*', route =>
    route.fulfill({
      contentType: 'application/javascript',
      body: 'export default ' + JSON.stringify(week10Season),
    }))
}
