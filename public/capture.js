class Capture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buf = new Float32Array(2048)
    this.n = 0
    this.index = 0
    this.sum = 0
    this.count = 0
  }
  process(inputs) {
    const channel = inputs[0]?.[0]
    if (channel)
      for (const value of channel) {
        this.sum += value
        this.count++
        this.index += 16000
        if (this.index >= sampleRate) {
          this.index -= sampleRate
          this.buf[this.n++] = this.sum / this.count
          this.sum = this.count = 0
          if (this.n === 2048) {
            this.port.postMessage(this.buf)
            this.n = 0
          }
        }
      }
    return true
  }
}
registerProcessor('voxa-capture', Capture)
