import { useEffect, useRef, useState } from 'react'
import CopyAddr from './CopyAddr'

const MIN_ALERT_LIQ = 5000
const REFRESH_MS = 15000
const MAX_SAVED = 500
const MAX_SHOWN = 200
const TABS = [
  ['all', 'All'],
  ['new', 'New'],
  ['high', 'High volume'],
  ['low', 'Low volume'],
  ['trending', 'Trending'],
]

function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // storage unavailable, ignore
  }
}

function money(n) {
  const x = Number(n)
  if (!isFinite(x)) return 'n/a'
  if (x >= 1) return '$' + x.toLocaleString(undefined, { maximumFractionDigits: 0 })
  return '$' + x.toPrecision(3)
}

function age(iso) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (mins < 60) return mins + ' min old'
  if (mins < 1440) return Math.round(mins / 60) + ' h old'
  return Math.round(mins / 1440) + ' d old'
}

function ago(ts) {
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000))
  if (mins < 1) return 'just now'
  if (mins < 60) return mins + ' min ago'
  if (mins < 1440) return Math.round(mins / 60) + ' h ago'
  return Math.round(mins / 1440) + ' d ago'
}

const vol = (p) => Number(p.attributes.volume_usd?.h24) || 0
const tokenOf = (p) => (p.relationships?.base_token?.data?.id || '').replace('solana_', '')

