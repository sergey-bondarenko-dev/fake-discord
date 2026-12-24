import { useEffect, useState } from 'react'
import { type Person } from './model'
import { getFile } from './storage'

const paths: Record<string, string> = {
  call: 'M6 3H3v3c0 8 7 15 15 15h3v-4l-5-2-2 2c-3-1-6-4-7-7l2-2z',
  end: 'M3 16v-4c5-5 13-5 18 0v4h-5v-4M8 12v4H3',
  mic: 'M9 10V5a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 10a7 7 0 0 0 14 0m-7 7v5m-4 0h8',
  head: 'M3 14v-2a9 9 0 0 1 18 0v2M3 14h5v7H5a2 2 0 0 1-2-2zm18 0h-5v7h3a2 2 0 0 0 2-2z',
  video: 'M3 6h12v12H3zm12 4 6-4v12l-6-4',
  screen: 'M2 4h20v13H2zm10 13v4m-5 0h10',
  chat: 'M3 4h18v13H9l-6 4zM7 9h10m-10 4h6',
  plus: 'M12 5v14M5 12h14',
  dots: 'M4 12h1m6 0h1m6 0h1',
  search: 'M15 15l5 5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
  send: 'M3 4l18 8-18 8 3-8zm3 8h15',
  expand: 'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6',
  smile: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0zM8 9h.1m7.9 0h.1M7 14c2 4 8 4 10 0',
}
export function Icon({ name, off = false }: { name: string; off?: boolean }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />{off && <path d="M3 3l18 18" />}
  </svg>
}
export function Avatar({ person, className = '', status = false }: { person: Person; className?: string; status?: boolean }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let disposed = false
    let asset = ''
    setUrl('')
    if (person.avatar) void getFile(person.avatar).then(file => {
      if (!file || disposed) return
      asset = URL.createObjectURL(file)
      setUrl(asset)
    }).catch(() => undefined)
    return () => { disposed = true; if (asset) URL.revokeObjectURL(asset) }
  }, [person.avatar])
  return <span className={'avatar ' + className}>
    {url ? <img src={url} alt="" /> : person.name.trim().slice(0, 1).toUpperCase() || '?'}
    {status && <i className={'status ' + person.status} />}
  </span>
}
