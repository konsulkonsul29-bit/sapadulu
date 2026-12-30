import { useCallback, useEffect, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase, supabaseReady, rp, ageOf, ICEBREAKERS, VIBES, PLUS_PACKAGES, COIN_PACKAGES, CHECKIN_REWARDS, CITIES } from './lib'

type Profile = {
  id: string; username: string; display_name: string; birth_date: string; gender: string
  city: string; vibe: string[]; is_guest: boolean; plus_until: string | null
  badge_visible: boolean; silent_mode: boolean; filter_gender: string | null; filter_city: string | null
  show_online: boolean; notify_messages: boolean; safety_score: number; violation_points: number; created_at: string
}
type ChatRow = { chat_id: string; kind: string; status: string; partner_label: string; username: string | null; age: number | null; online: boolean; streak_days: number; last_body: string | null; last_at: string | null }
type Partner = { chat_id: string; kind: string; status: string; match_reason: string; partner_id: string; label: string; username: string | null; age: number | null; gender: string | null; city: string | null; vibe: string[]; is_plus: boolean; online: boolean; streak_days: number }
type Msg = { id: string; chat_id: string; sender: string; body: string; kind: string; created_at: string; read_at?: string | null }
type FriendReq = { id: string; chat_id: string; from_user: string; to_user: string; status: string }

const isPlus = (p: Profile | null) => !!p?.plus_until && new Date(p.plus_until) > new Date()

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<'sapa' | 'lingkar' | 'aku'>('sapa')
  const [notice, setNotice] = useState('')
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(''), 5000); return () => clearTimeout(t) }, [notice])
  const [isAdmin, setIsAdmin] = useState(false)
  const [openChat, setOpenChatState] = useState<string | null>(null)
  const [recovery, setRecovery] = useState(false); const [newPass, setNewPass] = useState('')
  const setOpenChat = (id: string | null) => { setOpenChatState(id); if (id) localStorage.setItem('sapadulu-open-chat', id) }

  const loadProfile = useCallback(async (uid: string) => {
    if (!supabase) return
    const { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle()
    setProfile((data as Profile) ?? null)
    const { data: adm } = await supabase.rpc('is_admin')
    setIsAdmin(!!adm)
    supabase.rpc('touch_presence').then(() => {})
  }, [])

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    supabase.auth.getSession().then(async ({ data }) => {
      setUser(data.session?.user ?? null)
      if (data.session?.user) await loadProfile(data.session.user.id)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange(async (e, session) => { if (e === 'PASSWORD_RECOVERY') setRecovery(true)
      setUser(session?.user ?? null)
      if (session?.user) await loadProfile(session.user.id); else { setProfile(null); setIsAdmin(false) }
    })
    const t = setInterval(() => { supabase?.rpc('touch_presence').then(() => {}) }, 60000)
    return () => { sub.subscription.unsubscribe(); clearInterval(t) }
  }, [loadProfile])

  if (!supabaseReady) return (
    <div className="entry"><div className="entry-card">
      <div className="logo">sapa<span>dulu</span>.</div>
      <p className="tagline">Sapa dulu aja, kenalan belakangan.</p>
      <div className="notice">⚠️ Aplikasi belum tersambung ke server. Isi <b>VITE_SUPABASE_URL</b> dan <b>VITE_SUPABASE_ANON_KEY</b> di Vercel (lihat supabase/README.md), lalu deploy ulang.</div>
    </div></div>
  )
  if (loading) return <div className="entry"><div className="entry-card"><div className="logo">sapa<span>dulu</span>.</div><p className="muted">Memuat…</p></div></div>
  if (recovery) return (
    <div className="entry"><div className="entry-card">
      <div className="logo">sapa<span>dulu</span>.</div>
      <h2>Buat password baru</h2>
      {notice && <div className="notice">{notice}</div>}
      <label>Password baru</label>
      <input type="password" value={newPass} onChange={e => setNewPass(e.target.value)} placeholder="Minimal 8 karakter" />
      <button style={{ width: '100%', marginTop: 16 }} disabled={newPass.length < 8}
        onClick={async () => { const { error } = await supabase!.auth.updateUser({ password: newPass }); if (error) setNotice('Gagal: ' + error.message); else { setRecovery(false); setNotice('Password berhasil diganti. Kamu sudah masuk.') } }}>Simpan password baru</button>
    </div></div>
  )
  if (!user) return <Entry setNotice={setNotice} notice={notice} />
  if (!profile) return <Onboarding user={user} onDone={() => loadProfile(user.id)} />
  if (openChat) return <><ChatView chatId={openChat} me={profile} back={() => setOpenChat(null)} setNotice={setNotice} />{notice && <div className="notice" style={{ position: 'fixed', left: 16, right: 16, top: 12, zIndex: 50 }}>{notice} <button className="small ghost" onClick={() => setNotice('')}>Tutup</button></div>}</>

  return (
    <div className="shell">
      <div className="topbar">
        <div className="logo">sapa<span>dulu</span>.</div>
        {isPlus(profile) && <span className="badge">SapaPlus aktif</span>}
      </div>
      {notice && <div className="notice">{notice} <button className="small ghost" onClick={() => setNotice('')}>Tutup</button></div>}
      {tab === 'sapa' && <SapaTab profile={profile} isAdmin={isAdmin} openChat={setOpenChat} setNotice={setNotice} goPlus={() => { sessionStorage.setItem('sapadulu-section', 'filter'); setTab('aku') }} goAdmin={() => { sessionStorage.setItem('sapadulu-section', 'admin'); setTab('aku') }} />}
      {tab === 'lingkar' && <LingkarTab openChat={setOpenChat} />}
      {tab === 'aku' && <AkuTab profile={profile} isAdmin={isAdmin} reload={() => loadProfile(user.id)} setNotice={setNotice} />}
      <nav className="tabs"><div>
        <button className={tab === 'sapa' ? 'on' : ''} onClick={() => setTab('sapa')}>💬 Sapa</button>
        <button className={tab === 'lingkar' ? 'on' : ''} onClick={() => setTab('lingkar')}>👥 Teman</button>
        <button className={tab === 'aku' ? 'on' : ''} onClick={() => setTab('aku')}>🙂 Aku</button>
      </div></nav>
    </div>
  )
}

function Entry({ notice, setNotice }: { notice: string; setNotice: (s: string) => void }) {
  const [mode, setMode] = useState<'masuk' | 'daftar'>('masuk')
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<{ error: { message: string } | null }>, ok: string) => {
    setBusy(true); const { error } = await fn(); setBusy(false)
    setNotice(error ? 'Gagal: ' + error.message : ok)
  }
  return (
    <div className="entry"><div className="entry-card">
      <div className="logo">sapa<span>dulu</span>.</div>
      <p className="tagline">Sapa dulu aja, kenalan belakangan. Khusus 18+.</p>
      {notice && <div className="notice">{notice}</div>}
      <button className="ghost" style={{ width: '100%' }} disabled={busy}
        onClick={() => run(() => supabase!.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } }), 'Mengalihkan ke Google…')}>Lanjut dengan Google</button>
      <p className="muted small" style={{ textAlign: 'center' }}>— atau —</p>
      <>
        <label>Email</label>
        <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="email@kamu.com" />
        <label>Password</label>
        <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Minimal 8 karakter" />
        <button style={{ width: '100%', marginTop: 16 }} disabled={busy || !email.includes('@') || password.length < 8}
          onClick={() => mode === 'masuk'
            ? run(() => supabase!.auth.signInWithPassword({ email, password }), 'Berhasil masuk!')
            : run(() => supabase!.auth.signUp({ email, password }), 'Akun dibuat. Cek email buat konfirmasi, lalu masuk lagi di sini.')}>
          {mode === 'masuk' ? 'Masuk' : 'Buat Akun'}</button>
        {mode === 'masuk' && <>
          <p className="small"><a href="#" onClick={e => { e.preventDefault(); setMode('daftar') }}>Buat akun gratis</a>{' · '}
            <a href="#" onClick={async e => { e.preventDefault(); if (!email.includes('@')) setNotice('Isi email kamu dulu di atas, lalu klik Lupa password lagi.'); else await run(() => supabase!.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin }), 'Link ganti password terkirim ke email. Cek inbox, Spam, dan Promosi.') }}>Lupa password?</a></p>
        </>}
        {mode === 'daftar' && <p className="small">Sudah punya akun? <a href="#" onClick={e => { e.preventDefault(); setMode('masuk') }}>Masuk</a></p>}
      </>
      {sessionStorage.getItem('sapadulu-hide-guest') && <p className="small" style={{ textAlign: 'center' }}><a href="#" onClick={e => { e.preventDefault(); sessionStorage.removeItem('sapadulu-hide-guest'); location.reload() }}>Kembali coba tanpa akun</a></p>}
      {!sessionStorage.getItem('sapadulu-hide-guest') && <button className="dark" style={{ width: '100%', marginTop: 10 }} disabled={busy}
        onClick={() => run(() => supabase!.auth.signInAnonymously(), 'Masuk sebagai tamu.')}>Coba tanpa akun (24 jam)</button>}
      <p className="muted small">Tamu bisa matching dan chat, tapi belum bisa jadi Teman atau membeli. Dengan masuk, kamu setuju Syarat &amp; Panduan Komunitas SapaDulu dan <a href="/privacy.html">Kebijakan Privasi</a>.</p>
    </div></div>
  )
}

