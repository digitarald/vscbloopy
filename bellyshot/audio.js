// Web Audio API for synthetic playful sounds
class AudioController {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.initialized = false;
  }

  init() {
    if (!this.initialized) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.ctx = new AudioContext();
        this.initialized = true;
      }
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  playTone(freq, type, duration, vol, slideFreq = null) {
    if (!this.ctx || this.muted) return;
    
    // Resume context if suspended
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    const osc = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();
    
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    
    if (slideFreq) {
      osc.frequency.exponentialRampToValueAtTime(slideFreq, this.ctx.currentTime + duration);
    }
    
    gainNode.gain.setValueAtTime(vol, this.ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);
    
    osc.connect(gainNode);
    gainNode.connect(this.ctx.destination);
    
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  playNoise(duration, vol) {
    if (!this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const bufferSize = this.ctx.sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    
    // Bandpass filter for less harsh noise
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1000;
    
    const gainNode = this.ctx.createGain();
    gainNode.gain.setValueAtTime(vol, this.ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);
    
    noise.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.ctx.destination);
    
    noise.start();
  }

  // Sound effects
  sfxPuff() {
    this.playTone(200, 'sine', 0.3, 0.5, 600);
  }

  sfxShoot() {
    this.playTone(150, 'triangle', 0.2, 0.5, 50);
  }

  sfxBounce() {
    this.playTone(400, 'sine', 0.1, 0.3);
  }

  sfxFishBounce() {
    this.playTone(300, 'square', 0.15, 0.4, 150);
  }

  sfxBubblePop(multiplier = 1) {
    const baseFreq = 600 + (multiplier * 100);
    this.playTone(baseFreq, 'sine', 0.2, 0.4, baseFreq * 1.5);
  }

  sfxNearMiss() {
    this.playTone(800, 'sine', 0.1, 0.1);
  }

  sfxGameOver() {
    this.playTone(300, 'sawtooth', 0.5, 0.5, 50);
    setTimeout(() => this.playTone(200, 'sawtooth', 0.8, 0.5, 30), 200);
  }

  sfxStageClear() {
    this.playTone(440, 'sine', 0.1, 0.3);
    setTimeout(() => this.playTone(554, 'sine', 0.1, 0.3), 100);
    setTimeout(() => this.playTone(659, 'sine', 0.3, 0.3, 880), 200);
  }
}

const audio = new AudioController();
