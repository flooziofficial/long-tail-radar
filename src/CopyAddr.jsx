import { useState } from 'react'

export default function CopyAddr({ addr, full }) {
  const [done, setDone] = useState(false)
  if (!addr) return null
  const text = full ? addr : addr.slice(0, 4) + '…' + addr.slice(-4)

  async function copy(e) {
    e.stopPropagation()
    try {
      await navigator.clipboard.writeText(addr)
    } catch {
      const t = document.createElement('textarea')
      t.value = addr
      document.body.appendChild(t)
      t.select()
      try {
        document.execCommand('copy')
      } catch {
        // copy not supported
      }
      document.body.removeChild(t)
    }
    setDone(true)
    setTimeout(() => setDone(false), 1500)
  }

  return (
    <span className="addr" onClick={(e) => e.stopPropagation()}>
      <code>{text}</code>
      <button className="copy" onClick={copy}>{done ? 'Copied ✓' : 'Copy'}</button>
    </span>
  )
}