function Onboarding({ user, onDone }: { user: User; onDone: () => void }) {
  const guest = user.is_anonymous ?? false
  const [f, setF] = useState({ name: '', username: '', birth: '', gender: 'perempuan', city: '' })
  const [vibe, setVibe] = useState<string[]>([])
  const [err, setErr] = useState('')
  const submit = async () => {
    if (ageOf(f.birth) < 18) { setErr('SapaDulu khusus 18 tahun ke atas ya.'); return }
    const { error } = await supabase!.rpc('upsert_profile', {
      p_username: f.username.toLowerCase(), p_display_name: f.name, p_birth_date: f.birth,
      p_gender: f.gender, p_city: f.city, p_vibe: vibe, p_is_guest: guest,
    })
    if (error) setErr(error.message.includes('duplicate') ? 'Username sudah dipakai, coba yang lain.' : error.message)
    else onDone()
  }
  return (
    <div className="shell">
      <div className="logo">sapa<span>dulu</span>.</div>
      <div className="card">
        <button className="ghost small" onClick={async () => { await supabase!.auth.signOut() }}>← Kembali</button>
        <h2>Kenalan dulu dikit</h2>
        <p className="muted">Di chat anonim, lawan cuma lihat gender dan umur persis kamu. Nama baru terbuka kalau saling jadi Teman.</p>
        {err && <div className="notice error">{err}</div>}
        <label>Nama tampil</label><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
        <label>Username</label><input value={f.username} onChange={e => setF({ ...f, username: e.target.value.toLowerCase() })} placeholder="3–20 karakter, huruf kecil/angka/_.-" />
        <label>Tanggal lahir</label><input type="date" value={f.birth} onChange={e => setF({ ...f, birth: e.target.value })} />
        <label>Gender</label>
        <select value={f.gender} onChange={e => setF({ ...f, gender: e.target.value })}>
          <option value="perempuan">Perempuan</option><option value="laki-laki">Laki-laki</option>
        </select>
        <p className="muted small">Tanggal lahir dan gender terkunci setelah disimpan.</p>
        <label>Kota</label><input value={f.city} onChange={e => setF({ ...f, city: e.target.value })} placeholder="Contoh: Jakarta" list="kota-list" /><datalist id="kota-list">{CITIES.map(c => <option key={c} value={c} />)}</datalist>
        <label>Tag vibe kamu</label>
        <div>{VIBES.map(v => <span key={v} className={'chip' + (vibe.includes(v) ? ' on' : '')}
          onClick={() => setVibe(vibe.includes(v) ? vibe.filter(x => x !== v) : [...vibe, v].slice(0, 5))}>{v}</span>)}</div>
        <button style={{ width: '100%', marginTop: 18 }} disabled={!f.name || f.username.length < 3 || !f.birth} onClick={submit}>Simpan &amp; Mulai</button>
      </div>
    </div>
  )
}

function GuestTimer({ createdAt }: { createdAt: string }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const left = Math.max(0, new Date(createdAt).getTime() + 24 * 3600 * 1000 - now)
  const h = Math.floor(left / 3600000), m = Math.floor(left % 3600000 / 60000), sec = Math.floor(left % 60000 / 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return (<div className="notice">⏳ Mode tamu berakhir dalam <b>{pad(h)}:{pad(m)}:{pad(sec)}</b>
    <button className="small" style={{ marginLeft: 10 }} onClick={async () => { if (!confirm('Akun tamu ini akan hilang dan tidak bisa balik lagi. Lanjut daftar akun?')) return; sessionStorage.setItem('sapadulu-hide-guest','1'); await supabase!.auth.signOut() }}>Daftar akun di sini</button>
    <br /><span className="small">Daftar biar akunmu tidak hilang setelah 24 jam.</span></div>)
}

function SapaTab({ profile, isAdmin, openChat, setNotice, goPlus, goAdmin }: { profile: Profile; isAdmin: boolean; openChat: (id: string) => void; setNotice: (s: string) => void; goPlus: () => void; goAdmin: () => void }) {
  const [searching, setSearching] = useState(false)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const stop = async () => {
    if (timer.current) clearInterval(timer.current); timer.current = null; setSearching(false)
    await supabase!.rpc('cancel_queue')
  }
  const start = async () => {
    setSearching(true)
    const tryMatch = async () => {
      const { data, error } = await supabase!.rpc('enqueue_match')
      if (error) { setNotice(error.message); stop(); return }
      if (data) { if (timer.current) clearInterval(timer.current); setSearching(false); openChat(data as string) }
    }
    await tryMatch()
    timer.current = setInterval(tryMatch, 3000)
  }
  useEffect(() => () => { if (timer.current) clearInterval(timer.current) }, [])
  const [pendingPay, setPendingPay] = useState<{ transfer_amount: number; status: string; kind: string } | null>(null)
  const [adminPending, setAdminPending] = useState(0)
  const [histFilter, setHistFilter] = useState<'semua' | 'approved' | 'menunggu' | 'rejected'>('semua')
  useEffect(() => {
    if (!isAdmin) return
    const check = async () => {
      const { data } = await supabase!.rpc('admin_list_purchases')
      setAdminPending((data ?? []).filter((x: { status: string }) => x.status === 'paid_claimed').length)
    }
    check(); const t = setInterval(check, 30000); return () => clearInterval(t)
  }, [isAdmin])
  const [activeChat, setActiveChat] = useState<{ id: string; label: string } | null>(null)
  useEffect(() => {
    const cid = localStorage.getItem('sapadulu-open-chat')
    if (cid) supabase!.rpc('chat_partner', { p_chat: cid }).then(({ data }) => {
      const row = data?.[0]
      if (row && row.status === 'active' && row.kind === 'anon') setActiveChat({ id: cid, label: row.label })
    })
    supabase!.rpc('my_wallet').then(({ data }) => {
      const pur = (data?.[0]?.purchases ?? []).find((x: { status: string }) => x.status === 'pending' || x.status === 'paid_claimed')
      setPendingPay(pur ?? null)
    })
  }, [])
  return (
    <>
      {adminPending > 0 && (
        <button onClick={goAdmin} style={{ width: '100%', textAlign: 'left', background: '#ffe9e9', border: '2px solid #e5484d', borderRadius: 18, padding: '14px 18px', marginBottom: 14, cursor: 'pointer', fontSize: 16 }}>
          🛠️ <b>Ada {adminPending} pengajuan menunggu konfirmasi</b><br /><span className="muted small">Ada pembeli yang sudah bayar dan minta diproses. Klik untuk cek Panel Admin ›</span>
        </button>
      )}
      {activeChat && (
        <button onClick={() => openChat(activeChat.id)} style={{ width: '100%', textAlign: 'left', background: '#e8f8ee', border: '2px solid #34c759', borderRadius: 18, padding: '14px 18px', marginBottom: 14, cursor: 'pointer', fontSize: 16 }}>
          💬 <b>Chat masih berjalan</b><br /><span className="muted small">Kamu lagi ngobrol dengan {activeChat.label}. Klik untuk lanjut ngobrol ›</span>
        </button>
      )}
      {pendingPay && (
        <button onClick={() => { sessionStorage.setItem('sapadulu-section', 'plus'); goPlus() }} style={{ width: '100%', textAlign: 'left', background: '#fff3c4', border: '2px solid #f2c94c', borderRadius: 18, padding: '14px 18px', marginBottom: 14, cursor: 'pointer', fontSize: 16 }}>
          {pendingPay.status === 'pending'
            ? <>🕒 <b>Pembayaran belum selesai</b><br /><span className="muted small">Transfer {rp(pendingPay.transfer_amount)} untuk {pendingPay.kind === 'plus' ? 'SapaPlus' : 'Koin Sapa'} sebelum waktunya habis. Klik untuk lanjut bayar ›</span></>
            : <>⏳ <b>Menunggu admin memproses</b><br /><span className="muted small">Pembayaran {rp(pendingPay.transfer_amount)} sudah kamu konfirmasi. Klik untuk lihat status ›</span></>}
        </button>
      )}
      <div className="card hero">
        <h2>Siapa yang akan kamu sapa hari ini?</h2>
        {profile.is_guest && <GuestTimer createdAt={profile.created_at} />}
        <p className="muted">Matching acak, anonim. Lawan cuma lihat gender dan umur persis kamu{isPlus(profile) && profile.silent_mode ? ' — Mode Senyap kamu aktif, jadi keduanya disembunyikan' : ''}.</p>
        {searching ? (<>
          <p><b>Lagi nyari lawan ngobrol…</b></p>
          {isPlus(profile) ? <p className="muted small">SapaPlus: kamu prioritas antrean.</p> : <p className="muted small">Mau pilih gender dan kota lawan chat? <button className="small" onClick={goPlus}>Upgrade ke SapaPlus</button></p>}
          <button className="danger" onClick={stop}>Batalkan</button>
        </>) : <button className="dark" style={{ fontSize: 19, padding: '16px 40px' }} onClick={start}>Mulai chat</button>}
      </div>
      <div className="card">
        <div className="spread"><div><b>Atur Sapaan</b>
          <p className="muted small" style={{ margin: 0 }}>{isPlus(profile)
            ? `Filter: ${profile.filter_gender ?? 'semua gender'} · ${profile.filter_city ?? 'semua kota'} · Mode Senyap ${profile.silent_mode ? 'aktif' : 'mati'}`
            : 'Mau pilih gender dan kota lawan chat? Aktifkan filter SapaPlus, mulai Rp10.000.'}</p></div>
          <button className="small" onClick={goPlus}>{isPlus(profile) ? 'Atur' : 'SapaPlus'}</button></div>
      </div>
      <div className="card"><b>Aturan main</b>
        <p className="muted small">Jangan bagikan data pribadi atau link. Chat anonim yang berakhir tidak bisa dibuka lagi, kecuali sudah saling jadi Teman. Report dan block tersedia di dalam chat.</p></div>
    </>
  )
}

function LingkarTab({ openChat }: { openChat: (id: string) => void }) {
  const [rows, setRows] = useState<ChatRow[]>([])
  const load = useCallback(async () => {
    const { data } = await supabase!.rpc('my_chats')
    setRows(((data as ChatRow[]) ?? []).filter(r => r.kind === 'friend'))
  }, [])
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t) }, [load])
  const stale = (r: ChatRow) => !r.last_at || Date.now() - new Date(r.last_at).getTime() > 3 * 864e5
  return (
    <>
      <h2>Teman kamu</h2>
      <p className="muted">Teman yang sudah saling menerima. Chat-nya permanen, bisa lanjut kapan saja.</p>
      {!rows.length && <div className="card"><p>Belum ada teman. Ngobrol dulu di tab Sapa, lalu ajak jadi Teman.</p></div>}
      {rows.map(r => (
        <button key={r.chat_id} className="list-item" onClick={() => openChat(r.chat_id)}>
          <span className="avatar">{r.partner_label.slice(0, 1).toUpperCase()}{r.online && <span className="dot" />}</span>
          <span style={{ flex: 1 }}>
            <b>{r.partner_label}</b>{r.username ? ` · @${r.username}` : ''}{r.age ? ` · ${r.age} tahun` : ''}
            <br /><span className="muted small">{r.last_body ?? 'Mulai ngobrol yuk'}{r.streak_days > 1 ? ` · 🔥 streak ${r.streak_days} hari` : ''}{stale(r) ? ' · Sapa lagi yuk, sudah lama nggak ngobrol' : ''}</span>
          </span>
          <span className="muted small">{r.online ? 'Online' : ''}</span>
        </button>
      ))}
    </>
  )
}

