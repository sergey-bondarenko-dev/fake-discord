import { useState, type ChangeEvent } from 'react'
import { type Action, type Call, type Clip, type Effect, type Person, type Settings, type ScriptMessage, type Shortcut, chord, defaultEffects, effects, phaseNames, shortcuts } from './model'
import { dispatch, editSettings, nextClip } from './session'
import { putFile, removeFile } from './storage'
import { Avatar } from './ui'

const buttons = Object.entries(shortcuts) as [Shortcut, readonly [string, string]][]
export function Panel({ settings, call }: { settings: Settings; call: Call }) {
  const [binding, setBinding] = useState<Shortcut>()
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const { clips } = settings
  const nameOf = (id: string) => clips.find(clip => clip.id === id)?.name ?? '—'
  const editPerson = (side: 'local' | 'remote', patch: Partial<Person>) =>
    editSettings(previous => ({ ...previous, [side]: { ...previous[side], ...patch } }))

  function editMessage(id: string, patch: Partial<ScriptMessage>) {
    editSettings(previous => ({ ...previous, messages: previous.messages.map(item => item.id === id ? { ...item, ...patch } : item) }))
  }
  function moveMessage(index: number, offset: number) {
    editSettings(previous => {
      const messages = [...previous.messages]
      const target = index + offset
      if (!messages[index] || !messages[target]) return previous
      const [message] = messages.splice(index, 1)
      messages.splice(target, 0, message)
      return { ...previous, messages }
    })
  }
  async function upload(event: ChangeEvent<HTMLInputElement>, target: 'local' | 'remote' | 'clips' | Effect) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!files.length) return
    setBusy(true)
    setNotice('')
    try {
      if (target === 'clips') {
        const added: Clip[] = []
        for (const file of files) {
          const id = crypto.randomUUID()
          await putFile(id, file)
          added.push({ id, name: file.name, volume: 1 })
        }
        editSettings(previous => ({ ...previous, clips: [...previous.clips, ...added] }))
      } else {
        const id = crypto.randomUUID()
        await putFile(id, files[0])
        const old = target === 'local' || target === 'remote' ? settings[target].avatar : undefined
        if (target === 'local' || target === 'remote') editPerson(target, { avatar: id })
        else editSettings(previous => ({ ...previous, sounds: { ...previous.sounds, [target]: id } }))
        const obsolete = target === 'local' || target === 'remote' ? old : settings.sounds[target]
        if (obsolete) await removeFile(obsolete)
      }
    } catch { setNotice('Не удалось сохранить файл. Проверьте свободное место и доступ к хранилищу браузера.') }
    finally { setBusy(false) }
  }
  function move(id: string, delta: number) {
    editSettings(previous => {
      const reordered = [...previous.clips]
      const position = reordered.findIndex(item => item.id === id)
      if (position < 0 || !reordered[position + delta]) return previous
      const [item] = reordered.splice(position, 1)
      reordered.splice(position + delta, 0, item)
      return { ...previous, clips: reordered }
    })
  }
  async function remove(id: string, target: 'clips' | 'local' | 'remote' | Effect) {
    try {
      if (target === 'clips') editSettings(previous => ({ ...previous, clips: previous.clips.filter(item => item.id !== id) }))
      else if (target === 'local' || target === 'remote') editPerson(target, { avatar: undefined })
      else editSettings(previous => ({ ...previous, sounds: { ...previous.sounds, [target]: undefined } }))
      await removeFile(id)
    } catch { setNotice('Не удалось удалить файл из хранилища.') }
  }
  const action = (id: Action, label: string, disabled = false, style = '') =>
    <button className={style} onClick={() => dispatch(id)} disabled={disabled}>{label}</button>
  const ringing = call.phase === 'outgoing' || call.phase === 'incoming'
  const inCall = call.phase === 'active'
  const canStart = !ringing && !inCall
  const canPlay = inCall && call.present
  const next = nextClip(settings, call)

  return <main className="panel">
    <header className="panel-header"><div><div className="wordmark"><span>◈</span> sideband</div><h1>Пульт записи</h1></div>
      {action('reset', 'Новый дубль', false, 'quiet')}
    </header>
    {!call.ready && <div className="notice">Откройте основное окно и щёлкните в нём, чтобы браузер разрешил звук. <button onClick={() => {
      if (window.opener && !window.opener.closed) window.opener.focus()
      else window.open(location.pathname, 'sideband-scene')
    }}>К сцене</button></div>}
    {(notice || call.error) && <div className="notice" role="status">{notice || call.error}</div>}
    <div className="panel-grid">
      <section>
        <div className="section-title"><h2>Звонок</h2><span className={inCall ? 'connected' : ''}>{phaseNames[call.phase]}</span></div>
        <div className="button-row">
          {action('outgoing', 'Исходящий', !canStart)}{action('incoming', 'Входящий', !canStart)}
          {action('accept', 'Принять', !ringing, 'primary')}{action('end', 'Завершить', canStart, 'danger')}
        </div>
        <div className="button-row">
          {action('presence', call.present ? 'Отключить собеседника' : 'Подключить собеседника', !inCall)}
          {action('enableMic', 'Разрешить реальный микрофон')}
        </div>
        {call.mic && <p className="muted" role="status">{call.mic}</p>}
      </section>
      <section>
        <h2>Участники</h2>
        <div className="people">
          {(['local', 'remote'] as const).map(side => <div key={side} className="person-edit">
            <div className="person-title"><Avatar person={settings[side]} className={side} status /><strong>{side === 'local' ? 'Вы' : 'Собеседник'}</strong></div>
            <label>Имя<input value={settings[side].name} maxLength={40} onChange={event => editPerson(side, { name: event.target.value })} /></label>
            <label>Статус<select value={settings[side].status} onChange={event => editPerson(side, { status: event.target.value as Person['status'] })}>
              <option value="online">В сети</option><option value="away">Неактивен</option><option value="offline">Не в сети</option>
            </select></label>
            <div className="button-row"><label className="file-button">Аватар<input type="file" accept="image/*" disabled={busy} onChange={event => void upload(event, side)} /></label>
              {settings[side].avatar && <button aria-label="Сбросить аватар" onClick={() => void remove(settings[side].avatar!, side)}>×</button>}
            </div>
            <div className="button-row">{action(side === 'local' ? 'localMic' : 'remoteMic', call[side === 'local' ? 'localMic' : 'remoteMic'] ? 'Микрофон выкл.' : 'Микрофон вкл.', call[side === 'local' ? 'localHead' : 'remoteHead'])}
              {action(side === 'local' ? 'localHead' : 'remoteHead', call[side === 'local' ? 'localHead' : 'remoteHead'] ? 'Наушники выкл.' : 'Наушники вкл.')}</div>
          </div>)}
        </div>
      </section>
      <section className="script">
        <div className="section-title"><h2>Начальная переписка</h2><button className="primary" onClick={() => editSettings(previous => ({
          ...previous, messages: [...previous.messages, { id: crypto.randomUUID(), side: 'remote', time: '', text: '' }],
        }))}>Добавить сообщение</button></div>
        {settings.messages.length === 0 && <p className="muted">Начальных сообщений нет.</p>}
        {settings.messages.map((entry, index) => <div key={entry.id} className="script-message">
          <div className="script-fields">
            <label>Автор<select value={entry.side} onChange={event => editMessage(entry.id, { side: event.target.value as ScriptMessage['side'] })}>
              <option value="local">{settings.local.name || 'Вы'}</option>
              <option value="remote">{settings.remote.name || 'Собеседник'}</option>
            </select></label>
            <label>Время<input type="time" value={entry.time} onChange={event => editMessage(entry.id, { time: event.target.value })} /></label>
            <div className="clip-actions">
              <button title="Поднять сообщение" aria-label="Поднять сообщение" disabled={index === 0} onClick={() => moveMessage(index, -1)}>↑</button>
              <button title="Опустить сообщение" aria-label="Опустить сообщение" disabled={index === settings.messages.length - 1} onClick={() => moveMessage(index, 1)}>↓</button>
              <button title="Удалить сообщение" aria-label="Удалить сообщение" onClick={() => editSettings(previous => ({ ...previous, messages: previous.messages.filter(item => item.id !== entry.id) }))}>×</button>
            </div>
          </div>
          <textarea aria-label="Текст сообщения" placeholder="Текст сообщения" rows={2} value={entry.text} onChange={event => editMessage(entry.id, { text: event.target.value })} />
        </div>)}
      </section>
      <section className="queue">
        <div className="section-title"><h2>Очередь реплик</h2><label className="file-button primary">Добавить аудио<input type="file" accept="audio/*,.wav,.mp3,.ogg,.m4a,.flac,.opus" multiple disabled={busy} onChange={event => void upload(event, 'clips')} /></label></div>
        <div className="now-next"><div><small>Сейчас</small><strong>{nameOf(call.current)}</strong></div><div><small>Следующая</small><strong>{next?.name ?? '—'}</strong></div></div>
        <div className="button-row">
          {action('next', 'Следующая', !canPlay || !next, 'primary')}
          {action('repeat', 'Повторить', !canPlay || !clips.some(clip => clip.id === call.last))}
          {action('stop', 'Остановить', !call.current)}
        </div>
        {clips.length === 0 && <p className="muted">Добавьте заранее записанные реплики.</p>}
        <ol className="clip-list">{clips.map((clip, index) => <li key={clip.id} className={call.current === clip.id ? 'playing' : call.played.includes(clip.id) ? 'played' : ''}>
          <div className="clip-name" title={clip.name}>{clip.name}</div>
          <label className="volume"><input type="range" min="0" max="100" value={Math.round(clip.volume * 100)} aria-label={'Громкость ' + clip.name} onChange={event => {
            const volume = Number(event.target.value) / 100
            editSettings(previous => ({ ...previous, clips: previous.clips.map(item => item.id === clip.id ? { ...item, volume } : item) }))
          }} /><span>{Math.round(clip.volume * 100)}%</span></label>
          <div className="clip-actions"><button title="Выше" disabled={index === 0} onClick={() => move(clip.id, -1)}>↑</button><button title="Ниже" disabled={index === clips.length - 1} onClick={() => move(clip.id, 1)}>↓</button><button title="Удалить реплику" onClick={() => void remove(clip.id, 'clips')}>×</button></div>
        </li>)}</ol>
      </section>
      <section>
        <h2>Звуковые эффекты</h2>
        {Object.entries(effects).map(([key, label]) => {
          const id = key as Effect
          return <div key={id} className="effect-row"><span>{label}{!settings.sounds[id] && defaultEffects[id] && <small className="muted"> · По умолчанию</small>}</span>
            <label className="file-button">{settings.sounds[id] || defaultEffects[id] ? 'Заменить' : 'Загрузить'}<input type="file" accept="audio/*,.wav,.mp3,.ogg,.m4a,.flac,.opus" disabled={busy} onChange={event => void upload(event, id)} /></label>
            {settings.sounds[id] && <button title={defaultEffects[id] ? "Вернуть стандартный эффект" : "Удалить эффект"} onClick={() => void remove(settings.sounds[id]!, id)}>×</button>}
          </div>
        })}
      </section>
      <section>
        <h2>Горячие клавиши</h2>
        {buttons.map(([id, [, label]]) => <div key={id} className="effect-row"><span>{label}</span>
          <button data-hotkey-editor title="Нажмите, затем введите сочетание" onClick={() => setBinding(id)} onBlur={() => setBinding(undefined)} onKeyDown={event => {
            if (binding !== id) return
            event.preventDefault()
            event.stopPropagation()
            if (event.key === 'Escape') { setBinding(undefined); return }
            if (['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) return
            const key = chord(event)
            if (key === 'Alt+Shift+P') {
              setNotice('Это сочетание открывает пульт записи.')
              return
            }
            if (Object.entries(settings.keys).some(([other, value]) => other !== id && value === key)) {
              setNotice('Это сочетание уже назначено другому действию.')
              return
            }
            editSettings(previous => ({ ...previous, keys: { ...previous.keys, [id]: key } }))
            setBinding(undefined)
            setNotice('')
          }}><kbd>{binding === id ? 'Нажмите клавиши…' : settings.keys[id]}</kbd></button>
        </div>)}
      </section>
    </div>
  </main>
}





