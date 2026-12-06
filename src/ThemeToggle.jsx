import { useEffect, useState } from 'react'

const OPTIONS = [
  ['light', '☀ Light'],
  ['dark', '🌙 Dark'],
  ['system', '💻 System'],
]

export default function ThemeToggle() {
  const [mode, setMode] = useState(() => {
    try {
      return localStorage.getItem('theme') || 'system'
    } catch {
      return 'system'
    }
  })

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', mode)
    try {
      localStorage.setItem('theme', mode)
    } catch {
      // storage unavailable, ignore
    }
  }, [mode])

  return (
    <div className="themebar">
      {OPTIONS.map(([value, label]) => (
        <button
          key={value}
          className={'seg' + (mode === value ? ' on' : '')}
          onClick={() => setMode(value)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}