function ChatView({ chatId, me, back, setNotice }: { chatId: string; me: Profile; back: () => void; setNotice: (s: string) => void }) {
  const [partner, setPartner] = useState<Partner | null>(null)
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [req, setReq] = useState<FriendReq | null>(null)
  const [ended, setEnded] = useState(false)
  const [typing, setTyping] = useState(false)
  const [showActions, setShowActions] = useState(true)
  const typingCh = useRef<any>(null)
  const bottom = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    const { data: p } = await supabase!.rpc('chat_partner', { p_chat: chatId })
    if (p?.[0]) { setPartner(p[0] as Partner); setEnded((p[0] as Partner).status === 'ended') }
    const { data: m } = await supabase!.from('messages').select('*').eq('chat_id', chatId).order('created_at')
    const rows = ((m as Msg[]) ?? []).filter((x, i, a) => a.findIndex(y => y.id === x.id) === i)
    setMsgs(rows)
    supabase!.rpc('mark_read', { p_chat: chatId }).then(() => {})
    const { data: r } = await supabase!.from('friend_requests').select('*').eq('chat_id', chatId).order('created_at', { ascending: false }).limit(1)
    setReq((r?.[0] as FriendReq) ?? null)
  }, [chatId])

  useEffect(() => {
    load()
    const ch = supabase!.channel('chat-' + chatId)
      .on('broadcast', { event: 'typing' }, ({ payload }: any) => { if (payload?.from !== me.id) { setTyping(true); setTimeout(() => setTyping(false), 2500) } })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friend_requests', filter: `chat_id=eq.${chatId}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chats', filter: `id=eq.${chatId}` }, load)
      .subscribe()
    typingCh.current = ch
    const t = setInterval(load, 10000)
    return () => { supabase!.removeChannel(ch); clearInterval(t) }
  }, [chatId, load])
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs])

  const send = async (body: string, kind = 'text') => {
    if (!body.trim()) return
    setText('')
    const { error } = await supabase!.rpc('send_message', { p_chat: chatId, p_body: body, p_kind: kind })
    if (error) setNotice(error.message.includes('Pesan ditolak') ? 'Pesan ditolak karena tidak boleh kirim link atau kata kasar.' : error.message); else load()
  }
  const act = async (fn: string, args: Record<string, unknown>, ok: string) => {
    const { error } = await supabase!.rpc(fn, args)
    setNotice(error ? error.message : ok); load()
  }
  const anon = partner?.kind === 'anon'
  return (
    <div className="chat-wrap">
      <div className="spread" style={{ padding: '6px 0' }}>
        <button className="ghost small" onClick={back}>‹ Kembali</button>
        <div style={{ textAlign: 'center' }}>
          <b>{partner?.label ?? '…'}</b>{partner?.is_plus && <> <span className="badge">Plus</span></>}
          <div className="muted small">{anon ? `Anonim${partner?.city ? ` · ${partner.city}` : ''}` : `@${partner?.username ?? ''}${partner?.age ? ` · ${partner.age} tahun` : ''}${partner?.online ? ' · Online' : ''}${partner?.streak_days && partner.streak_days > 1 ? ` · 🔥 ${partner.streak_days} hari` : ''}`}</div>
        </div>
        {anon && !ended
          ? <button className="danger small" onClick={async () => { await act('end_chat', { p_chat: chatId }, 'Chat diakhiri.'); setEnded(true) }}>Akhiri</button>
          : <span style={{ width: 70 }} />}
      </div>
      {anon && partner?.match_reason && <div className="system">✨ Kenapa kalian disapa-kan: {partner.match_reason}</div>}
      <div className="msgs">
        <div className="system">🔒 Jangan bagikan data pribadi, nomor HP, atau link. Link dan kata kasar otomatis ditolak.</div>
        {msgs.map(m => (
          <div key={m.id} className={'bubble' + (m.sender === me.id ? ' me' : '')}>
            {m.kind === 'sticker' ? '🌟 ' : m.kind === 'kudos' ? '👍 ' : ''}{m.body}
            <span className="time">{new Date(m.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}{m.sender === me.id ? (m.read_at ? ' ✓✓' : ' ✓') : ''}</span>
          </div>
        ))}
        {typing && <div className="bubble" style={{ opacity: .75 }}>sedang mengetik…</div>}
        <div ref={bottom} />
      </div>
      {anon && !ended && (
        <div className="row" style={{ padding: '6px 0' }}>
          <button className="small ghost" onClick={() => setShowActions(!showActions)}>{showActions ? '⌄' : '›'}</button>
          {showActions && <>
          {req?.status === 'pending'
            ? <span className="chip">⏳ Menunggu jawaban ajakan jadi Teman… kalau chat berakhir, permintaan batal otomatis.</span>
            : <button className="small" onClick={() => act('request_friend', { p_chat: chatId }, 'Ajakan jadi Teman terkirim.')}>➕ Jadi Teman</button>}
          <button className="small ghost" onClick={() => send(ICEBREAKERS[Math.floor(Math.random() * ICEBREAKERS.length)], 'icebreaker')}>🎣 Pancingan obrolan</button>
          <button className="small ghost" onClick={() => { const r = prompt('Alasan report:'); if (r) act('report_user', { p_chat: chatId, p_reason: r }, 'Report terkirim dan chat diakhiri. Terima kasih.') }}>🚩 Report</button>
          <button className="small ghost" onClick={() => { if (confirm('Block lawan ini? Chat akan berakhir.')) act('block_user', { p_chat: chatId }, 'Sudah diblokir.') }}>⛔ Block</button>
          </>}
        </div>
      )}
      {req?.status === 'pending' && req.to_user === me.id && (
        <div className="notice">Lawan mengajak jadi Teman. Kalau diterima, nama terbuka dan chat jadi permanen.
          <div className="row" style={{ marginTop: 8 }}>
            <button className="small" onClick={() => act('respond_friend', { p_request: req.id, p_accept: true }, 'Sekarang kalian sudah jadi Teman!')}>Terima</button>
            <button className="small ghost" onClick={() => act('respond_friend', { p_request: req.id, p_accept: false }, 'Permintaan ditolak.')}>Tolak</button>
          </div></div>
      )}
      {ended ? (
        <div className="card" style={{ textAlign: 'center', background: 'linear-gradient(135deg,#fff3c4,#ffd54d)', border: '2px solid #f5b301', boxShadow: '0 10px 28px rgba(245,179,1,.35)', padding: 26 }}>
          <div style={{ fontSize: 44 }}>👋</div>
          <p style={{ margin: '6px 0 2px', fontSize: 22 }}><b>Sapaan selesai.</b></p>
          {msgs.length > 0 && (() => { const mins = Math.max(1, Math.round((new Date(msgs[msgs.length-1].created_at).getTime() - new Date(msgs[0].created_at).getTime()) / 60000)); const dur = mins >= 60 ? `${Math.floor(mins / 60)} jam${mins % 60 ? ` ${mins % 60} menit` : ''}` : `${mins} menit`; return <p style={{ margin: '8px 0', fontSize: 19 }}><b>Kalian ngobrol {dur} · {msgs.length} pesan.</b><br /><span className="muted small">Lumayan juga ya.</span></p> })()}
          <p className="muted small">Mau kenalan lagi sama orang baru?</p>
          <button className="dark" style={{ fontSize: 17, padding: '14px 28px' }} onClick={back}>Lanjut obrolan</button>
        </div>
      ) : (
        <div className="composer">
          <input value={text} onChange={e => { setText(e.target.value); typingCh.current?.send({ type: 'broadcast', event: 'typing', payload: { from: me.id } }) }} placeholder="Tulis pesan…"
            onKeyDown={e => { if (e.key === 'Enter') send(text) }} />
          <button onClick={() => send(text)} disabled={!text.trim()}>Kirim</button>
        </div>
      )}
    </div>
  )
}

