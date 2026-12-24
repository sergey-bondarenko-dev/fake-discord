/// <reference types="vite/client" />
import { getFile } from './storage'
import { SceneAudio } from './audio'
import { type Action, type Effect, type Clip, type Call, type Packet, type Settings, defaultEffects, initialCall, loadSettings, settingsKey } from './model'

export const isPanel = new URLSearchParams(location.search).has('control')
const channel = new BroadcastChannel('sideband-scene')
export const audio = new SceneAudio()
const listeners = new Set<() => void>()
let snapshot = { settings: loadSettings(), call: initialCall }
export const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export const read = () => snapshot
const update = (patch: Partial<typeof snapshot>) => {
  snapshot = { ...snapshot, ...patch }
  listeners.forEach(listener => listener())
}
const send = (packet: Packet) => channel.postMessage(packet)
function callPatch(patch: Partial<Call>) {
  const call = { ...snapshot.call, ...patch }
  update({ call })
  send({ type: 'state', call })
}
function syncVoiceVolume() {
  const { call, settings } = snapshot
  const current = settings.clips.find(clip => clip.id === call.current)
  if (current) audio.voice.level(call.localHead || call.remoteMic || call.remoteHead ? 0 : current.volume)
  else if (!isPanel && call.current) stopVoice()
}
function reloadSettings() {
  update({ settings: loadSettings() })
  syncVoiceVolume()
}
export function editSettings(edit: (settings: Settings) => Settings) {
  localStorage.setItem(settingsKey, JSON.stringify(edit(loadSettings())))
  reloadSettings()
  send({ type: 'settings' })
}

export function unlock() {
  if (!isPanel) void audio.context.resume().then(() => {
    if (!snapshot.call.ready) callPatch({ ready: true })
  }).catch(() => undefined)
}

function stopVoice() {
  audio.voice.stop()
  callPatch({ current: '' })
}
function playEffect(effect: Effect, loop = false) {
  audio.effect.stop()
  const id = snapshot.settings.sounds[effect]
  const bundled = defaultEffects[effect]
  if (!id && !bundled) return
  const load = async () => {
    if (id) return getFile(id)
    const response = await fetch(import.meta.env.BASE_URL + 'sounds/' + bundled + '.mp3')
    if (!response.ok) throw new Error('Файл недоступен')
    return response.blob()
  }
  void audio.effect.play(audio.context, load, 1, loop, () => undefined)
    .catch(() => callPatch({ error: 'Не удалось воспроизвести звуковой эффект.' }))
}
export const nextClip = (settings: Settings, call: Call) => settings.clips.find(clip => clip.id !== call.current && !call.played.includes(clip.id))

function playVoice(clip: Clip) {
  const { call } = snapshot
  callPatch({ current: clip.id, error: '' })
  void audio.voice.play(audio.context, () => getFile(clip.id), call.localHead || call.remoteMic || call.remoteHead ? 0 : clip.volume, false,
    () => callPatch({ current: '' })).then(() => {
      if (snapshot.call.current === clip.id && audio.voice.analyser) {
        const { played } = snapshot.call
        syncVoiceVolume()
        callPatch({ last: clip.id, played: played.includes(clip.id) ? played : [...played, clip.id] })
      }
    }).catch(() => callPatch({ current: '', error: 'Не удалось воспроизвести реплику. Проверьте формат файла.' }))
}

export function dispatch(action: Action) {
  if (isPanel) { send({ type: 'action', action }); return }
  const { call, settings } = snapshot
  if (action === 'enableMic') {
    callPatch({ mic: 'Запрос доступа…' })
    void audio.enableMic().then(() => callPatch({ mic: 'Микрофон подключён' }))
      .catch(() => callPatch({ mic: 'Микрофон недоступен. Проверьте разрешение в основном окне.' }))
    return
  }
  switch (action) {
    case 'outgoing':
    case 'incoming':
      if (call.phase !== 'idle' && call.phase !== 'ended') return
      callPatch({ phase: action, started: 0, ended: 0, present: false, error: '' })
      playEffect(action, true)
      break
    case 'accept':
      if (call.phase !== 'incoming' && call.phase !== 'outgoing') return
      callPatch({ phase: 'active', present: true, started: Date.now() })
      playEffect('join')
      break
    case 'end':
      if (call.phase === 'idle' || call.phase === 'ended') return
      stopVoice()
      callPatch({ phase: 'ended', present: false, ended: Date.now() })
      playEffect('leave')
      break
    case 'presence':
      if (call.phase !== 'active') return
      if (call.present) stopVoice()
      callPatch({ present: !call.present })
      playEffect(call.present ? 'leave' : 'join')
      break
    case 'localMic':
    case 'remoteMic':
      if (call[action === 'localMic' ? 'localHead' : 'remoteHead']) return
      callPatch({ [action]: !call[action] })
      syncVoiceVolume()
      if (call.phase === 'active') playEffect(call[action] ? 'unmute' : 'mute')
      break
    case 'localHead':
    case 'remoteHead': {
      const mic = action === 'localHead' ? 'localMic' : 'remoteMic'
      callPatch({ [action]: !call[action], [mic]: !call[action] || call[mic] })
      syncVoiceVolume()
      break
    }
    case 'stop':
      stopVoice()
      break
    case 'next':
    case 'repeat': {
      if (call.phase !== 'active' || !call.present) return
      const clip = action === 'next' ? nextClip(settings, call) : settings.clips.find(item => item.id === call.last)
      if (clip) playVoice(clip)
      break
    }
    case 'reset':
      audio.voice.stop()
      audio.effect.stop()
      callPatch({ ...initialCall, mic: call.mic, ready: call.ready, take: call.take + 1 })
      break
  }
}

channel.onmessage = (event: MessageEvent<Packet>) => {
  const packet = event.data
  if (packet.type === 'settings') reloadSettings()
  if (packet.type === 'state' && isPanel) update({ call: packet.call })
  if (!isPanel && packet.type === 'action') dispatch(packet.action)
  if (!isPanel && packet.type === 'hello') send({ type: 'state', call: snapshot.call })
}
if (isPanel) send({ type: 'hello' })
else send({ type: 'state', call: snapshot.call })



