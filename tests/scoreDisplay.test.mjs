import test from 'node:test'
import assert from 'node:assert/strict'
import { formatScore, formatPPGPlus, formatRawPPG } from '../src/utils/scoreDisplay.js'

test('fantasy points use grouped thousands and exactly two decimals', () => {
  for (const [value, label] of [
    [1829.68, '1,829.68'], [132.5, '132.50'], [145, '145.00'], [0, '0.00'],
    [-0, '0.00'], [-12.5, '-12.50'], [123.456, '123.46'], [1.005, '1.01'],
  ]) assert.equal(formatScore(value), label)
})

test('only the PPG+ index uses one decimal', () => {
  assert.equal(formatPPGPlus(106.4), '106.4')
  assert.equal(formatPPGPlus(100), '100.0')
  assert.equal(formatPPGPlus(0), '0.0')
})

test('missing scores never become zero', () => {
  for (const missing of [null, undefined, '', NaN, Infinity, -Infinity]) {
    assert.equal(formatScore(missing), '—')
    assert.equal(formatPPGPlus(missing), '—')
    assert.equal(formatRawPPG({ pointsPerGame: missing, games: 12 }), '—')
  }
  assert.equal(formatRawPPG({ pointsPerGame: 0, games: 0 }), '—')
})

test('PPG display formats the canonical rate without mutating it', () => {
  const row = Object.freeze({ pointsFor: 649.57, games: 12, pointsPerGame: 649.57 / 12 })
  assert.equal(formatRawPPG(row), '54.13')
  assert.equal(row.pointsPerGame, 649.57 / 12)
})