type Wallet = { balance: number; plus_until: string | null; ledger: { amount: number; reason: string; created_at: string }[]; purchases: { id: string; kind: string; package: string; transfer_amount: number; status: string; expires_at: string }[] }

function QrisPay({ wallet, setNotice, reloadWallet }: { wallet: Wallet | null; setNotice?: (s: string) => void; reloadWallet?: () => void }) {
  const pending = wallet?.purchases?.filter(p => p.status === 'pending' || p.status === 'paid_claimed') ?? []
  useEffect(() => { if (!pending.length) return; const t = setInterval(() => reloadWallet?.(), 15000); return () => clearInterval(t) }, [pending.length])
  const [left, setLeft] = useState(0)
  const exp = pending[0]?.expires_at
  useEffect(() => {
    if (!exp) return
    const tick = () => setLeft(Math.max(0, Math.floor((new Date(exp).getTime() - Date.now()) / 1000)))
    tick(); const t = setInterval(tick, 1000); return () => clearInterval(t)
  }, [exp])
  if (!pending.length) return null
  const p = pending[0]
  if (p.status === 'pending' && exp && left === 0 && new Date(exp).getTime() < Date.now()) return (
    <div className="card" style={{ textAlign: 'center' }}>
      <h2>Waktu pembayaran habis</h2>
      <p className="muted">Pengajuan {rp(p.transfer_amount)} sudah kedaluwarsa dan dihapus dari daftar. Silakan ajukan paket lagi kalau masih mau beli.</p>
    </div>
  )
  const mm = String(Math.floor(left / 60)).padStart(2, '0'), ss = String(left % 60).padStart(2, '0')
  if (p.status === 'paid_claimed') return (
    <div className="card" style={{ textAlign: 'center' }}>
      <h2>⏳ Menunggu admin</h2>
      <p>Pengajuan <b>{rp(p.transfer_amount)}</b> sudah kamu konfirmasi.<br />
      <span className="muted small">Admin sedang mencocokkan dengan mutasi QRIS. Biasanya beberapa menit pada jam aktif, manfaatmu aktif otomatis setelah disetujui.</span></p>
    </div>
  )
  return (
    <div className="card" style={{ textAlign: 'center' }}>
      <h2>Bayar pakai QRIS</h2>
      <p>Transfer tepat <b style={{ fontSize: 22 }}>{rp(p.transfer_amount)}</b><br />
      <span className="muted small">Nominal unik, jangan dibulatkan.</span><br />{p.status === 'pending' && <b style={{ fontSize: 20 }}>⏳ Sisa waktu bayar {mm}:{ss}</b>}</p>
      <img src="/qris.jpg" alt="QRIS 19 juta Kerja" style={{ width: 'min(320px, 90%)', borderRadius: 16, border: '1px solid #eee' }} />
      <button className="ghost small" onClick={() => navigator.clipboard?.writeText(String(p.transfer_amount))}>📋 Salin nominal {rp(p.transfer_amount)}</button>
      {p.status === 'pending' ? (
        <div>
          <p className="muted small">Upload screenshot bukti bayar asli (wajib, maks 2 MB). Bukti palsu atau klik sudah bayar tanpa transfer akan ditolak admin dan akunmu diblokir membeli 1 jam, tiga kali palsu 7 hari.</p>
          <input type="file" accept="image/*" id={`proof-${p.id}`} />
          <p><button onClick={async () => {
            const f = (document.getElementById(`proof-${p.id}`) as HTMLInputElement)?.files?.[0]
            if (!f) { setNotice?.('Upload screenshot bukti bayar dulu ya.'); return }
            if (f.size > 2_000_000) { setNotice?.('Bukti bayar maksimal 2 MB ya.'); return }
            const dataUrl = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(f) })
            const { error } = await supabase!.rpc('mark_purchase_paid', { p_id: p.id, p_proof: dataUrl })
            if (error) setNotice?.(error.message)
            else { setNotice?.('Konfirmasi terkirim. Tunggu admin memproses pembayaranmu ya, biasanya beberapa menit pada jam aktif.'); reloadWallet?.() }
          }}>✅ Saya Sudah Bayar, Konfirmasi</button></p>
        </div>
      ) : (
        <p className="badge" style={{ background: '#fff3c4', padding: '8px 14px' }}>⏳ Konfirmasi diterima, tunggu admin memproses pembayaranmu</p>
      )}
      <p className="muted small">Scan dengan aplikasi bank/e-wallet apa pun, masukkan nominal persis seperti di atas (kode uniknya jangan diubah, itu penanda pembayaranmu). Nama merchant: 19 juta Kerja, Service. Setelah bayar, admin cek mutasi dan mengaktifkan pembelianmu, biasanya dalam beberapa menit pada jam aktif. Simpan bukti bayarnya ya.</p>
    </div>
  )
}

