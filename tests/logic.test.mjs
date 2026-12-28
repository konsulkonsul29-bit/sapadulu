import { test } from 'node:test'
import assert from 'node:assert'
import { ageOf, nextCheckinDay, CHECKIN_REWARDS, isBadMessage, PLUS_PRICES, COIN_PRICES } from '../src/logic.mjs'

test('umur persis dan batas 18+', () => {
  const today = new Date('2026-12-28')
  assert.equal(ageOf('2007-12-28', today), 19)
  assert.equal(ageOf('2008-12-29', today), 17)
  assert.equal(ageOf('2008-12-28', today), 18)
})
test('Sapa Harian naik lalu reset kalau bolos', () => {
  assert.deepEqual(CHECKIN_REWARDS, [1,1,2,2,3,3,10])
  assert.equal(nextCheckinDay(3, true), 4)
  assert.equal(nextCheckinDay(7, true), 1)
  assert.equal(nextCheckinDay(5, false), 1)
})
test('filter link dan kata kasar', () => {
  assert.equal(isBadMessage('halo, apa kabar?'), false)
  assert.equal(isBadMessage('cek https://contoh.com ya'), true)
  assert.equal(isBadMessage('chat aku di wa.me/62812'), true)
  assert.equal(isBadMessage('dasar tolol'), true)
})
test('harga sesuai keputusan', () => {
  assert.equal(PLUS_PRICES.plus30, 25000)
  assert.equal(PLUS_PRICES.plus365, 175000)
  assert.equal(COIN_PRICES.coins1200, 100000)
})
