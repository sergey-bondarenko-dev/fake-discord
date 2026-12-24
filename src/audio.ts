class Player {
  private generation = 0
  private source?: AudioBufferSourceNode
  private gain?: GainNode
  analyser?: AnalyserNode

  stop() {
    this.generation++
    if (this.source) {
      this.source.onended = null
      this.source.stop()
      this.source.disconnect()
    }
    this.gain?.disconnect()
    this.analyser?.disconnect()
    this.source = this.gain = this.analyser = undefined
  }

  level(value: number) {
    if (this.gain) this.gain.gain.value = value
  }

  async play(context: AudioContext, load: () => Promise<Blob | undefined>, volume: number, loop: boolean, ended: () => void) {
    this.stop()
    const generation = this.generation
    try {
      await context.resume()
      const file = await load()
      if (!file) throw new Error('Файл недоступен')
      const buffer = await context.decodeAudioData(await file.arrayBuffer())
      if (this.generation !== generation) return
      const source = context.createBufferSource()
      const gain = context.createGain()
      const analyser = context.createAnalyser()
      analyser.fftSize = 512
      source.buffer = buffer
      source.loop = loop
      gain.gain.value = volume
      source.connect(gain).connect(analyser).connect(context.destination)
      this.source = source
      this.gain = gain
      this.analyser = analyser
      source.onended = () => { this.stop(); ended() }
      source.start()
    } catch (error) {
      if (this.generation === generation) throw error
    }
  }
}

export class SceneAudio {
  private audioContext?: AudioContext
  private stream?: MediaStream
  private micSource?: MediaStreamAudioSourceNode
  private micAnalyser?: AnalyserNode
  private micRequest?: Promise<void>
  private samples = new Float32Array(512)
  voice = new Player()
  effect = new Player()

  get context() { return this.audioContext ??= new AudioContext() }

  enableMic() {
    if (this.stream?.active) return Promise.resolve()
    return this.micRequest ??= this.connectMic().finally(() => { this.micRequest = undefined })
  }

  private async connectMic() {
    const context = this.context
    await context.resume()
    if (!navigator.mediaDevices) throw new Error('Микрофон доступен на localhost')
    this.micSource?.disconnect()
    this.stream?.getTracks().forEach(track => track.stop())
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    this.micAnalyser = context.createAnalyser()
    this.micAnalyser.fftSize = 512
    this.micSource = context.createMediaStreamSource(this.stream)
    this.micSource.connect(this.micAnalyser)
  }

  speaking(participant: 'local' | 'remote') {
    const analyser = participant === 'local' ? this.micAnalyser : this.voice.analyser
    if (!analyser) return false
    analyser.getFloatTimeDomainData(this.samples)
    const power = this.samples.reduce((sum, sample) => sum + sample * sample, 0)
    return Math.sqrt(power / this.samples.length) > 0.014
  }
}