function PurchaseHistory({ wallet, filter, setFilter }: { wallet: Wallet | null; filter: string; setFilter: (f: 'semua' | 'approved' | 'menunggu' | 'rejected') => void }) {
  const all = (wallet?.purchases ?? []).filter(p => p.status !== 'expired')
  if (!all.length) return null
  const rows = all.filter(p => filter === 'semua' || (filter === 'menunggu' ? (p.status === 'pending' || p.status === 'paid_claimed') : p.status === filter))
  const chip = (id: 'semua' | 'approved' | 'menunggu' | 'rejected', label: string) => (
    <button key={id} className={filter === id ? 'small' : 'small ghost'} onClick={() => setFilter(id)}>{label}</button>
  )
  return (
    <div className="card"><b>Riwayat pembelian</b>
      <div className="row" style={{ margin: '10px 0', flexWrap: 'wrap' }}>
        {chip('semua', 'Semua')}{chip('approved', '✅ Berhasil')}{chip('menunggu', '⏳ Menunggu')}{chip('rejected', '❌ Ditolak')}
      </div>
      {rows.length ? rows.map(p => (
        <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '10px 0', borderTop: '1px solid #f3ead2' }}>
          <span>{p.kind === 'plus' ? 'SapaPlus' : 'Koin Sapa'}<br /><span className="muted small">{rp(p.transfer_amount)}</span></span>
          <span className="badge" style={{ background: p.status === 'approved' ? '#dff5df' : p.status === 'rejected' ? '#ffe1e1' : '#fff3c4' }}>
            {p.status === 'approved' ? '✅ Berhasil' : p.status === 'rejected' ? '❌ Ditolak' : p.status === 'paid_claimed' ? '⏳ Tunggu admin' : '🕒 Belum bayar'}
          </span>
        </div>)) : <p className="muted small">Tidak ada riwayat di filter ini.</p>}
    </div>
  )
}

function AkuTab({ profile, isAdmin, reload, setNotice }: { profile: Profile; isAdmin: boolean; reload: () => void; setNotice: (s: string) => void }) {
  const [wallet, setWallet] = useState<Wallet | null>(null)
  const [checkins, setCheckins] = useState<{ checkin_date: string; day_index: number }[]>([])
  const [section, setSection] = useState<'menu' | 'plus' | 'koin' | 'harian' | 'atur' | 'filter' | 'admin' | 'info'>(() => (sessionStorage.getItem('sapadulu-section') as 'atur') || 'menu')
  const [adminPending, setAdminPending] = useState(0)
  const [histFilter, setHistFilter] = useState<'semua' | 'approved' | 'menunggu' | 'rejected'>('semua')
  useEffect(() => {
    const target = sessionStorage.getItem('sapadulu-section')
    if (target === 'plus' || target === 'filter' || target === 'admin') { setSection(target); sessionStorage.removeItem('sapadulu-section') }
  }, [])
  useEffect(() => {
    if (!isAdmin) return
    let prev = -1
    const check = async () => {
      const { data } = await supabase!.rpc('admin_list_purchases')
      const n = (data ?? []).filter((x: { status: string }) => x.status === 'pending' || x.status === 'paid_claimed').length
      setAdminPending(n)
      if (prev >= 0 && n > prev && 'Notification' in window && Notification.permission === 'granted') {
        new Notification('SapaDulu: ada pengajuan pembayaran baru', { body: `${n} pengajuan menunggu konfirmasi di Panel Admin.` })
      }
      prev = n
    }
    check(); const t = setInterval(check, 30000); return () => clearInterval(t)
  }, [isAdmin])
  const loadWallet = useCallback(async () => {
    const { data } = await supabase!.rpc('my_wallet')
    if (data?.[0]) setWallet(data[0] as Wallet)
    const { data: c } = await supabase!.from('checkins').select('checkin_date,day_index').order('checkin_date', { ascending: false }).limit(7)
    setCheckins(c ?? [])
  }, [])
  useEffect(() => { loadWallet() }, [loadWallet])
  const act = async (fn: string, args: Record<string, unknown>, ok: string) => {
    const { data, error } = await supabase!.rpc(fn, args)
    setNotice(error ? error.message : ok); loadWallet(); reload(); return data
  }
  const buy = async (kind: string, pkg: string) => {
    const data = await act('create_purchase', { p_kind: kind, p_package: pkg }, '')
    if (data) setNotice(`Pengajuan dibuat. Scan QRIS di bawah dan transfer tepat ${rp(data.transfer_amount)} sebelum ${new Date(data.expires_at).toLocaleString('id-ID')}. Setelah admin konfirmasi dana masuk, ${kind === 'plus' ? 'SapaPlus' : 'Koin Sapa'} langsung aktif.`)
  }
  const today = new Date().toISOString().slice(0, 10)
  const claimedToday = checkins.some(c => c.checkin_date === today)

  if (section === 'plus') return (<>
    <button className="ghost small" onClick={() => setSection('menu')}>‹ Kembali</button>
    <div className="card hero"><h2>SapaPlus</h2>
      <p>{isPlus(profile) ? `Aktif sampai ${new Date(profile.plus_until!).toLocaleDateString('id-ID')}` : 'Filter gender, filter kota, prioritas antrean, badge, dan Mode Senyap.'}</p></div>
    <div className="price-grid">
      {PLUS_PACKAGES.map(p => <button key={p.id} className="price-card" disabled={!!wallet?.purchases?.some(x => x.status === 'pending' || x.status === 'paid_claimed')} onClick={() => buy('plus', p.id)}><b>{p.label}</b><br />{rp(p.price)}</button>)}
    </div>
    <div className="card"><b>Atau tukar koin</b><p className="muted small">40 Koin Sapa = SapaPlus 1 hari. Saldo kamu: {wallet?.balance ?? 0} Koin.</p>
      <button onClick={() => { if (confirm('Tukar 40 Koin jadi SapaPlus 1 hari?')) act('redeem_plus_day', {}, 'SapaPlus 1 hari aktif!') }}>Tukar 40 Koin</button></div>
    <QrisPay wallet={wallet} setNotice={setNotice} reloadWallet={loadWallet} />
    <PurchaseHistory wallet={wallet} filter={histFilter} setFilter={setHistFilter} />
    <p className="muted small">Pembayaran via QRIS: ajukan paket, scan QRIS, transfer nominal unik persis, admin konfirmasi dana masuk, SapaPlus aktif.</p>
  </>)

  if (section === 'koin') return (<>
    <button className="ghost small" onClick={() => setSection('menu')}>‹ Kembali</button>
    <div className="card hero"><h2>Dompet Koin Sapa</h2><p style={{ fontSize: 30, fontWeight: 900 }}>{wallet?.balance ?? 0} Koin</p>
      <p className="muted small">Buat stiker/Like spesial dan tukar SapaPlus 1 hari (40 Koin). Bonus +100 Koin untuk pembelian pertama.</p>
      <button onClick={() => { if (confirm('Tukar 40 Koin jadi SapaPlus 1 hari?')) act('redeem_plus_day', {}, 'SapaPlus 1 hari aktif!') }}>Tukar 40 Koin jadi SapaPlus 1 hari</button></div>
    <div className="price-grid">
      {COIN_PACKAGES.map(p => <button key={p.id} className="price-card" disabled={!!wallet?.purchases?.some(x => x.status === 'pending' || x.status === 'paid_claimed')} onClick={() => buy('coins', p.id)}><b>{p.coins.toLocaleString('id-ID')} Koin</b><br />{rp(p.price)}</button>)}
    </div>
    <div className="card"><b>Riwayat</b>
      {wallet?.ledger?.length ? wallet.ledger.map((l, i) => <p key={i} className="spread"><span>{l.reason}</span><b>{l.amount > 0 ? '+' : ''}{l.amount}</b></p>) : <p className="muted">Belum ada mutasi.</p>}
    </div>
    <PurchaseHistory wallet={wallet} filter={histFilter} setFilter={setHistFilter} />
    <QrisPay wallet={wallet} setNotice={setNotice} reloadWallet={loadWallet} />
  </>)

  if (section === 'harian') return (<>
    <button className="ghost small" onClick={() => setSection('menu')}>‹ Kembali</button>
    <div className="card"><h2>Sapa Harian</h2>
      <p className="muted small">Check-in tiap hari, koin naik terus. Bolos sehari, balik ke hari ke-1.</p>
      <div className="checkin">{CHECKIN_REWARDS.map((r, i) => {
        const done = checkins.some(c => c.day_index === i + 1)
        return <div key={i} className={done ? 'done' : ''}>Hari {i + 1}<br /><b>+{r}</b></div>
      })}</div>
      <button style={{ width: '100%', marginTop: 16 }} disabled={claimedToday}
        onClick={() => act('claim_checkin', {}, 'Koin Sapa Harian masuk!')}>{claimedToday ? 'Sudah check-in hari ini' : 'Check-in sekarang'}</button>
    </div>
    <div className="card"><b>Misi ringan hari ini</b>
      {[['sapa_baru', 'Sapa 1 orang baru'], ['kasih_kudos', 'Kasih 1 Like'], ['chat_lingkar', 'Chat dengan teman']].map(([id, label]) => (
        <p key={id} className="spread"><span>{label} · +2 Koin</span>
          <button className="small" onClick={() => act('claim_mission', { p_mission: id }, 'Misi diklaim, +2 Koin!')}>Klaim</button></p>
      ))}
    </div>
  </>)

  if (section === 'filter') return <FilterPlus profile={profile} reload={reload} setNotice={setNotice} back={() => setSection('menu')} goPlus={() => setSection('plus')} />
  if (section === 'atur') return <Settings profile={profile} reload={reload} setNotice={setNotice} back={() => setSection('menu')} />
  if (section === 'admin' && isAdmin) return <AdminPanel setNotice={setNotice} back={() => setSection('menu')} />
  if (section === 'info') return (<>
    <button className="ghost small" onClick={() => setSection('menu')}>‹ Kembali</button>
    <div className="card"><h2>Syarat, Privasi &amp; Panduan Komunitas</h2>
      <p><b>18+ saja.</b> SapaDulu untuk pengguna 18 tahun ke atas.</p>
      <p><b>Anonim bertahap.</b> Di chat anonim lawan hanya melihat gender dan umur persis (Mode Senyap SapaPlus menyembunyikannya). Nama dan username baru terbuka setelah saling jadi Teman.</p>
      <p><b>Dilarang:</b> membagikan data pribadi orang lain, link promosi/spam, pelecehan, konten seksual dengan anak, penipuan. Pelanggaran kena poin, Skor Aman turun, dan akun bisa diblokir.</p>
      <p><b>Data:</b> chat anonim yang berakhir tidak ditampilkan lagi. Kamu bisa menghapus akun dan datamu dari Pengaturan.</p>
      <p><b>Pembayaran:</b> SapaPlus dan Koin Sapa dibayar manual via QRIS admin dengan nominal unik. Aktif setelah admin mengonfirmasi dana masuk.</p>
      <p className="muted small">Dokumen ini ringkasan awal; sebelum rilis publik, lengkapi dengan syarat &amp; kebijakan privasi resmi.</p>
    </div>
  </>)

  return (<>
    <div className="card" style={{ textAlign: 'center' }}>
      <span className="avatar" style={{ margin: '0 auto', width: 72, height: 72, fontSize: 30 }}>{profile.display_name.slice(0, 1).toUpperCase()}</span>
      <h2 style={{ marginBottom: 0 }}>{profile.display_name} {isPlus(profile) && profile.badge_visible && <span className="badge">Plus</span>}</h2>
      <p className="muted">@{profile.username} · {ageOf(profile.birth_date)} tahun{profile.city ? ` · ${profile.city}` : ''}{profile.is_guest ? ' · Tamu' : ''}</p>
      <p>{profile.vibe.map(v => <span key={v} className="chip on">{v}</span>)}</p>
      <p className="muted small">🛡️ Skor Aman <b>{profile.safety_score}/100</b> · Poin pelanggaran {profile.violation_points}</p>
    </div>
    {([['plus', '⭐ SapaPlus', isPlus(profile) ? 'Aktif' : 'Filter, prioritas, Mode Senyap'],
       ['koin', '🪙 Dompet Koin Sapa', `${wallet?.balance ?? 0} Koin`],
       ['harian', '📅 Sapa Harian', claimedToday ? 'Sudah check-in' : 'Klaim koin hari ini'],
       ['filter', '👑 Atur Sapaan SapaPlus', 'Filter gender, kota, Mode Senyap'],
       ['atur', '⚙️ Pengaturan', 'Edit profil, privasi, akun'],
       ['info', '📜 Syarat & Panduan', 'Aturan main SapaDulu']] as const).map(([id, label, sub]) => (
      <button key={id} className="list-item" onClick={() => setSection(id)}>
        <span style={{ flex: 1 }}><b>{label}</b><br /><span className="muted small">{sub}</span></span><span>›</span>
      </button>
    ))}
    {isAdmin && <button className="list-item" onClick={() => { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); setSection('admin') }}><span style={{ flex: 1 }}><b>🛠️ Panel Admin</b> {adminPending > 0 && <span className="badge" style={{ background: '#e5484d', color: '#fff' }}>{adminPending} menunggu</span>}<br /><span className="muted small">Konfirmasi pembelian &amp; report</span></span><span>›</span></button>}
  </>)
}