export default function NewPools({ onPick, onToast, mode, onGrave }) {
  const [tab, setTab] = useState('new')
  const [pools, setPools] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  const [auto, setAuto] = useState(true)
  const [alertsOn, setAlertsOn] = useState(() => load('alertsOn', true))
  const [updated, setUpdated] = useState('')
  const [graveyard, setGraveyard] = useState(() => load('graveyard', []))

  const archiveRef = useRef(load('archive', {}))
  const [archiveCount, setArchiveCount] = useState(Object.keys(archiveRef.current).length)

  const seen = useRef(new Set())
  const tracked = useRef(load('tracked', {}))
  const graveRef = useRef(graveyard)
  const alertsRef = useRef(alertsOn)
  alertsRef.current = alertsOn

  useEffect(() => {
    if (onGrave) onGrave(graveyard.length)
  }, [graveyard.length, onGrave])

  function remember(list) {
    const a = archiveRef.current
    list.forEach((p) => {
      const at = p.attributes
      const token = tokenOf(p)
      if (!token || !at.address) return
      a[at.address] = {
        name: at.name,
        token,
        created: at.pool_created_at,
        liq: at.reserve_in_usd,
        vol: at.volume_usd?.h24,
      }
    })
    const keys = Object.keys(a)
    if (keys.length > MAX_SAVED) {
      keys
        .sort((x, y) => new Date(a[x].created) - new Date(a[y].created))
        .slice(0, keys.length - MAX_SAVED)
        .forEach((k) => delete a[k])
    }
    save('archive', a)
    setArchiveCount(Object.keys(a).length)
  }

  function clearArchive() {
    archiveRef.current = {}
    save('archive', {})
    setArchiveCount(0)
  }

  function addRugs(entries, quiet) {
    const current = graveRef.current
    const known = new Set(current.map((g) => g.pool))
    const fresh = entries.filter((e) => !known.has(e.pool))
    if (fresh.length === 0) return
    const next = [...fresh, ...current].slice(0, 100)
    graveRef.current = next
    setGraveyard(next)
    save('graveyard', next)
    if (!quiet && alertsRef.current) {
      fresh.slice(0, 3).forEach((e) =>
        onToast({ kind: 'rug', title: 'Likely rug: ' + e.name, text: e.reason + ' · tap to check it', addr: e.token })
      )
    }
  }

  function notifyNew(p) {
    const a = p.attributes
    onToast({
      kind: 'new',
      title: 'New pool: ' + a.name,
      text: 'Liquidity ' + money(a.reserve_in_usd) + ' · tap to check it',
      addr: tokenOf(p),
    })
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('New Solana pool', { body: a.name + ' · ' + money(a.reserve_in_usd) })
      }
    } catch {
      // browser notifications not supported, the toast still works
    }
  }

  function processNew(list, quiet) {
    const now = Date.now()
    const t = tracked.current
    const crashed = []
    list.forEach((p) => {
      const a = p.attributes
      const token = tokenOf(p)
      if (!token || !a.address) return
      const liq = Number(a.reserve_in_usd)
      const price = Number(a.base_token_price_usd)
      const change = Number(a.price_change_percentage?.h24)
      if (isFinite(change) && change <= -80) {
        crashed.push({
          pool: a.address,
          name: a.name,
          token,
          reason: 'Price down ' + Math.abs(change).toFixed(0) + '% since launch',
          ts: now,
        })
        delete t[a.address]
      } else if (!t[a.address] && isFinite(liq) && liq > 0 && price > 0) {
        t[a.address] = { name: a.name, token, first: now, peak: liq, price, checked: 0 }
      }
    })
    Object.keys(t).forEach((k) => {
      if (now - t[k].first > 86400000) delete t[k]
    })
    const keys = Object.keys(t)
    if (keys.length > 150) {
      keys
        .sort((x, y) => t[x].first - t[y].first)
        .slice(0, keys.length - 150)
        .forEach((k) => delete t[k])
    }
    save('tracked', t)
    if (crashed.length) addRugs(crashed, quiet)
  }

  async function checkTracked() {
    const t = tracked.current
    const now = Date.now()
    const due = Object.keys(t)
      .filter((k) => now - t[k].first > 180000)
      .sort((x, y) => t[x].checked - t[y].checked)
      .slice(0, 30)
    if (due.length === 0) return
    try {
      const r = await fetch('/cg/onchain/networks/solana/pools/multi/' + due.join(','), { cache: 'no-store' })
      if (!r.ok) return
      const j = await r.json()
      const rows = j.data || []
      const rugs = []
      rows.forEach((p) => {
        const a = p.attributes
        const rec = t[a.address]
        if (!rec) return
        rec.checked = Date.now()
        const liq = Number(a.reserve_in_usd)
        if (isFinite(liq)) rec.peak = Math.max(rec.peak, liq)
        const drop = (1 - Number(a.base_token_price_usd) / rec.price) * 100
        const liqGone = rec.peak >= 1000 && isFinite(liq) && liq <= rec.peak * 0.2
        if ((liqGone && drop >= 50) || drop >= 90) {
          rugs.push({
            pool: a.address,
            name: rec.name,
            token: rec.token,
            reason: liqGone
              ? 'Liquidity fell from ' + money(rec.peak) + ' to ' + money(liq)
              : 'Price down ' + drop.toFixed(0) + '% since first seen',
            ts: Date.now(),
          })
          delete t[a.address]
        }
      })
      save('tracked', t)
      if (rugs.length) addRugs(rugs, false)
    } catch {
      // network problem, try again on the next refresh
    }
  }

  useEffect(() => {
    let cancelled = false
    const getJson = (path) =>
      fetch('/cg/onchain/networks/solana/' + path, { cache: 'no-store' }).then((r) => {
        if (!r.ok) throw new Error('Could not load pools.')
        return r.json()
      })
    const wantTrending = tab === 'trending'

    Promise.all([getJson('new_pools'), wantTrending ? getJson('trending_pools') : Promise.resolve(null)])
      .then(([fresh, trending]) => {
        if (cancelled) return
        const newList = fresh.data || []
        const quiet = seen.current.size === 0
        if (!quiet && alertsRef.current) {
          newList
            .filter((p) => !seen.current.has(p.id))
            .filter((p) => Number(p.attributes.reserve_in_usd) >= MIN_ALERT_LIQ)
            .forEach(notifyNew)
        }
        newList.forEach((p) => seen.current.add(p.id))
        remember(newList)
        if (trending) remember(trending.data || [])
        processNew(newList, quiet)
        checkTracked()
        setPools(wantTrending ? trending.data || [] : newList)
        setError('')
        setLoading(false)
        setUpdated(new Date().toLocaleTimeString())
      })
      .catch((e) => {
        if (cancelled) return
        setError(e.message)
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [tab, tick])

  useEffect(() => {
    if (!auto) return
    const id = setInterval(() => setTick((t) => t + 1), REFRESH_MS)
    return () => clearInterval(id)
  }, [auto])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setTick((t) => t + 1)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  function toggleAlerts() {
    const next = !alertsOn
    setAlertsOn(next)
    save('alertsOn', next)
    if (next) {
      onToast({
        kind: 'new',
        title: 'Alerts are on',
        text: 'You will be told when a new pool appears or a token looks rugged.',
        addr: '',
      })
    }
  }

  function clearGrave() {
    graveRef.current = []
    setGraveyard([])
    save('graveyard', [])
  }

  function pickTab(t) {
    setTab(t)
    setLoading(true)
  }

  let list = [...pools]
  if (tab === 'all') {
    list = Object.entries(archiveRef.current)
      .map(([addr, e]) => ({
        id: 'solana_' + addr,
        attributes: {
          name: e.name,
          address: addr,
          pool_created_at: e.created,
          reserve_in_usd: e.liq,
          volume_usd: { h24: e.vol },
        },
        relationships: { base_token: { data: { id: 'solana_' + e.token } } },
      }))
      .sort((a, b) => new Date(b.attributes.pool_created_at) - new Date(a.attributes.pool_created_at))
  }
  if (tab === 'high') list.sort((a, b) => vol(b) - vol(a))
  if (tab === 'low') list = list.filter((p) => vol(p) > 0).sort((a, b) => vol(a) - vol(b))

  const nameCount = {}
  list.forEach((p) => {
    const n = p.attributes.name
    nameCount[n] = (nameCount[n] || 0) + 1
  })
  const rugSet = new Set(graveyard.map((g) => g.pool))
  const shown = tab === 'all' ? list.slice(0, MAX_SHOWN) : list

  if (mode === 'rugged') {
    return (
      <div className="feed">
        <div className="feedhead">
          <h2 className="deadhead">Likely rugged ({graveyard.length})</h2>
        </div>
        <p className="note">
          Pools that crashed hard after launch: price down 80% or more, or liquidity drained. The app
          spots them while it is open and remembers them in this browser. "Likely" means a pattern was
          found, not proof of a rug.
        </p>
        {graveyard.length === 0 && (
          <div className="empty">Nothing caught yet. Keep the app open for a few minutes.</div>
        )}
        {graveyard.map((g) => (
          <div className="pool" key={g.pool} onClick={() => onPick(g.token)}>
            <div className="pavatar dead">💀</div>
            <div className="pmain">
              <b>{g.name}</b>
              <div className="meta">{g.reason} · caught {ago(g.ts)}</div>
              <CopyAddr addr={g.token} />
            </div>
            <div className="tags"><span className="dead">Likely rugged</span></div>
          </div>
        ))}
        {graveyard.length > 0 && (
          <button className="small clearall" onClick={clearGrave}>Clear list</button>
        )}
      </div>
    )
  }

  return (
    <div className="feed">
      <div className="feedhead">
        <h2>Solana pools</h2>
        <div className="tools">
          <button className={'tog' + (auto ? ' on' : '')} onClick={() => setAuto(!auto)}>
            {auto ? 'Auto-refresh: on' : 'Auto-refresh: off'}
          </button>
          <button className={'tog' + (alertsOn ? ' on' : '')} onClick={toggleAlerts}>
            {alertsOn ? '🔔 Alerts: on' : '🔕 Alerts: off'}
          </button>
          <button className="refresh" onClick={() => { setLoading(true); setTick((t) => t + 1) }}>
            Refresh
          </button>
        </div>
      </div>

      <div className="tabs">
        {TABS.map(([v, label]) => (
          <button key={v} className={'tab' + (tab === v ? ' on' : '')} onClick={() => pickTab(v)}>
            {v === 'all' ? label + ' (' + archiveCount + ')' : label}
          </button>
        ))}
      </div>

      {updated && (
        <p className="meta">
          Updated {updated}{auto ? ' · refreshes every ' + REFRESH_MS / 1000 + 's' : ''}
          {tab === 'all' ? ' · every pool this app has seen in this browser' : ''}
        </p>
      )}
      {error && <p className="error">{error}</p>}

      {loading && shown.length === 0 && [0, 1, 2, 3].map((i) => <div className="skel" key={i} />)}
      {shown.map((p) => {
        const a = p.attributes
        const liq = Number(a.reserve_in_usd)
        const mins = (Date.now() - new Date(a.pool_created_at).getTime()) / 60000
        const tags = []
        if (rugSet.has(a.address)) tags.push('Likely rugged')
        if (mins < 60) tags.push('Brand new')
        if (nameCount[a.name] > 1) tags.push('Name shared by several pools')
        if (!isFinite(liq) || liq === 0) tags.push('Liquidity not indexed yet')
        else if (liq < 10000) tags.push('Thin liquidity')
        const token = tokenOf(p)
        return (
          <div className="pool" key={p.id} onClick={() => token && onPick(token)}>
            <div className="pavatar">{(a.name || '?').charAt(0)}</div>
            <div className="pmain">
              <b>{a.name}</b>
              <div className="meta">
                {age(a.pool_created_at)} · Liq {liq > 0 ? money(a.reserve_in_usd) : 'unknown'} · 24h vol {money(a.volume_usd?.h24)}
              </div>
              <CopyAddr addr={token} />
            </div>
            <div className="tags">
              {tags.map((t) => (
                <span key={t} className={t === 'Brand new' ? 'hot' : t === 'Likely rugged' ? 'dead' : ''}>{t}</span>
              ))}
            </div>
          </div>
        )
      })}
      {!loading && shown.length === 0 && !error && (
        <p className="meta">Nothing to show here right now.</p>
      )}
      {tab === 'all' && list.length > MAX_SHOWN && (
        <p className="meta">Showing the newest {MAX_SHOWN} of {list.length} saved pools.</p>
      )}
      {tab === 'all' && archiveCount > 0 && (
        <button className="small clearall" onClick={clearArchive}>Clear saved history</button>
      )}
    </div>
  )
}