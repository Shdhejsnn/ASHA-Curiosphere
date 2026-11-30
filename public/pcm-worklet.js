// Audio worklet: passes raw microphone samples (Float32, mono) to the page.
// Loaded by src/lib/recorder.ts. Kept as plain JS because worklets load by URL.
class PcmRecorder extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel && channel.length) this.port.postMessage(channel.slice(0));
    return true;
  }
}
registerProcessor("pcm-recorder", PcmRecorder);