function FilterPlus({ profile, reload, setNotice, back, goPlus }: { profile: Profile; reload: () => void; setNotice: (s: string) => void; back: () => void; goPlus: () => void }) {
  const [pref, setPref] = useState({ badge: profile.badge_visible, silent: profile.silent_mode, fg: profile.filter_gender ?? '', fc: profile.filter_city ?? '', online: profile.show_online, notify: profile.notify_messages })
  const savePref = async (next = pref) => {
    const { error } = await supabase!.rpc('set_preferences', {
      p_badge_visible: next.badge, p_silent_mode: next.silent, p_filter_gender: next.fg || null,
      p_filter_city: next.fc || null, p_show_online: next.online, p_notify: next.notify })
    if (error) setNotice(error.message); else { setNotice('Filter SapaPlus tersimpan.'); reload() }
  }
  const Toggle = ({ label, val, onChange }: { label: string; val: boolean; onChange: (v: boolean) => void }) => (
    <div className="toggle"><span>{label}</span>
      <button className={'switch' + (val ? ' on' : '')} onClick={() => onChange(!val)}><i /></button></div>
  )
  return (<>
    <button className="ghost small" onClick={back}>‹ Kembali</button>
    <div className="card hero"><h2>👑 Atur Sapaan SapaPlus</h2>
      <p>{isPlus(profile) ? `SapaPlus aktif sampai ${new Date(profile.plus_until!).toLocaleDateString('id-ID')}. Atur siapa yang kamu temui.` : 'Fitur premium khusus SapaPlus.'}</p></div>
    {!isPlus(profile) ? (
      <div className="card"><b>Khusus SapaPlus</b>
        <p className="muted small">Filter gender, filter kota, prioritas antrean, badge, dan Mode Senyap.</p>
        <button onClick={goPlus}>Lihat paket SapaPlus</button></div>
    ) : (
      <div className="card">
        <label>Filter gender lawan</label>
        <select value={pref.fg} onChange={e => { const n = { ...pref, fg: e.target.value }; setPref(n); savePref(n) }}>
          <option value="">Semua gender</option><option value="perempuan">Perempuan saja</option><option value="laki-laki">Laki-laki saja</option>
        </select>
        <label>Filter kota lawan</label>
        <input value={pref.fc} onChange={e => setPref({ ...pref, fc: e.target.value })} placeholder="Kosongkan untuk semua kota" />
        <button className="small" style={{ marginTop: 8 }} onClick={() => savePref()}>Simpan filter kota</button>
        <Toggle label="Mode Senyap (sembunyikan gender + umur)" val={pref.silent} onChange={v => { const n = { ...pref, silent: v }; setPref(n); savePref(n) }} />
        <Toggle label="Tampilkan badge SapaPlus" val={pref.badge} onChange={v => { const n = { ...pref, badge: v }; setPref(n); savePref(n) }} />
        <p className="muted small">Prioritas antrean otomatis aktif selama SapaPlus berjalan.</p>
      </div>
    )}
  </>)
}

