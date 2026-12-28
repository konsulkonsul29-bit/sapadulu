// Logika murni SapaDulu (dipakai frontend + tes). Aturan server di schema.sql adalah penentu akhir.
export function ageOf(birth, today = new Date()) {
  const b = new Date(birth)
  let a = today.getFullYear() - b.getFullYear()
  if (today < new Date(today.getFullYear(), b.getMonth(), b.getDate())) a--
  return a
}
export const CHECKIN_REWARDS = [1, 1, 2, 2, 3, 3, 10]
export function nextCheckinDay(lastDayIndex, claimedYesterday) {
  return claimedYesterday ? (lastDayIndex % 7) + 1 : 1
}
const BAD = /(https?:\/\/|www\.|[a-z0-9-]+\.(com|id|net|org|io|xyz|chat|app|co)\b|wa\.me|t\.me\/)|\b(anjing|bangsat|kontol|memek|ngentot|bajingan|tolol|goblok)\b/i
export const isBadMessage = (body) => BAD.test(body)
export const PLUS_PRICES = { plus7: 10000, plus30: 25000, plus90: 65000, plus365: 175000 }
export const COIN_PRICES = { coins100: 10000, coins275: 25000, coins575: 50000, coins1200: 100000 }
