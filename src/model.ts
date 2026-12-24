export const shortcuts = {
  outgoing: ['F2', 'Исходящий звонок'],
  incoming: ['F3', 'Входящий звонок'],
  accept: ['F4', 'Принять звонок'],
  next: ['F5', 'Следующая реплика'],
  repeat: ['F6', 'Повторить реплику'],
  stop: ['F7', 'Остановить реплику'],
  end: ['F8', 'Завершить звонок'],
  remoteMic: ['F9', 'Микрофон собеседника'],
} as const
export type Shortcut = keyof typeof shortcuts
export type Action = Shortcut | 'presence' | 'localMic' | 'localHead' | 'remoteHead' | 'reset' | 'enableMic'
export const effects = {
  outgoing: 'Исходящий звонок', incoming: 'Входящий звонок', join: 'Подключение',
  leave: 'Отключение', mute: 'Выключение микрофона', unmute: 'Включение микрофона',
} as const
export type Effect = keyof typeof effects
export const defaultEffects: Partial<Record<Effect, string>> = {
  outgoing: 'call_calling',
  incoming: 'call_ringing',
  join: 'user_join',
  leave: 'disconnect',
  mute: 'mute',
  unmute: 'unmute',
}
export type Person = { name: string; avatar?: string; status: 'online' | 'away' | 'offline' }
export type Clip = { id: string; name: string; volume: number }
export type ScriptMessage = { id: string; side: 'local' | 'remote'; time: string; text: string }
export type Settings = {
  local: Person; remote: Person; clips: Clip[]
  messages: ScriptMessage[]; sounds: Partial<Record<Effect, string>>; keys: Record<Shortcut, string>
}
const defaults: Settings = {
  local: { name: 'Макс', status: 'online' }, remote: { name: 'Лера', status: 'online' },
  clips: [], sounds: {},
  messages: [
    { id: 'initial-1', side: 'remote', time: '19:42', text: 'Ты на связи?' },
    { id: 'initial-2', side: 'local', time: '19:43', text: 'Да, сейчас могу говорить.' },
    { id: 'initial-3', side: 'remote', time: '19:43', text: 'Отлично, давай созвонимся.' },
  ],
  keys: Object.fromEntries(Object.entries(shortcuts).map(([id, [key]]) => [id, key])) as Settings['keys'],
}
export const settingsKey = 'sideband-settings'
export function loadSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey) ?? '{}')
    return { ...defaults, ...saved, keys: { ...defaults.keys, ...saved.keys } }
  } catch { return defaults }
}
export type Phase = 'idle' | 'outgoing' | 'incoming' | 'active' | 'ended'
export const phaseNames: Record<Phase, string> = {
  idle: 'Нет звонка', outgoing: 'Вызов…', incoming: 'Входящий звонок',
  active: 'Голосовой звонок', ended: 'Звонок завершён',
}
export const initialCall = {
  phase: 'idle' as Phase, present: false, localMic: false, localHead: false,
  remoteMic: false, remoteHead: false, played: [] as string[], current: '',
  last: '', take: 0, started: 0, ended: 0, mic: '', error: '', ready: false,
}
export type Call = typeof initialCall
export type Packet = { type: 'hello' | 'settings' } | { type: 'action'; action: Action } | { type: 'state'; call: Call }
export function chord(event: KeyboardEvent | React.KeyboardEvent) {
  return [event.ctrlKey && 'Ctrl', event.altKey && 'Alt', event.shiftKey && 'Shift',
    event.metaKey && 'Meta', /^Key|^Digit/.test(event.code) ? event.code.replace(/^(Key|Digit)/, '') : event.key]
    .filter(Boolean).join('+')
}