function Settings({ profile, reload, setNotice, back }: { profile: Profile; reload: () => void; setNotice: (s: string) => void; back: () => void }) {
  const [f, setF] = useState({ name: profile.display_name, username: profile.username, city: profile.city, vibe: profile.vibe })
  const [pref, setPref] = useState({ badge: profile.badge_visible, silent: profile.silent_mode, fg: profile.filter_gender ?? '', fc: profile.filter_city ?? '', online: profile.show_online, notify: profile.notify_messages })
  const saveProfile = async () => {
    const { error } = await supabase!.rpc('upsert_profile', {
      p_username: f.username, p_display_name: f.name, p_birth_date: profile.birth_date,
      p_gender: profile.gender, p_city: f.city, p_vibe: f.vibe, p_is_guest: profile.is_guest })
    setNotice(error ? error.message : 'Profil tersimpan.'); reload()
  }
  const savePref = async (next = pref) => {
    const { error } = await supabase!.rpc('set_preferences', {
      p_badge_visible: next.badge, p_silent_mode: next.silent, p_filter_gender: next.fg || null,
      p_filter_city: next.fc || null, p_show_online: next.online, p_notify: next.notify })
    if (error) setNotice(error.message); else reload()
  }
  const Toggle = ({ label, val, onChange }: { label: string; val: boolean; onChange: (v: boolean) => void }) => (
    <div className="toggle"><span>{label}</span>
      <button className={'switch' + (val ? ' on' : '')} onClick={() => onChange(!val)}><i /></button></div>
  )
  return (<>
    <button className="ghost small" onClick={back}>‹ Kembali</button>
    <div className="card"><h2>Edit profil</h2>
      <label>Nama tampil</label><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
      <label>Username</label><input value={f.username} onChange={e => setF({ ...f, username: e.target.value.toLowerCase() })} />
      <label>Kota</label><input value={f.city} onChange={e => setF({ ...f, city: e.target.value })} list="kota-list" /><datalist id="kota-list">{CITIES.map(c => <option key={c} value={c} />)}</datalist>
      <p className="muted small">Tanggal lahir ({profile.birth_date}) dan gender terkunci.</p>
      <label>Tag vibe</label>
      <div>{VIBES.map(v => <span key={v} className={'chip' + (f.vibe.includes(v) ? ' on' : '')}
        onClick={() => setF({ ...f, vibe: f.vibe.includes(v) ? f.vibe.filter(x => x !== v) : [...f.vibe, v].slice(0, 5) })}>{v}</span>)}</div>
      <button style={{ width: '100%', marginTop: 14 }} onClick={saveProfile}>Simpan profil</button>
    </div>
    <div className="card"><h2>Privasi</h2>
      <Toggle label="Tampilkan status online ke Teman" val={pref.online} onChange={v => { const n = { ...pref, online: v }; setPref(n); savePref(n) }} />
      <Toggle label="Notifikasi pesan teman" val={pref.notify} onChange={v => { const n = { ...pref, notify: v }; setPref(n); savePref(n) }} />
    </div>
    <div className="card"><h2>Akun</h2>
      <div className="row">
        <button className="ghost" onClick={async () => { await supabase!.auth.signOut() }}>Keluar</button>
        <button className="danger" onClick={async () => {
          if (!confirm('Hapus akun dan semua datamu? Tidak bisa dibatalkan.')) return
          const { error } = await supabase!.rpc('delete_my_data')
          if (error) setNotice(error.message); else await supabase!.auth.signOut()
        }}>Hapus akun</button>
      </div>
      <p className="muted small">Butuh bantuan? Hubungi admin lewat chat pembelian atau email yang tertera di Syarat &amp; Panduan.</p>
    </div>
  </>)
}

