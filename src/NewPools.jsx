import { useEffect, useRef, useState } from 'react'

const MIN_ALERT_LIQ = 5000
const TABS = [
  ['new', 'New'],
  ['high', 'High volume'],
  ['low', 'Low volume'],
  ['trending', 'Trending'],
]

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

const vol = (p) => Number(p.attributes.volume_usd?.h24) || 0

export default function NewPools({ onPick }) {
  const [tab, setTab] = useState('new')
  const [pools, setPools] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  const [auto, setAuto] = useState(true)
  const [alertsOn, setAlertsOn] = useState(false)
  const [alerts, setAlerts] = useState([])
  const [updated, setUpdated] = useState('')
  const seen = useRef(new Set())
  const alertsRef = useRef(false)
  alertsRef.current = alertsOn

  function notify(p) {
    const msg = p.attributes.name + ' · liquidity ' + money(p.attributes.reserve_in_usd)
    setAlerts((a) => [msg, ...a].slice(0, 5))
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('New Solana pool', { body: msg })
      }
    } catch {
      // notifications not supported, the banner still works
    }
  }

  function toggleAlerts() {
    if (!alertsOn) {
      try {
        if ('Notification' in window && Notification.permission === 'default') {
          Notification.requestPermission()
        }
      } catch {
        // ignore
      }
    }
    setAlertsOn(!alertsOn)
  }

  useEffect(() => {
    let cancelled = false
    const path = tab === 'trending' ? 'trending_pools' : 'new_pools'
    fetch('/cg/onchain/networks/solana/' + path)
      .then((r) => {
        if (!r.ok) throw new Error('Could not load pools.')
        return r.json()
      })
      .then((j) => {
        if (cancelled) return
        const list = j.data || []
        if (tab === 'new') {
          if (seen.current.size > 0 && alertsRef.current) {
            list
              .filter((p) => !seen.current.has(p.id))
              .filter((p) => Number(p.attributes.reserve_in_usd) >= MIN_ALERT_LIQ)
              .forEach(notify)
          }
          list.forEach((p) => seen.current.add(p.id))
        }
        setPools(list)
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
    const id = setInterval(() => setTick((t) => t + 1), 30000)
    return () => clearInterval(id)
  }, [auto])

  function pickTab(t) {
    setTab(t)
    setLoading(true)
  }

  const nameCount = {}
  pools.forEach((p) => {
    const n = p.attributes.name
    nameCount[n] = (nameCount[n] || 0) + 1
  })

  let list = [...pools]
  if (tab === 'high') list.sort((a, b) => vol(b) - vol(a))
  if (tab === 'low') list = list.filter((p) => vol(p) > 0).sort((a, b) => vol(a) - vol(b))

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
          <button onClick={() => { setLoading(true); setTick((t) => t + 1) }}>Refresh</button>
        </div>
      </div>

      <div className="tabs">
        {TABS.map(([v, label]) => (
          <button key={v} className={'tab' + (tab === v ? ' on' : '')} onClick={() => pickTab(v)}>
            {label}
          </button>
        ))}
      </div>

      {alerts.length > 0 && (
        <div className="alertbox">
          {alerts.map((m, i) => <div key={i}>🚨 New pool: {m}</div>)}
        </div>
      )}

      {updated && <p className="meta">Updated {updated}{auto ? ' · refreshes every 30s' : ''}</p>}
      {loading && <p className="meta">Loading...</p>}
      {error && <p className="error">{error}</p>}

      {list.map((p) => {
        const a = p.attributes
        const tokenId = p.relationships?.base_token?.data?.id || ''
        const tokenAddr = tokenId.replace('solana_', '')
        const liq = Number(a.reserve_in_usd)
        const mins = (Date.now() - new Date(a.pool_created_at).getTime()) / 60000
        const tags = []
        if (mins < 60) tags.push('Brand new')
        if (nameCount[a.name] > 1) tags.push('Name shared by several pools')
        if (!isFinite(liq) || liq === 0) tags.push('Liquidity not indexed yet')
        else if (liq < 10000) tags.push('Thin liquidity')
        return (
          <div className="pool" key={p.id} onClick={() => tokenAddr && onPick(tokenAddr)}>
            <div>
              <b>{a.name}</b>
              <div className="meta">
                {age(a.pool_created_at)} · Liquidity {liq > 0 ? money(a.reserve_in_usd) : 'unknown'} · 24h vol {money(a.volume_usd?.h24)}
              </div>
            </div>
            <div className="tags">
              {tags.map((t) => <span key={t}>{t}</span>)}
            </div>
          </div>
        )
      })}
      {!loading && list.length === 0 && !error && <p className="meta">Nothing to show here right now.</p>}
    </div>
  )
}