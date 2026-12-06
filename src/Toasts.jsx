import { useEffect, useRef, useState } from 'react'

let ctx
let titleTimer

function beep(kind) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext
    ctx = ctx || new AC()
    if (ctx.state === 'suspended') ctx.resume()
    const notes = kind === 'rug' ? [440, 330, 220] : [660, 880, 1100]
    notes.forEach((f, i) => {
      const t0 = ctx.currentTime + i * 0.17
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = kind === 'rug' ? 'sawtooth' : 'sine'
      o.frequency.value = f
      g.gain.setValueAtTime(0.0001, t0)
      g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16)
      o.connect(g)
      g.connect(ctx.destination)
      o.start(t0)
      o.stop(t0 + 0.17)
    })
  } catch {
    // sound not available, the visual alert still works
  }
}

function flashTitle(text) {
  const base = 'Long Tail Radar'
  clearInterval(titleTimer)
  let n = 0
  titleTimer = setInterval(() => {
    document.title = n % 2 === 0 ? '🚨 ' + text : base
    n++
    if (n > 9) {
      clearInterval(titleTimer)
      document.title = base
    }
  }, 800)
}

function Toast({ t, onClose, onOpen }) {
  useEffect(() => {
    const id = setTimeout(() => onClose(t.id), 12000)
    return () => clearTimeout(id)
  }, [t.id, onClose])

  return (
    <div className={'toast ' + t.kind} onClick={() => onOpen(t)}>
      <div className="ticon">{t.kind === 'rug' ? '💀' : '🚨'}</div>
      <div className="tbody">
        <div className="ttitle">{t.title}</div>
        <div className="ttext">{t.text}</div>
      </div>
      <button
        className="tx"
        onClick={(e) => { e.stopPropagation(); onClose(t.id) }}
        title="Dismiss"
      >
        ✕
      </button>
      <div className="tbar" />
    </div>
  )
}

export default function Toasts({ items, onClose, onOpen }) {
  const [flash, setFlash] = useState(null)
  const prevIds = useRef(new Set())

  useEffect(() => {
    const unlock = () => {
      try {
        const AC = window.AudioContext || window.webkitAudioContext
        ctx = ctx || new AC()
        if (ctx.state === 'suspended') ctx.resume()
      } catch {
        // ignore
      }
      try {
        if ('Notification' in window && Notification.permission === 'default') {
          Notification.requestPermission()
        }
      } catch {
        // ignore
      }
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => window.removeEventListener('pointerdown', unlock)
  }, [])

  useEffect(() => {
    const fresh = items.filter((t) => !prevIds.current.has(t.id))
    prevIds.current = new Set(items.map((t) => t.id))
    if (fresh.length === 0) return
    const kind = fresh.some((t) => t.kind === 'rug') ? 'rug' : 'new'
    beep(kind)
    setFlash({ kind, key: Date.now() })
    try {
      if (navigator.vibrate) navigator.vibrate([200, 100, 200])
    } catch {
      // ignore
    }
    flashTitle(fresh[0].title)
  }, [items])

  return (
    <>
      {flash && <div key={flash.key} className={'flash ' + flash.kind} />}
      <div className="toasts" aria-live="polite">
        {items.map((t) => (
          <Toast key={t.id} t={t} onClose={onClose} onOpen={onOpen} />
        ))}
      </div>
    </>
  )
}