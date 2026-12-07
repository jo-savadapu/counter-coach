const path = require('path'); const fs = require('fs');
const audio = require('C:/Users/vaish/.claude/plugins/cache/ls-extensions/ls-clad/1.1.0/skills/build-sfx/tools');
const PROJECT_ASSETS_SFX = 'C:/JYOTHI/PROJECTS/Hackthon  Project/Countercoach/Assets/GeneratedSFX';
fs.mkdirSync(PROJECT_ASSETS_SFX, { recursive: true });
const SR = audio.SAMPLE_RATE;
function render() {
  const root = 79 + Math.floor(Math.random() * 3);          // G5..A5, soft high
  const n1 = audio.synth_voices.bell(root, 0.4, 78, 240);    // low velocity = mellow
  const n2 = audio.synth_voices.bell(root - 3, 0.6, 72, 240); // minor third lower
  const LEN = Math.floor(1.0 * SR);
  const dry = new Float32Array(LEN);
  audio.addInto(dry, n1.subarray(0, LEN), 0, 0.6);
  audio.addInto(dry, n2.subarray(0, LEN - Math.floor(0.2 * SR)), Math.floor(0.2 * SR), 0.5);
  // soft decay so the tail settles by ~1.0 s
  for (let i = 0; i < LEN; i++) { const t = i / SR; dry[i] *= Math.exp(-2.2 * t); }
  const wet = audio.mix_bus.applyFx(dry, { hpf: 180, lpf: 7000, reverb: { duration: 0.6, roomSize: 0.3, hfDamping: 0.6, wet: 0.15 } });
  // spatial audio -> mono downmix
  const out = new Float32Array(LEN);
  const L = wet.left || wet, R = wet.right || wet;
  for (let i = 0; i < LEN; i++) out[i] = 0.5 * (L[i] + R[i]);
  audio.removeDC(out);
  audio.fadeIn(out, 0.002); audio.fadeOut(out, 0.12);
  return out;
}
const result = render();
audio.mix_bus.masterChain(result, { normalize: 'peak', peakCeiling: 0.5 });
const file = path.join(PROJECT_ASSETS_SFX, 'TimerChime.wav');
audio.WavBuilder.write(result, file);
let pk = 0; for (const v of result) pk = Math.max(pk, Math.abs(v));
console.log(JSON.stringify({ file, duration_s: +(result.length / SR).toFixed(3), peak_db: +(20 * Math.log10(pk)).toFixed(2) }));