function AdminPanel({ setNotice, back }: { setNotice: (s: string) => void; back: () => void }) {
  const [purchases, setPurchases] = useState<any[]>([])
  const [reports, setReports] = useState<any[]>([])
  const [reportChat, setReportChat] = useState<Record<string, any[]>>({})
  const [stats, setStats] = useState<any>(null)
  const [buyFilter, setBuyFilter] = useState<'semua' | 'approved' | 'menunggu' | 'rejected'>('menunggu')
  const [activeChats, setActiveChats] = useState<any[]>([])
  const [endedChats, setEndedChats] = useState<any[]>([])
  const [chatMsgs, setChatMsgs] = useState<Record<string, any[]>>({})
  const [openChats, setOpenChats] = useState<Record<string, boolean>>({})
  const [chatTab, setChatTab] = useState<'aktif' | 'selesai'>('aktif')
  const [chatDate, setChatDate] = useState('')
  const [adminTab, setAdminTab] = useState<'chat' | 'pembelian' | 'report'>('chat')
  const load = useCallback(async () => {
    const { data, error } = await supabase!.rpc('admin_list_purchases')
    if (error) setNotice('Gagal memuat pembelian: ' + error.message); setPurchases(data ?? [])
    const { data: st } = await supabase!.rpc('admin_stats')
    if (st?.[0]) setStats(st[0])
    const { data: r, error: e2 } = await supabase!.rpc('admin_list_reports')
    if (e2) setNotice('Gagal memuat report: ' + e2.message); setReports(r ?? [])
    const { data: ac } = await supabase!.rpc('admin_active_chats')
    setActiveChats(ac ?? [])
    const { data: ec } = await supabase!.rpc('admin_ended_chats')
    setEndedChats(ec ?? [])
  }, [])
  useEffect(() => { load() }, [load])
  const decide = async (id: string, approve: boolean) => {
    const { error } = await supabase!.rpc('admin_decide_purchase', { p_id: id, p_approve: approve, p_reason: approve ? null : 'Pembayaran tidak ditemukan di mutasi' })
    setNotice(error ? error.message : approve ? 'Pembelian disetujui, manfaat aktif.' : 'Pembelian ditolak.'); load()
  }
  return (<>
    <button className="ghost small" onClick={back}>‹ Kembali</button>
    <h2>Panel Admin</h2>
    <p className="muted small">Cocokkan nominal unik dengan mutasi QRIS resmi, bukan screenshot. Setujui hanya kalau dana benar-benar masuk.</p>
    <button className="small ghost" onClick={load}>Refresh</button>
    {stats && <div className="card" style={{ background: 'linear-gradient(135deg,#fff3c4,#ffe082)', border: '1px solid #f2d57e' }}>
      <b>📊 Keadaan sekarang</b>
      <div className="row" style={{ marginTop: 10, flexWrap: 'wrap', gap: 18 }}>
        <span>🟢 Online<br /><b style={{ fontSize: 24 }}>{stats.online_now}</b></span>
        <span>⏳ Antre matching<br /><b style={{ fontSize: 24 }}>{stats.in_queue}</b></span>
        <span>💬 Chat berjalan<br /><b style={{ fontSize: 24 }}>{stats.active_chats}</b></span>
        <span>👑 SapaPlus aktif<br /><b style={{ fontSize: 24 }}>{stats.plus_users}</b></span>
        <span>👥 Total user<br /><b style={{ fontSize: 24 }}>{stats.total_users}</b></span>
        <span>📧 Daftar email<br /><b style={{ fontSize: 24 }}>{stats.registered_users ?? '-'}</b></span>
        <span>⏱️ Coba 24 jam<br /><b style={{ fontSize: 24 }}>{stats.guest_users ?? '-'}</b></span>
      </div>
      <p className="muted small">Online = aktif dalam 2 menit terakhir. Klik Refresh buat angka terbaru.</p>
    </div>}
    <div className="row" style={{ margin: '14px 0', flexWrap: 'wrap' }}>
      <button className={adminTab === 'chat' ? 'small' : 'small ghost'} onClick={() => setAdminTab('chat')}>💬 Chat</button>
      <button className={adminTab === 'pembelian' ? 'small' : 'small ghost'} onClick={() => setAdminTab('pembelian')}>🛒 Pembelian</button>
      <button className={adminTab === 'report' ? 'small' : 'small ghost'} onClick={() => setAdminTab('report')}>🚩 Report</button>
    </div>
    {adminTab === 'chat' && <>
    <h3>Chat</h3>
    <div className="row" style={{ margin: '8px 0', flexWrap: 'wrap', alignItems: 'center' }}>
      <button className={chatTab === 'aktif' ? 'small' : 'small ghost'} onClick={() => setChatTab('aktif')}>🟢 Chat lagi jalan ({activeChats.length})</button>
      <button className={chatTab === 'selesai' ? 'small' : 'small ghost'} onClick={() => setChatTab('selesai')}>⚪ History selesai ({endedChats.length})</button>
      <input type="date" value={chatDate} onChange={e => setChatDate(e.target.value)} style={{ width: 'auto' }} />
      {chatDate && <button className="small ghost" onClick={() => setChatDate('')}>Semua tanggal</button>}
    </div>
    {chatTab === 'aktif' && !activeChats.filter(c => !chatDate || new Date(c.last_at ?? c.created_at).toLocaleDateString('en-CA') === chatDate).length && <p className="muted">Tidak ada chat aktif di tanggal ini.</p>}
    {chatTab === 'aktif' && activeChats.filter(c => !chatDate || new Date(c.last_at ?? c.created_at).toLocaleDateString('en-CA') === chatDate).map(c => <div key={c.id} className="card"><p>{c.last_at && Date.now() - new Date(c.last_at).getTime() < 5 * 60 * 1000 ? '🟢 Lagi chat sekarang · ' : ''}<b>@{c.user_a}</b> ↔ <b>@{c.user_b}</b> · {c.kind === 'friend' ? 'Teman' : 'Anonim'} · {c.message_count} pesan</p>
      <p className="muted small">Mulai {new Date(c.created_at).toLocaleString('id-ID')}{c.last_at ? ` · terakhir ${new Date(c.last_at).toLocaleString('id-ID')} · durasi ${(() => { const sec = Math.max(0, Math.round((new Date(c.last_at).getTime() - new Date(c.created_at).getTime()) / 1000)); return sec >= 3600 ? `${Math.floor(sec / 3600)} jam ${Math.floor(sec % 3600 / 60)} menit` : sec >= 60 ? `${Math.floor(sec / 60)} menit ${sec % 60} detik` : `${sec} detik` })()}` : ''}</p>
      <button className="small ghost" onClick={async () => { if (openChats[c.id]) { setOpenChats({ ...openChats, [c.id]: false }); return } if (!chatMsgs[c.id]) { const { data, error } = await supabase!.rpc('admin_chat_messages', { p_chat: c.id }); if (error) { setNotice('Gagal memuat chat: ' + error.message); return } setChatMsgs({ ...chatMsgs, [c.id]: data ?? [] }) } setOpenChats({ ...openChats, [c.id]: true }) }}>{openChats[c.id] ? 'Sembunyikan isi chat ⌄' : 'Lihat isi chat ›'}</button>
      {openChats[c.id] && chatMsgs[c.id]?.map((m: any, i: number) => <p key={i} className="small"><b>@{m.sender}</b> <span className="muted">{new Date(m.created_at).toLocaleString('id-ID')}</span><br />{m.body}</p>)}
    </div>)}
    {chatTab === 'selesai' && !endedChats.filter(c => !chatDate || new Date(c.last_at ?? c.created_at).toLocaleDateString('en-CA') === chatDate).length && <p className="muted">Belum ada chat selesai di tanggal ini.</p>}
    {chatTab === 'selesai' && endedChats.filter(c => !chatDate || new Date(c.last_at ?? c.created_at).toLocaleDateString('en-CA') === chatDate).map(c => <div key={c.id} className="card"><p>⚪ Selesai · <b>@{c.user_a}</b> ↔ <b>@{c.user_b}</b> · {c.kind === 'friend' ? 'Teman' : 'Anonim'} · {c.message_count} pesan</p>
      <p className="muted small">Mulai {new Date(c.created_at).toLocaleString('id-ID')}{c.last_at ? ` · terakhir ${new Date(c.last_at).toLocaleString('id-ID')} · durasi ${(() => { const sec = Math.max(0, Math.round((new Date(c.last_at).getTime() - new Date(c.created_at).getTime()) / 1000)); return sec >= 3600 ? `${Math.floor(sec / 3600)} jam ${Math.floor(sec % 3600 / 60)} menit` : sec >= 60 ? `${Math.floor(sec / 60)} menit ${sec % 60} detik` : `${sec} detik` })()}` : ''}</p>
      <button className="small ghost" onClick={async () => { if (openChats[c.id]) { setOpenChats({ ...openChats, [c.id]: false }); return } if (!chatMsgs[c.id]) { const { data, error } = await supabase!.rpc('admin_chat_messages', { p_chat: c.id }); if (error) { setNotice('Gagal memuat chat: ' + error.message); return } setChatMsgs({ ...chatMsgs, [c.id]: data ?? [] }) } setOpenChats({ ...openChats, [c.id]: true }) }}>{openChats[c.id] ? 'Sembunyikan isi chat ⌄' : 'Lihat isi chat ›'}</button>
      {openChats[c.id] && chatMsgs[c.id]?.map((m: any, i: number) => <p key={i} className="small"><b>@{m.sender}</b> <span className="muted">{new Date(m.created_at).toLocaleString('id-ID')}</span><br />{m.body}</p>)}
    </div>)}
    </>}
    {adminTab === 'pembelian' && <>
    <h3>Pembelian</h3>
    <div className="row" style={{ margin: '8px 0', flexWrap: 'wrap' }}>
      {([['menunggu', '⏳ Menunggu acc'], ['approved', '✅ Sudah bayar'], ['rejected', '❌ Ditolak'], ['semua', 'Semua']] as const).map(([id, label]) => (
        <button key={id} className={buyFilter === id ? 'small' : 'small ghost'} onClick={() => setBuyFilter(id)}>{label}</button>
      ))}
    </div>
    {(() => { const rows = purchases.filter(p => buyFilter === 'semua' || (buyFilter === 'menunggu' ? (p.status === 'pending' || p.status === 'paid_claimed') : p.status === buyFilter)); return rows.length ? null : <p className="muted">Tidak ada pembelian di filter ini.</p> })()}
    {purchases.filter(p => buyFilter === 'semua' || (buyFilter === 'menunggu' ? (p.status === 'pending' || p.status === 'paid_claimed') : p.status === buyFilter)).map(p => (
      <div key={p.id} className="card">
        <p><b>@{p.username}</b> · {p.kind === 'plus' ? `SapaPlus ${p.days} hari` : `${p.coins} Koin`} · transfer <b>{rp(p.transfer_amount)}</b> · <span className="badge">{p.status === 'paid_claimed' ? 'sudah bayar, cek mutasi' : p.status}</span></p>
        <p className="muted small">{p.email} · {new Date(p.created_at).toLocaleString('id-ID')} · kedaluwarsa {new Date(p.expires_at).toLocaleString('id-ID')}{p.paid_claimed_at ? ` · klik sudah bayar ${new Date(p.paid_claimed_at).toLocaleString('id-ID')}` : ''}</p>
        {p.proof_data && <p><img src={p.proof_data} alt="Bukti bayar" style={{ width: 'min(260px, 90%)', borderRadius: 12, border: '1px solid #eee' }} /></p>}
        {p.status === 'pending' && <><p className="muted small">Pembeli belum klik Saya Sudah Bayar. Kalau Rp{Number(p.transfer_amount).toLocaleString('id-ID')} sudah masuk di mutasi QRIS, tetap bisa di-acc di sini.</p><div className="row"><button className="small" onClick={() => decide(p.id, true)}>Dana Masuk di Mutasi, Aktifkan</button></div></>}
        {p.status === 'paid_claimed' && <div className="row">
          <button className="small" onClick={() => decide(p.id, true)}>Dana Masuk, Aktifkan</button>
          <button className="small danger" onClick={() => decide(p.id, false)}>Tolak, tidak ada di mutasi</button>
        </div>}
      </div>
    ))}
    </>}
    {adminTab === 'report' && <>
    <h3>Report</h3>
    {!reports.length && <p className="muted">Belum ada report.</p>}
    {reports.map(r => <div key={r.id} className="card"><p><b>@{r.reporter}</b> melaporkan <b>@{r.reported}</b>: {r.reason}</p>
      <p className="muted small">{new Date(r.created_at).toLocaleString('id-ID')} · {r.status}</p>
      {!reportChat[r.id] && <button className="small ghost" onClick={async () => {
        const { data, error } = await supabase!.rpc('admin_report_chat', { p_report: r.id })
        if (error) setNotice('Gagal memuat chat report: ' + error.message)
        else setReportChat({ ...reportChat, [r.id]: data ?? [] })
      }}>Lihat history chat</button>}
      {reportChat[r.id] && (reportChat[r.id].length
        ? reportChat[r.id].map((m: any, i: number) => <p key={i} className="small"><b>@{m.sender}</b> <span className="muted">{new Date(m.created_at).toLocaleString('id-ID')}</span><br />{m.body}</p>)
        : <p className="muted small">Tidak ada pesan di chat ini.</p>)}
    </div>)}
    </>}
  </>)
}
