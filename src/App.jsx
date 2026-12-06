import { useCallback, useState } from 'react'
import './App.css'
import NewPools from './NewPools'
import ThemeToggle from './ThemeToggle'
import PriceChart from './PriceChart'
import Toasts from './Toasts'
import CopyAddr from './CopyAddr'

const SOL = 'So11111111111111111111111111111111111111112'

const isRevoked = (v) => v === null || v === 'no' || v === false || v === ''
const missing = (v) => v === undefined

function money(n) {
  const x = Number(n)
  if (!isFinite(x)) return 'n/a'
  if (x >= 1) return '$' + x.toLocaleString(undefined, { maximumFractionDigits: 2 })
  return '$' + x.toPrecision(3)
}

function loadWatch() {
  try {
    return JSON.parse(localStorage.getItem('watch') || '[]')
  } catch {
    return []
  }
}

function Card({ card, pinned, onPin, onClose }) {
  const { token, info, addr } = card
  const flags = []
  const liquidity = Number(token.total_reserve_in_usd)
  if (!isFinite(liquidity) || liquidity === 0) flags.push('Liquidity not indexed yet')
  else if (liquidity < 10000) flags.push('Very thin liquidity')
  if (info && info.mint_authority !== undefined && !isRevoked(info.mint_authority))
    flags.push('Creator can still mint more tokens')
  if (info && info.freeze_authority !== undefined && !isRevoked(info.freeze_authority))
    flags.push('Creator can freeze wallets')
  if (info && info.gt_score != null && Number(info.gt_score) < 50)
    flags.push('Low GeckoTerminal score')
  if (!info || info.gt_score == null)
    flags.push('Not enough data yet: CoinGecko has no safety score for this token')
  if (!info || missing(info.mint_authority) || missing(info.freeze_authority))
    flags.push('Could not confirm mint and freeze status')

  const verdict =
    flags.length === 0
      ? { text: 'Looks okay on the basics', cls: 'good' }
      : flags.length < 3
      ? { text: 'Be careful', cls: 'warn' }
      : { text: 'High risk', cls: 'bad' }
  const pct = flags.length === 0 ? 8 : Math.min(100, flags.length * 22)

  return (
    <div className="card">
      <div className="head">
        <div className="avatar">
          {info?.image_url ? <img src={info.image_url} alt="" /> : (token.symbol || '?').charAt(0)}
        </div>
        <div className="headtext">
          <h2>{token.name} <span>({token.symbol})</span></h2>
          <div className="price">{money(token.price_usd)}</div>
        </div>
        <button className="pin" onClick={onPin}>{pinned ? '★ Pinned' : '☆ Pin'}</button>
        <button className="closebtn" onClick={onClose} title="Close this card">✕</button>
      </div>

      <div className="fulladdr"><CopyAddr addr={addr} full /></div>

      <div className={'verdict ' + verdict.cls}>{verdict.text}</div>
      <div className="meter"><i className={'m-' + verdict.cls} style={{ width: pct + '%' }} /></div>
      {flags.length > 0 && <ul>{flags.map((f) => <li key={f}>{f}</li>)}</ul>}

      <PriceChart addr={addr} />
      <a className="gt" href={'https://www.geckoterminal.com/solana/tokens/' + addr} target="_blank" rel="noreferrer">View on GeckoTerminal ↗</a>

      <div className="grid">
        <div><b>Liquidity</b>{Number(token.total_reserve_in_usd) > 0 ? money(token.total_reserve_in_usd) : 'unknown'}</div>
        <div><b>24h volume</b>{Number(token.volume_usd?.h24) > 0 ? money(token.volume_usd?.h24) : 'unknown'}</div>
        <div><b>GT score</b>{info?.gt_score != null ? Number(info.gt_score).toFixed(0) : 'n/a'}</div>
        <div><b>Holders</b>{info?.holders?.count ?? 'n/a'}</div>
        <div><b>Mint authority</b>{String(info?.mint_authority ?? 'n/a')}</div>
        <div><b>Freeze authority</b>{String(info?.freeze_authority ?? 'n/a')}</div>
      </div>
    </div>
  )
}

