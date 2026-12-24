import { useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { Scene } from './Scene'
import { Panel } from './Panel'
import { chord, type Shortcut } from './model'
import { dispatch, isPanel, read, subscribe, unlock } from './session'
import './styles.css'

document.title = isPanel ? 'Sideband · Пульт записи' : 'Sideband'
function App() {
  const state = useSyncExternalStore(subscribe, read)
  return isPanel ? <Panel {...state} /> : <Scene {...state} />
}
window.addEventListener('pointerdown', unlock)
window.addEventListener('keydown', event => {
  if (event.isComposing || event.defaultPrevented) return
  const target = event.target as HTMLElement | null
  if (target?.closest('[data-hotkey-editor]')) return
  const key = chord(event)
  if (key === 'Alt+Shift+P' && !isPanel) {
    event.preventDefault()
    if (!event.repeat) window.open(location.pathname + '?control', 'sideband-control', 'popup,width=1000,height=850')
    return
  }
  if (target?.closest('input,textarea,select,[contenteditable="true"]') &&
    !(event.ctrlKey || event.altKey || event.metaKey || /^F\d+$/.test(event.key))) return
  const action = Object.entries(read().settings.keys).find(([, binding]) => binding === key)?.[0]
  if (!action) return
  event.preventDefault()
  if (event.repeat) return
  unlock()
  dispatch(action as Shortcut)
})
createRoot(document.getElementById('root')!).render(<App />)
