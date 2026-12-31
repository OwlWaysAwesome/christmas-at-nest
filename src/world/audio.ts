import { winterSpace } from './spatial';
import type { AudioCueName, AudioModule } from './types';

/**
 * Web Audio winter soundscape with local room tone:
 * - Algorithmic cathedral-winter ConvolverNode reverb tail so bells, wishes, and lullaby bloom in space
 * - Spatialized winter wind hush, cottage hearth & Bonfire Hill crackling fire
 * - Tender felt-piano & celesta holiday lullaby with dynamic Group Warmth harmony pads
 * - Bespoke cinematic cues for Wishing Tree ascension & crown bloom, sky lanterns, holiday bell,
 *   watercolor card rustle, kitten purr, owl hoot, snow/wood/ice footsteps, and cozy cheers.
 */
export function createWinterAudio(): AudioModule {
  let space: ReturnType<typeof winterSpace> | undefined;
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let reverbBus: ConvolverNode | null = null;
  let reverbGain: GainNode | null = null;
  let windGain: GainNode | null = null;
  let fireGain: GainNode | null = null;
  let wishShimmerGain: GainNode | null = null;
  let musicGain: GainNode | null = null;
  let whiteBuf: AudioBuffer | null = null;

  let muted = true;
  let inside = false;
  let musicBoxEnabled = true;
  let bonfireProx = 0;
  let wishProx = 0;
  let bonfireFriends = 0;
  let disposed = false;

  const activeSources: AudioScheduledSourceNode[] = [];
  let crackleTimer: number | null = null;
  let musicTimer: number | null = null;
  let musicStep = 0;

  // Warm nostalgic Lydian/Major-7 winter lullaby progression (Fmaj7 -> Em7 -> Dm9 -> Cmaj9)
  const LULLABY: Array<{ melody: number; chord?: number[] }> = [
    { melody: 659.25, chord: [174.61, 261.63, 329.63, 440.0] }, // E5 over Fmaj7
    { melody: 783.99 }, // G5
    { melody: 880.0 }, // A5
    { melody: 783.99 }, // G5
    { melody: 659.25, chord: [164.81, 246.94, 329.63, 392.0] }, // E5 over Em7
    { melody: 587.33 }, // D5
    { melody: 523.25 }, // C5
    { melody: 0 },
    { melody: 587.33, chord: [146.83, 220.0, 293.66, 329.63] }, // D5 over Dm9
    { melody: 659.25 }, // E5
    { melody: 783.99 }, // G5
    { melody: 659.25 }, // E5
    { melody: 523.25, chord: [130.81, 196.0, 261.63, 293.66] }, // C5 over Cmaj9
    { melody: 392.0 }, // G4
    { melody: 523.25 }, // C5
    { melody: 0 },
  ];

  function createReverbImpulse(audioCtx: AudioContext, seconds = 2.6, decay = 2.5): AudioBuffer {
    const rate = audioCtx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = audioCtx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return buf;
  }

  function createBrownNoiseBuffer(audioCtx: AudioContext, seconds = 4): AudioBuffer {
    const length = Math.floor(audioCtx.sampleRate * seconds);
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.022 * white) / 1.022;
      data[i] = last * 3.2;
    }
    const fadeSamples = Math.min(2048, Math.floor(length * 0.05));
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      data[length - fadeSamples + i] = data[length - fadeSamples + i] * (1 - t) + data[i] * t;
    }
    return buffer;
  }

  function createWhiteNoiseBuffer(audioCtx: AudioContext, seconds = 1): AudioBuffer {
    const length = Math.floor(audioCtx.sampleRate * seconds);
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function applyMix(rampSec = 0.45): void {
    if (!ctx || !masterGain || !windGain || !fireGain || !musicGain || !wishShimmerGain) return;
    const now = ctx.currentTime;
    const targetMaster = muted ? 0.0001 : 0.84;
    const targetWind = inside ? 0.038 : 0.18 * (1 - bonfireProx * 0.35);
    const fireLevel = inside
      ? 0.28
      : 0.022 + bonfireProx * (0.28 + Math.min(bonfireFriends, 5) * 0.04);
    const targetWish = inside ? 0.0001 : wishProx * 0.055;
    const targetMusic = musicBoxEnabled ? 0.11 + Math.min(bonfireFriends, 4) * 0.012 : 0.0001;

    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(targetMaster, now, rampSec * 0.35);

    windGain.gain.cancelScheduledValues(now);
    windGain.gain.setTargetAtTime(targetWind, now, rampSec * 0.5);

    fireGain.gain.cancelScheduledValues(now);
    fireGain.gain.setTargetAtTime(fireLevel, now, rampSec * 0.45);

    wishShimmerGain.gain.cancelScheduledValues(now);
    wishShimmerGain.gain.setTargetAtTime(targetWish, now, rampSec * 0.5);

    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setTargetAtTime(targetMusic, now, rampSec * 0.45);
  }

  function playBellVoice(
    freq: number,
    startTime: number,
    duration: number,
    peak: number,
    destination: AudioNode,
    shimmer = true,
  ) {
    if (!ctx) return;
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peak, startTime + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc1.connect(env).connect(destination);
    osc1.start(startTime);
    osc1.stop(startTime + duration + 0.04);

    if (shimmer) {
      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2.0, startTime);
      const env2 = ctx.createGain();
      env2.gain.setValueAtTime(0.0001, startTime);
      env2.gain.linearRampToValueAtTime(peak * 0.24, startTime + 0.006);
      env2.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.45);
      osc2.connect(env2).connect(destination);
      osc2.start(startTime);
      osc2.stop(startTime + duration * 0.5);
    }
  }

  function scheduleFireCrackle(whiteBuffer: AudioBuffer): void {
    if (disposed || !ctx || !fireGain) return;
    const triggerPop = () => {
      if (disposed || !ctx || !fireGain) return;
      const fireActive = inside || bonfireProx > 0.12;
      if (!muted && ctx.state === 'running' && fireActive) {
        const now = ctx.currentTime;
        const burst = ctx.createBufferSource();
        burst.buffer = whiteBuffer;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1150 + Math.random() * 2600;
        bp.Q.value = 2.6 + Math.random() * 3.0;

        const env = ctx.createGain();
        const peak = (0.09 + Math.random() * 0.16) * (inside ? 1 : 0.4 + bonfireProx * 0.85);
        const dur = 0.014 + Math.random() * 0.028;
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(peak, now + 0.003);
        env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        burst.connect(bp).connect(env).connect(fireGain);
        const offset = Math.random() * Math.max(0.1, whiteBuffer.duration - 0.1);
        burst.start(now, offset, dur + 0.01);
      }
      crackleTimer = window.setTimeout(triggerPop, 110 + Math.random() * 580);
    };
    crackleTimer = window.setTimeout(triggerPop, 240);
  }

  function scheduleMusicBox(): void {
    if (disposed || !ctx || !musicGain || !reverbBus) return;
    const playNext = () => {
      if (disposed || !ctx || !musicGain || !reverbBus) return;
      if (!muted && musicBoxEnabled && ctx.state === 'running') {
        const step = LULLABY[musicStep % LULLABY.length];
        musicStep++;
        const now = ctx.currentTime;
        if (step.melody > 0) {
          if (bonfireFriends >= 2)
            playBellVoice(step.melody * 1.5, now + 0.21, 1.56, 0.135, musicGain, true);
          playBellVoice(step.melody, now, 1.85, 0.36, musicGain, true);
          playBellVoice(step.melody, now, 1.85, 0.22, reverbBus, false);
        }
        if (step.chord) {
          // Soft felt-piano / warm string pad swells richer when friends gather around the bonfire!
          const padAmp = 0.08 + Math.min(bonfireFriends, 4) * 0.025 + wishProx * 0.04;
          for (const hz of step.chord) {
            const osc = ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(hz, now);
            const env = ctx.createGain();
            env.gain.setValueAtTime(0.0001, now);
            env.gain.linearRampToValueAtTime(padAmp, now + 0.55);
            env.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
            osc.connect(env).connect(musicGain);
            osc.start(now);
            osc.stop(now + 3.3);
          }
        }
      }
      musicTimer = window.setTimeout(playNext, 860);
    };
    musicTimer = window.setTimeout(playNext, 520);
  }

  function initGraph(): void {
    if (ctx || disposed) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    masterGain.connect(ctx.destination);

    // Spacious wintry hall reverb bus
    reverbBus = ctx.createConvolver();
    reverbBus.buffer = createReverbImpulse(ctx, 2.8, 2.4);
    reverbGain = ctx.createGain();
    reverbGain.gain.value = 0.42;
    reverbBus.connect(reverbGain).connect(masterGain);

    const brownBuffer = createBrownNoiseBuffer(ctx, 4);
    whiteBuf = createWhiteNoiseBuffer(ctx, 1);

    space = winterSpace(ctx, masterGain, whiteBuf);
    // 1. Soft snowy valley wind
    windGain = ctx.createGain();
    windGain.gain.value = 0.18;
    windGain.connect(masterGain);

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = brownBuffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 310;
    windFilter.Q.value = 0.72;
    const windLfo = ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.08;
    const windLfoDepth = ctx.createGain();
    windLfoDepth.gain.value = 165;
    windLfo.connect(windLfoDepth).connect(windFilter.frequency);
    windSrc.connect(windFilter).connect(windGain);
    windSrc.start();
    windLfo.start();
    activeSources.push(windSrc, windLfo);

    // 2. Hearth & Bonfire Hill warm rumble + crackling embers
    fireGain = ctx.createGain();
    fireGain.gain.value = 0.02;
    fireGain.connect(masterGain);

    const fireSrc = ctx.createBufferSource();
    fireSrc.buffer = brownBuffer;
    fireSrc.loop = true;
    const fireLP = ctx.createBiquadFilter();
    fireLP.type = 'lowpass';
    fireLP.frequency.value = 148;
    const fireLfo = ctx.createOscillator();
    fireLfo.type = 'sine';
    fireLfo.frequency.value = 0.34;
    const fireLfoDepth = ctx.createGain();
    fireLfoDepth.gain.value = 46;
    fireLfo.connect(fireLfoDepth).connect(fireLP.frequency);
    fireSrc.connect(fireLP).connect(fireGain);
    fireSrc.start();
    fireLfo.start();
    activeSources.push(fireSrc, fireLfo);

    scheduleFireCrackle(whiteBuf);

    // 3. Ethereal Wishing Tree crystal hum (fades in softly as you walk into the Wishing Glade)
    wishShimmerGain = ctx.createGain();
    wishShimmerGain.gain.value = 0.0001;
    wishShimmerGain.connect(reverbBus);
    for (const hz of [523.25, 783.99, 987.77]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = hz;
      const g = ctx.createGain();
      g.gain.value = 0.14;
      o.connect(g).connect(wishShimmerGain);
      o.start();
      activeSources.push(o);
    }

    // 4. Tender winter lullaby bus
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.0001;
    musicGain.connect(masterGain);
    scheduleMusicBox();

    applyMix(0.25);
  }

  return {
    listen(p, az, indoor, cafe, company) {
      if (!muted) space?.listen(p, az, indoor, cafe, company);
    },
    crunch(x, z) {
      if (!muted) space?.crunch(x, z);
    },
    firework(pan, strength, launch) {
      if (!ctx || muted || disposed || !whiteBuf || !masterGain || !reverbBus) return;
      const now = ctx.currentTime;
      const stereo = ctx.createStereoPanner();
      stereo.pan.value = pan;
      stereo.connect(masterGain);
      stereo.connect(reverbBus);
      // Filtered air for the lift, a sharp crack and a low rolling echo for the burst.
      const layers = launch
        ? [[0, 420, 3100, 0.86, 0.056]]
        : [[0, 3800, 480, 0.14, 0.16], [0.012, 230, 65, 1.38, 0.86], [0.24, 175, 58, 1.5, 0.36]];
      for (const [delay, from, to, length, level] of layers) {
        const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
        const gain = ctx.createGain(), start = now + delay;
        src.buffer = whiteBuf;
        src.loop = true;
        filter.type = launch ? 'bandpass' : 'lowpass';
        filter.Q.value = launch ? 5 : 0.95;
        filter.frequency.setValueAtTime(from, start);
        filter.frequency.exponentialRampToValueAtTime(to, start + length);
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(level * strength, start + (launch ? 0.35 : 0.008));
        gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
        src.connect(filter).connect(gain).connect(stereo);
        src.start(start, Math.random() * 0.9);
        src.stop(start + length);
      }
    },
    cue(name: AudioCueName) {
      if (!ctx || !masterGain || !reverbBus || muted || disposed) return;
      const now = ctx.currentTime;

      if (name === 'chat' || name === 'doorbell') {
        playBellVoice(name === 'chat' ? 890 : 740, now, 0.52, 0.092, masterGain, true);
        playBellVoice(
          name === 'chat' ? 1310 : 555,
          now + (name === 'chat' ? 0.065 : 0.24),
          0.75,
          0.063,
          masterGain,
          true,
        );
        return;
      }
      if (name === 'bonk' || name === 'creak' || name === 'rush') {
        const osc = ctx.createOscillator(),
          gain = ctx.createGain();
        const bonk = name === 'bonk';
        osc.type = bonk ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(bonk ? 430 : 144, now);
        osc.frequency.exponentialRampToValueAtTime(bonk ? 95 : 224, now + 0.085);
        osc.frequency.exponentialRampToValueAtTime(bonk ? 275 : 105, now + 0.23);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(bonk ? 0.27 : 0.05, now + 0.013);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.33);
        osc.connect(gain).connect(masterGain);
        osc.start(now);
        osc.stop(now + 0.34);
        if (name === 'rush' && whiteBuf) {
          const s = ctx.createBufferSource(),
            filter = ctx.createBiquadFilter();
          filter.frequency.value = 1450;
          s.buffer = whiteBuf;
          s.connect(filter).connect(gain);
          s.start(now, 0, 0.34);
        }
        return;
      }
      if (name === 'robin' || name === 'cup') {
        const bird = name === 'robin';
        for (let i = 0; i < 2; i++) {
          const osc = ctx.createOscillator(),
            gain = ctx.createGain(),
            at = now + (bird ? 0.146 : 0) * i;
          const hz = bird ? 2280 + 590 * i : 1180 * (1 + i * 1.43);
          osc.frequency.setValueAtTime(hz, at);
          if (bird) {
            osc.frequency.linearRampToValueAtTime(hz * 1.37, at + 0.052);
            osc.frequency.exponentialRampToValueAtTime(hz * 0.83, at + 0.123);
          }
          gain.gain.setValueAtTime(0.0001, at);
          gain.gain.exponentialRampToValueAtTime((bird ? 0.014 : 0.039) / (i + 1), at + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.0001, at + (bird ? 0.129 : 0.32));
          osc.connect(gain).connect(masterGain);
          osc.start(at);
          osc.stop(at + 0.34);
        }
        return;
      }
      if (name === 'snowThrow' || name === 'snowLand') {
        if (!whiteBuf) return;
        const throwing = name === 'snowThrow';
        const noise = ctx.createBufferSource(),
          gain = ctx.createGain(),
          filter = ctx.createBiquadFilter();
        noise.buffer = whiteBuf;
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(throwing ? 540 : 1800, now);
        filter.frequency.exponentialRampToValueAtTime(throwing ? 3900 : 170, now + 0.19);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(
          throwing ? 0.095 : 0.23,
          now + (throwing ? 0.085 : 0.008),
        );
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.27);
        noise.connect(filter).connect(gain).connect(masterGain);
        noise.start(now, 0, 0.28);
        return;
      }
      if (name === 'axe' || name === 'timber' || name === 'craft') {
        if (!whiteBuf) return;
        const fall = name === 'timber';
        const count = fall ? 11 : name === 'craft' ? 3 : 2;
        for (let i = 0; i < count; i++) {
          const t = now + (fall ? 0.56 + i * 0.056 : name === 'craft' ? i * 0.145 : i * 0.017);
          const src = ctx.createBufferSource();
          src.buffer = whiteBuf;
          const gain = ctx.createGain();
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.Q.value = fall ? 1.6 : 4;
          filter.frequency.value = fall ? 90 + Math.random() * 700 : i % 2 ? 190 : 1450;
          gain.gain.setValueAtTime(fall ? 0.087 : 0.24, t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + (fall ? 0.32 : 0.13));
          src.connect(filter).connect(gain).connect(masterGain);
          src.start(t, Math.random() * 0.3, 0.35);
          if (!fall || i === 6) {
            const body = ctx.createOscillator(),
              amp = ctx.createGain();
            body.frequency.setValueAtTime((fall ? 114 : 267) + Math.random() * 24, t);
            body.frequency.exponentialRampToValueAtTime(fall ? 34 : 84, t + 0.1);
            amp.gain.setValueAtTime(0.073, t);
            amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
            body.connect(amp).connect(masterGain);
            body.start(t);
            body.stop(t + 0.18);
          }
        }
        return;
      }
      if (name === 'bowshot' || name === 'targetHit' || name === 'pinHit' || name === 'roll') {
        if (!whiteBuf) return;
        const roll = name === 'roll';
        const count = name === 'pinHit' ? 9 : 1;
        for (let i = 0; i < count; i++) {
          const at = now + i * 0.046;
          const noise = ctx.createBufferSource();
          noise.buffer = whiteBuf;
          noise.loop = roll;
          const resonator = ctx.createBiquadFilter();
          resonator.type = 'bandpass';
          resonator.Q.value = roll ? 1 : 5;
          const hz = roll
            ? 128
            : name === 'bowshot'
              ? 3300
              : name === 'targetHit'
                ? 760
                : 470 + Math.random() * 1200;
          const duration = roll ? 1.63 : 0.144;
          resonator.frequency.setValueAtTime(hz, at);
          resonator.frequency.exponentialRampToValueAtTime(hz * (roll ? 1.4 : 0.32), at + duration);
          const volume = ctx.createGain();
          volume.gain.setValueAtTime(roll ? 0.098 : 0.23, at);
          volume.gain.exponentialRampToValueAtTime(0.0001, at + duration);
          noise.connect(resonator).connect(volume).connect(masterGain);
          noise.start(at);
          noise.stop(at + duration);
        }
        return;
      }

      if (name === 'step' || name === 'woodStep' || name === 'iceGlide') {
        if (!whiteBuf) return;
        const src = ctx.createBufferSource();
        src.buffer = whiteBuf;
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        if (name === 'step') {
          space?.crunch();
        } else if (name === 'woodStep') {
          filter.type = 'bandpass';
          filter.frequency.value = 340 + Math.random() * 140;
          filter.Q.value = 2.6;
          gain.gain.setValueAtTime(0.078, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
          src.connect(filter).connect(gain).connect(masterGain);
          src.start(now, Math.random() * 0.5, 0.09);
        } else {
          // Crisp crystalline ice skate glide
          filter.type = 'highpass';
          filter.frequency.value = 2600 + Math.random() * 900;
          gain.gain.setValueAtTime(0.032, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
          src.connect(filter).connect(gain).connect(reverbBus);
          src.start(now, Math.random() * 0.4, 0.3);
        }
        return;
      }

      if (name === 'wishStart') {
        // Ascending crystalline starlight arpeggio as the wish rises around the tree
        const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5, 1567.98];
        notes.forEach((hz, i) => {
          const t = now + i * 0.48;
          playBellVoice(hz, t, 2.2, 0.11, masterGain!, true);
          playBellVoice(hz, t, 2.6, 0.14, reverbBus!, true);
        });
        return;
      }

      if (name === 'wishCrown') {
        // Radiant angelic chord bloom when the wish ignites the Wishing Tree star crown!
        const chord = [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5, 1567.98];
        chord.forEach((hz, i) => {
          playBellVoice(hz, now + i * 0.035, 3.8, 0.095, masterGain!, true);
          playBellVoice(hz, now + i * 0.035, 4.2, 0.15, reverbBus!, true);
        });
        return;
      }

      if (name === 'bell') {
        // Resonant FM brass holiday bell with rich lingering shimmer
        const partials = [
          [523.25, 0.16, 3.4],
          [1046.5, 0.09, 2.5],
          [1567.98, 0.06, 1.9],
          [2093.0, 0.035, 1.3],
        ];
        for (const [hz, amp, dur] of partials) {
          playBellVoice(hz, now, dur, amp, masterGain, false);
          playBellVoice(hz, now, dur * 1.15, amp * 0.9, reverbBus, false);
        }
        return;
      }

      if (name === 'lantern') {
        // Warm paper flame puff + soft ascending flute triad
        if (whiteBuf) {
          const s = ctx.createBufferSource();
          s.buffer = whiteBuf;
          const lp = ctx.createBiquadFilter();
          lp.type = 'bandpass';
          lp.frequency.setValueAtTime(420, now);
          lp.frequency.exponentialRampToValueAtTime(980, now + 0.45);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.06, now + 0.08);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
          s.connect(lp).connect(g).connect(masterGain);
          s.start(now, 0, 0.55);
        }
        [587.33, 739.99, 880.0].forEach((hz, i) => {
          playBellVoice(hz, now + 0.08 + i * 0.11, 1.5, 0.07, reverbBus!, true);
        });
        return;
      }

      if (name === 'card') {
        // Crisp parchment open rustle + warm harp chord
        if (whiteBuf) {
          const s = ctx.createBufferSource();
          s.buffer = whiteBuf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 1800;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.05, now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
          s.connect(bp).connect(g).connect(masterGain);
          s.start(now, 0.1, 0.18);
        }
        [523.25, 659.25, 783.99].forEach((hz, i) =>
          playBellVoice(hz, now + i * 0.07, 1.4, 0.075, reverbBus!, true),
        );
        return;
      }

      if (name === 'pet') {
        // Cozy kitten purr rumble + tiny affectionate chirp
        const purr = ctx.createOscillator();
        purr.type = 'sawtooth';
        purr.frequency.setValueAtTime(28, now);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 180;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.085, now + 0.12);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
        purr.connect(lp).connect(g).connect(masterGain);
        purr.start(now);
        purr.stop(now + 0.75);
        playBellVoice(880, now + 0.06, 0.45, 0.05, reverbBus, false);
        return;
      }

      if (name === 'owl') {
        // Warm wooden double "hoo-hooo"
        for (const [offset, dur, f0, f1] of [
          [0, 0.22, 460, 415],
          [0.28, 0.46, 445, 380],
        ]) {
          const o = ctx.createOscillator();
          o.type = 'sine';
          o.frequency.setValueAtTime(f0, now + offset);
          o.frequency.exponentialRampToValueAtTime(f1, now + offset + dur);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, now + offset);
          g.gain.linearRampToValueAtTime(0.09, now + offset + 0.05);
          g.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
          o.connect(g).connect(reverbBus);
          o.start(now + offset);
          o.stop(now + offset + dur + 0.04);
        }
        return;
      }

      if (name === 'cheer' || name === 'win') {
        [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => {
          playBellVoice(hz, now + i * 0.075, 1.35, 0.085, masterGain!, true);
          playBellVoice(hz, now + i * 0.075, 1.75, 0.09, reverbBus!, false);
        });
        return;
      }

      if (name === 'sit') {
        playBellVoice(392.0, now, 0.55, 0.055, reverbBus, false);
        return;
      }

      // Soft warm jump / wave / gift chimes
      const hz = { gift: 1046.5, jump: 293.66, wave: 659.25 }[name] ?? 523.25;
      const duration = { gift: 0.65, jump: 0.24, wave: 0.36 }[name] ?? 0.35;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(hz, now);
      if (name === 'jump' || name === 'wave') {
        osc.frequency.exponentialRampToValueAtTime(hz * 1.48, now + duration * 0.78);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain).connect(masterGain);
      gain.connect(reverbBus);
      osc.start(now);
      osc.stop(now + duration + 0.03);
    },

    async start() {
      if (disposed) return;
      initGraph();
      if (ctx && ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {
          // wait for user gesture
        }
      }
      applyMix(0.35);
    },

    setMuted(nextMuted: boolean) {
      muted = nextMuted;
      if (!muted && !ctx) initGraph();
      if (!muted && ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      applyMix(0.35);
    },

    isMuted() {
      return muted;
    },

    setInside(nextInside: boolean) {
      if (inside === nextInside) return;
      inside = nextInside;
      applyMix(0.55);
    },

    setMusicBox(enabled: boolean) {
      musicBoxEnabled = enabled;
      if (enabled && !muted && !ctx) initGraph();
      applyMix(0.4);
    },

    setSpatialMix(nextBonfire: number, nextWish: number, nextFriends: number) {
      bonfireProx = Math.max(0, Math.min(1, nextBonfire));
      wishProx = Math.max(0, Math.min(1, nextWish));
      bonfireFriends = Math.max(0, nextFriends);
      applyMix(0.3);
    },

    dispose() {
      disposed = true;
      space?.dispose();
      if (crackleTimer !== null) clearTimeout(crackleTimer);
      if (musicTimer !== null) clearTimeout(musicTimer);
      for (const s of activeSources) {
        try {
          s.stop();
        } catch {
          // ignore
        }
      }
      activeSources.length = 0;
      if (ctx) {
        void ctx.close().catch(() => {});
        ctx = null;
      }
      masterGain =
        reverbBus =
        reverbGain =
        windGain =
        fireGain =
        wishShimmerGain =
        musicGain =
          null;
    },
  };
}
