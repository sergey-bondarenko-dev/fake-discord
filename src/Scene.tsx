import { useEffect, useRef, useState, type ReactNode } from 'react'
import { type Call, type Settings, type Person, phaseNames } from './model'
import { audio, dispatch } from './session'
import { Avatar, Icon } from './ui'

function Button({ icon, label, onClick, off, className = '' }: {
  icon: string; label: string; onClick: () => void; off?: boolean; className?: string
}) {
  return <button type="button" className={'icon ' + className} title={label} aria-label={label} onClick={onClick}><Icon name={icon} off={off} /></button>
}

function Participant({ person, side, muted, deaf, connected }: {
  person: Person; side: 'local' | 'remote'; muted: boolean; deaf: boolean; connected: boolean
}) {
  const tile = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!connected || muted || deaf) return
    let until = 0
    const indicator = tile.current
    const timer = setInterval(() => {
      const now = performance.now()
      if (audio.speaking(side)) until = now + 190
      indicator?.classList.toggle('speaking', now < until)
    }, 40)
    return () => { clearInterval(timer); indicator?.classList.remove('speaking') }
  }, [side, connected, muted, deaf])
  return <div ref={tile} className={'tile ' + side}>
    <Avatar person={person} />
    <div className="tile-name">{person.name}</div>
    {(muted || deaf) && <span className="tile-mute"><Icon name={deaf ? 'head' : 'mic'} off /></span>}
  </div>
}

function messageTime(time: number) {
  return new Date(time).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })
}
function CallTime({ start }: { start: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [])
  const seconds = Math.max(0, Math.floor((now - start) / 1000))
  return <time>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</time>
}

