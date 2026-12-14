/*
 * Purpose: Browser WebAudio capture utility with pause-aware utterance segmentation encoding 16 kHz mono PCM WAV chunks for Faster-Whisper.
 * Current Status: Complete.
 * Updated: 2026-12-14
 */

export function downsampleTo16k(samples, inputRate, targetRate = 16000) {
  if (!samples || samples.length === 0) return new Float32Array(0);
  if (inputRate === targetRate) return samples;
  const ratio = inputRate / targetRate;
  const outLength = Math.max(1, Math.round(samples.length / ratio));
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i += 1) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(samples.length - 1, i0 + 1);
    const frac = pos - i0;
    out[i] = samples[i0] * (1 - frac) + samples[i1] * frac;
  }
  return out;
}

export function encodeWavBlob(samples16k, sampleRate = 16000) {
  const numSamples = samples16k.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples16k[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export function computeRms(samples) {
  if (!samples || samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    sum += samples[i] * samples[i];
  }
  return Math.sqrt(sum / samples.length);
}

export async function startMicRecorder({
  onChunk,
  onLevels,
  pauseMs = 750,
  maxUtteranceMs = 11000,
  speechThreshold = 0.012,
  barCount = 11,
}) {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    throw new Error("Microphone capture is not supported in this browser.");
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error("Web Audio API is unavailable in this browser.");
  }

  const ctx = new AudioCtx();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 64;
  const processor = ctx.createScriptProcessor(4096, 1, 1);

  source.connect(analyser);
  analyser.connect(processor);
  processor.connect(ctx.destination);

  let active = true;
  let paused = false;
  let speaking = false;
  let silenceMs = 0;
  let utteranceMs = 0;
  let preRoll = [];
  let utteranceChunks = [];
  let utteranceSamples = 0;

  const inputRate = ctx.sampleRate || 16000;
  const frameDurationMs = (4096 / inputRate) * 1000;
  const minSpeechSamples = Math.round(inputRate * 0.35);
  const freqData = new Uint8Array(analyser.frequencyBinCount);

  const resetBuffers = () => {
    speaking = false;
    silenceMs = 0;
    utteranceMs = 0;
    utteranceChunks = [];
    utteranceSamples = 0;
  };

  const flushUtterance = () => {
    if (utteranceSamples < minSpeechSamples || utteranceChunks.length === 0) {
      resetBuffers();
      return;
    }
    const merged = new Float32Array(utteranceSamples);
    let pos = 0;
    for (const part of utteranceChunks) {
      merged.set(part, pos);
      pos += part.length;
    }
    resetBuffers();

    if (computeRms(merged) < 0.005) return;
    const pcm16k = downsampleTo16k(merged, inputRate, 16000);
    const wavBlob = encodeWavBlob(pcm16k, 16000);
    onChunk?.(wavBlob);
  };

  processor.onaudioprocess = (event) => {
    if (!active || paused) return;
    const channel = event.inputBuffer.getChannelData(0);
    const copy = new Float32Array(channel.length);
    copy.set(channel);
    const rms = computeRms(copy);

    if (!speaking) {
      // Keep ~300ms pre-roll (max 2 frames) so the first consonant isn't clipped
      preRoll.push(copy);
      if (preRoll.length > 2) preRoll.shift();

      if (rms >= speechThreshold) {
        speaking = true;
        silenceMs = 0;
        utteranceMs = frameDurationMs * preRoll.length;
        utteranceChunks = [...preRoll];
        utteranceSamples = utteranceChunks.reduce((acc, c) => acc + c.length, 0);
        preRoll = [];
      }
      return;
    }

    utteranceChunks.push(copy);
    utteranceSamples += copy.length;
    utteranceMs += frameDurationMs;

    if (rms < speechThreshold) {
      silenceMs += frameDurationMs;
    } else {
      silenceMs = 0;
    }

    // Flush once speaker pauses naturally or reaches max utterance length
    if (silenceMs >= pauseMs || utteranceMs >= maxUtteranceMs) {
      flushUtterance();
    }
  };

  let rafId = null;
  const tickLevels = () => {
    if (!active) return;
    if (paused) {
      onLevels?.(new Array(barCount).fill(0.25));
    } else {
      analyser.getByteFrequencyData(freqData);
      const bars = [];
      const step = Math.max(1, Math.floor(freqData.length / barCount));
      for (let i = 0; i < barCount; i += 1) {
        const v = freqData[Math.min(freqData.length - 1, i * step)] / 255;
        bars.push(Math.max(0.2, Math.min(1, 0.2 + v * 0.9)));
      }
      onLevels?.(bars);
    }
    rafId = window.requestAnimationFrame(tickLevels);
  };
  rafId = window.requestAnimationFrame(tickLevels);

  return {
    pause() {
      paused = true;
      preRoll = [];
      flushUtterance();
    },
    resume() {
      preRoll = [];
      resetBuffers();
      paused = false;
    },
    stop() {
      active = false;
      preRoll = [];
      flushUtterance();
      if (rafId) window.cancelAnimationFrame(rafId);
      try {
        processor.disconnect();
        analyser.disconnect();
        source.disconnect();
      } catch {
        // Ignore teardown disconnect errors
      }
      stream.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});
    },
  };
}
