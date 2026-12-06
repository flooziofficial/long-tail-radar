import { useEffect, useState } from 'react'

export default function PriceChart({ addr }) {
  const [pts, setPts] = useState(null)
  const [msg, setMsg] = useState('Loading 24h history...')

  useEffect(() => {
    let cancelled = false
    setPts(null)
    setMsg('Loading 24h history...')
    fetch(`/cg/onchain/networks/solana/tokens/${addr}/ohlcv/hour?aggregate=1&limit=24`)
      .then((r) => {
        if (!r.ok) throw new Error('none')
        return r.json()
      })
      .then((j) => {
        if (cancelled) return
        const l = (j.data?.attributes?.ohlcv_list || [])
          .slice()
          .sort((a, b) => a[0] - b[0])
        if (l.length < 2) setMsg('No price history yet. This token is too new.')
        else setPts(l)
      })
      .catch(() => {
        if (!cancelled) setMsg('No price history yet.')
      })
    return () => {
      cancelled = true
    }
  }, [addr])

  if (!pts) return <p className="meta">{msg}</p>

  const closes = pts.map((p) => Number(p[4]))
  const min = Math.min(...closes)
  const max = Math.max(...closes)
  const span = max - min || 1
  const W = 300
  const H = 80
  const line = closes
    .map((c, i) => `${(i / (closes.length - 1)) * W},${H - 6 - ((c - min) / span) * (H - 12)}`)
    .join(' ')
  const first = closes[0]
  const last = closes[closes.length - 1]
  const change = first > 0 ? ((last - first) / first) * 100 : 0
  const up = change >= 0

  return (
    <div className="chart">
      <div className="charthead">
        <span>Price, last {pts.length}h</span>
        <b className={up ? 'up' : 'down'}>{(up ? '+' : '') + change.toFixed(1)}%</b>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <polyline
          points={line}
          fill="none"
          stroke={up ? 'var(--green)' : 'var(--red)'}
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  )
}