export function Scene({ settings, call }: { settings: Settings; call: Call }) {
  const { local, remote } = settings
  const [messages, setMessages] = useState<{ text: string; time: number }[]>([])
  const [draft, setDraft] = useState('')
  const [wide, setWide] = useState(false)
  const [camera, setCamera] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [showProfile, setShowProfile] = useState(false)
  const bottom = useRef<HTMLDivElement>(null)
  const active = call.phase === 'active'
  const outgoing = call.phase === 'outgoing'
  useEffect(() => {
    setMessages([]); setDraft(''); setShowProfile(false)
  }, [call.take])
  useEffect(() => {
    if (!active && !outgoing) { setWide(false); setCamera(false); setSharing(false) }
  }, [active, outgoing])
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'nearest' }) }, [messages, settings.messages.length, call.ended])
  function message(person: Person, time: string, text: ReactNode, side: string) {
    return <article className="message"><Avatar person={person} className={side} /><div><strong>{person.name}</strong> <time>{time}</time><div>{text}</div></div></article>
  }

  return <div className="scene">
    <div className="windowbar"><span className="wordmark"><span>◈</span> sideband</span><span>Личные сообщения</span><span /></div>
    <aside className="rail" aria-label="Серверы">
      <div className="rail-home" title="Личные сообщения"><Icon name="chat" /></div>
      <hr />
      <div className="server violet" title="Ночная смена">✦</div>
      <div className="server amber" title="Кадр">К</div>
      <div className="server teal" title="Голосовой клуб">≈</div>
    </aside>
    <aside className="sidebar">
      <div className="side-top"><Icon name="chat" /> Личные сообщения</div>
      <div className="side-caption">Переписки</div>
      <div className="selected-dm"><Avatar person={remote} className="remote" status /><span>{remote.name}</span>{call.phase === 'incoming' && <Icon name="call" />}</div>
      <div className="side-bottom">
        {active && <div className="connection"><span>●</span><div>Голосовая связь<small>{remote.name} · <CallTime start={call.started} /></small></div><Button icon="end" label="Отключиться" onClick={() => dispatch('end')} /></div>}
        <div className="account">
          <Avatar person={local} className="local" status /><div className="account-name"><strong>{local.name}</strong><small>{local.status === 'online' ? 'В сети' : local.status === 'away' ? 'Неактивен' : 'Не в сети'}</small></div>
          <Button icon="mic" label="Микрофон" off={call.localMic} className={call.localMic ? 'off' : ''} onClick={() => dispatch('localMic')} />
          <Button icon="head" label="Наушники" off={call.localHead} className={call.localHead ? 'off' : ''} onClick={() => dispatch('localHead')} />
        </div>
      </div>
    </aside>
    <main className="conversation">
      <header className="thread">
        <Avatar person={remote} className="remote" status /><strong>{remote.name}</strong>
        <div className="thread-actions">
          <Button icon="call" label="Начать голосовой звонок" onClick={() => dispatch('outgoing')} />
          <Button icon="dots" label="Профиль собеседника" onClick={() => setShowProfile(!showProfile)} />
        </div>
        {showProfile && <div className="profile"><Avatar person={remote} className="remote" status /><strong>{remote.name}</strong></div>}
      </header>
      {(active || outgoing) && <section className={'call-stage' + (wide ? ' wide' : '') + (outgoing ? ' ringing' : '')} aria-label={phaseNames[call.phase]}>
        <div className="call-heading"><Icon name="call" /><span>{phaseNames[call.phase]}</span>{active && <CallTime start={call.started} />}</div>
        <div className="tiles">
          <Participant person={local} side="local" muted={call.localMic} deaf={call.localHead} connected={active} />
          {(call.present || outgoing) && <Participant person={remote} side="remote" muted={call.remoteMic} deaf={call.remoteHead} connected={active && !call.localHead} />}
        </div>
        <div className="call-actions">
          <Button icon="video" label="Камера" off={!camera} className={camera ? 'enabled' : ''} onClick={() => setCamera(!camera)} />
          <Button icon="screen" label="Демонстрация экрана" className={sharing ? 'enabled' : ''} onClick={() => setSharing(!sharing)} />
          <Button icon="mic" label="Микрофон" off={call.localMic} className={call.localMic ? 'off' : ''} onClick={() => dispatch('localMic')} />
          <Button icon="end" label="Завершить звонок" className="hangup" onClick={() => dispatch('end')} />
        </div>
        <Button icon="expand" label={wide ? 'Свернуть звонок' : 'Развернуть звонок'} className="expand" onClick={() => setWide(!wide)} />
      </section>}
      <div className="history">
        <div className="history-inner">
          <div className="intro"><Avatar person={remote} className="remote" /><h1>{remote.name}</h1><p>Здесь начинается ваша переписка.</p></div>
          <div className="date-line"><span>Сегодня</span></div>
          {settings.messages.filter(entry => entry.text.trim()).map(entry => <div key={entry.id}>
            {message(settings[entry.side], entry.time, entry.text, entry.side)}
          </div>)}
          {messages.map((entry, index) => <div key={index}>{message(local, messageTime(entry.time), entry.text, 'local')}</div>)}
          {call.phase === 'ended' && <div className="call-log"><Icon name="call" /> <strong>{call.started ? 'Звонок завершён' : 'Вызов завершён'}</strong><time>{messageTime(call.ended)}</time></div>}
          <div ref={bottom} />
        </div>
      </div>
      <form className="composer" onSubmit={event => {
        event.preventDefault()
        if (!draft.trim()) return
        setMessages([...messages, { text: draft.trim(), time: Date.now() }])
        setDraft('')
      }}>
        <Icon name="chat" />
        <input aria-label="Сообщение" placeholder="Написать сообщение" value={draft} onChange={event => setDraft(event.target.value)} />
        <button className="icon" aria-label="Отправить" type="submit"><Icon name="send" /></button>
      </form>
    </main>
    {call.phase === 'incoming' && <div className="incoming-shade">
      <section className="incoming" role="dialog" aria-modal="true" aria-label="Входящий звонок">
        <Avatar person={remote} className="remote" /><h2>{remote.name}</h2><p>Входящий голосовой звонок</p>
        <div className="call-actions">
          <Button icon="end" label="Отклонить" className="hangup" onClick={() => dispatch('end')} />
          <Button icon="call" label="Принять" className="answer" onClick={() => dispatch('accept')} />
        </div>
      </section>
    </div>}
  </div>
}