export default function App() {
  const [view, setView] = useState('pools')
  const [address, setAddress] = useState(SOL)
  const [cards, setCards] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [watch, setWatch] = useState(loadWatch)
  const [toasts, setToasts] = useState([])
  const [log, setLog] = useState([])
  const [graveCount, setGraveCount] = useState(0)

  const closeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const pushToast = useCallback((t) => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [{ ...t, id }, ...prev].slice(0, 4))
    setLog((prev) => [{ ...t, id, at: new Date().toLocaleTimeString() }, ...prev].slice(0, 15))
  }, [])

  function saveWatch(list) {
    setWatch(list)
    try {
      localStorage.setItem('watch', JSON.stringify(list))
    } catch {
      // storage unavailable, ignore
    }
  }

  async function check(a) {
    setLoading(true)
    setError('')
    try {
      const addr = (typeof a === 'string' ? a : address).trim()
      const base = `/cg/onchain/networks/solana/tokens/${addr}`
      const [tokenRes, infoRes] = await Promise.all([fetch(base), fetch(base + '/info')])
      if (!tokenRes.ok) throw new Error('Token not found. Check the address.')
      const token = (await tokenRes.json()).data.attributes
      const info = infoRes.ok ? (await infoRes.json()).data?.attributes : null
      setCards((prev) => [{ addr, token, info }, ...prev.filter((c) => c.addr !== addr)])
    } catch (e) {
      setError(e.message)
    }
    setLoading(false)
  }

  function openToken(a) {
    setAddress(a)
    setView('check')
    check(a)
    window.scrollTo(0, 0)
  }

  function closeCard(addr) {
    setCards((prev) => prev.filter((c) => c.addr !== addr))
  }

  function togglePin(card) {
    if (watch.some((w) => w.addr === card.addr)) {
      saveWatch(watch.filter((w) => w.addr !== card.addr))
    } else {
      saveWatch([...watch, { addr: card.addr, name: card.token.name, symbol: card.token.symbol }])
    }
  }

  const NAV = [
    ['pools', '📡 Pools'],
    ['rugged', '💀 Rugged (' + graveCount + ')'],
    ['check', '🔍 Check'],
    ['watch', '⭐ Watchlist (' + watch.length + ')'],
  ]

  return (
    <div className="app">
      <header className="top">
        <div className="brand"><span className="logo">◉</span> Long Tail Radar</div>
        <ThemeToggle />
      </header>

      <section className="hero">
        <h1>Spot the <span className="grad">long tail</span> before it rugs.</h1>
        <p className="sub">Plain-English safety checks for brand-new Solana tokens.</p>
      </section>

      <div className="layout">
        <main className="maincol">
          <nav className="mainnav">
            {NAV.map(([v, label]) => (
              <button key={v} className={'tab' + (view === v ? ' on' : '')} onClick={() => setView(v)}>
                {label}
              </button>
            ))}
          </nav>

          {view === 'check' && (
            <div>
              <div className="row">
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Paste a Solana token address"
                />
                <button onClick={() => check()} disabled={loading}>
                  {loading ? 'Checking...' : 'Check token'}
                </button>
              </div>

              {error && <p className="error">{error}</p>}

              {cards.length > 1 && (
                <button className="small clearall" onClick={() => setCards([])}>Clear all cards</button>
              )}

              {cards.length === 0 && !loading && (
                <div className="empty">No cards open. Paste an address above, or pick a pool from the Pools tab.</div>
              )}

              <div className="cards">
                {cards.map((c) => (
                  <Card
                    key={c.addr}
                    card={c}
                    pinned={watch.some((w) => w.addr === c.addr)}
                    onPin={() => togglePin(c)}
                    onClose={() => closeCard(c.addr)}
                  />
                ))}
              </div>
            </div>
          )}

          <div style={{ display: view === 'pools' || view === 'rugged' ? 'block' : 'none' }}>
            <NewPools onPick={openToken} onToast={pushToast} mode={view} onGrave={setGraveCount} />
          </div>

          {view === 'watch' && (
            <div className="watch">
              <h2>Your watchlist</h2>
              {watch.length === 0 && (
                <div className="empty">Nothing pinned yet. Open a card on the Check tab, then click Pin.</div>
              )}
              {watch.map((w) => (
                <div className="pool" key={w.addr} onClick={() => openToken(w.addr)}>
                  <div className="pavatar">{(w.symbol || w.name || '?').charAt(0)}</div>
                  <div className="pmain">
                    <b>{w.name} ({w.symbol})</b>
                    <CopyAddr addr={w.addr} />
                  </div>
                  <button
                    className="small"
                    onClick={(e) => { e.stopPropagation(); saveWatch(watch.filter((x) => x.addr !== w.addr)) }}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </main>

        <aside className="side">
          <div className="sidehead">
            <span>🔔 Live alerts</span>
            {log.length > 0 && (
              <button className="small" onClick={() => setLog([])}>Clear</button>
            )}
          </div>

          <Toasts
            items={toasts}
            onClose={closeToast}
            onOpen={(t) => {
              closeToast(t.id)
              if (t.addr) openToken(t.addr)
            }}
          />

          <div className="alertlog">
            {log.length === 0 && (
              <div className="empty">Alerts for new pools and likely rugs appear here.</div>
            )}
            {log.map((l) => (
              <div
                key={l.id}
                className={'logrow ' + l.kind}
                onClick={() => l.addr && openToken(l.addr)}
              >
                <span>{l.kind === 'rug' ? '💀' : '🚨'}</span>
                <div className="logtext">
                  <b>{l.title}</b>
                  <div className="meta">{l.at}</div>
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>

      <p className="foot">Data by CoinGecko API. Not financial advice.</p>
    </div>
  )
}