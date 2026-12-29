import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabaseReady = Boolean(url && anon)
export const supabase = supabaseReady ? createClient(url!, anon!) : null

export const rp = (n: number) => 'Rp' + Math.round(n).toLocaleString('id-ID')
export { ageOf, CHECKIN_REWARDS } from './logic.mjs'
export const ICEBREAKERS = [
  'Halo! Hari ini hal paling seru yang kejadian apa?',
  'Kalau bisa liburan besok, kamu mau ke mana?',
  'Lagu yang lagi kamu ulang-ulang apa?',
  'Tim kopi, teh, atau es teh manis?',
  'Film/series terakhir yang bikin kamu kepikiran?',
  'Di kotamu, tempat nongkrong favorit di mana?',
]
export const VIBES = ['Pendengar yang baik','Suka bercanda','Lagi gabut','Teman begadang','Suka kopi','Anak kos','Musik','Film','Bola','Wibu','Masak','Traveling','Gaming','Buku','Olahraga','Butuh teman curhat']
export const PLUS_PACKAGES = [
  { id: 'plus7', label: '7 hari', price: 10000 },
  { id: 'plus30', label: '30 hari', price: 25000 },
  { id: 'plus90', label: '90 hari', price: 65000 },
  { id: 'plus365', label: '365 hari', price: 175000 },
]
export const COIN_PACKAGES = [
  { id: 'coins100', coins: 100, price: 10000 },
  { id: 'coins275', coins: 275, price: 25000 },
  { id: 'coins575', coins: 575, price: 50000 },
  { id: 'coins1200', coins: 1200, price: 100000 },
]

export const CITIES = ['Jakarta','Bogor','Depok','Tangerang','Bekasi','Bandung','Semarang','Yogyakarta','Surabaya','Malang','Solo','Medan','Palembang','Makassar','Denpasar','Balikpapan','Samarinda','Pontianak','Banjarmasin','Manado','Padang','Pekanbaru','Batam','Lampung','Aceh','Jambi','Bengkulu','Mataram','Kupang','Jayapura','Cirebon','Kediri','Jember','Purwokerto','Tegal','Sukabumi','Karawang','Cikarang','Cilegon','Serang']
