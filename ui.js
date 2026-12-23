"use strict";
const $ = (id) => document.getElementById(id);

const nativeSources = [
  ["lactoferrin", "Lactoferrin"],
  ["fetuin", "Fetuin"],
  ["epoetin_beta", "Epoetin Beta", "Experimental native MS · 1,422 measured peak maxima"],
  ["epoetin_zeta", "Epoetin Zeta", "Experimental native MS · 683 measured peak maxima"],
  ["groel", "GroEL", "Provided native MS spectrum", true],
  ["HTRA1_wt_trimer-rich", "HTRA1 WT", "Trimer rich · 75.5% trimer (reported mean)", true],
  ["HTRA1_R274Q_monomer-rich", "HTRA1 R274Q", "Monomer rich · 84.0% monomer (reported mean)", true],
];
const sources = {};
for (const [id, name, description = "", profileData = false] of nativeSources) {
  const data = $("data-" + id);
  if (!data) throw Error("Missing embedded spectrum: " + id);
  sources[id] = { name, kind: "native", description, profileData, rows: Voice.parse(data.textContent) };
}

const hormoneSequences = {
  oxytocin: ["Oxytocin", "CYIQNCPLG"],
  vasopressin: ["Vasopressin", "CYFQNCPRG"],
  glucagon: ["Glucagon", "HSQGTFTSDYSKYLDSRRAQDFVQWLMNT"],
};
for (const [id, [name, sequence]] of Object.entries(hormoneSequences)) {
  const { fragments } = computeFragments(sequence);
  sources[id] = {
    name,
    kind: "bup",
    sequence,
    rows: Voice.canonical(fragments.map((f) => [f.mz, f.intensity])),
  };
}
for (const x of Object.values(sources)) x.profile = Voice.descriptor(x.rows);
let selected = { ...sources.lactoferrin, choice: "lactoferrin" },
  score,
  inst,
  audio = null,
  ctx = null,
  buffer = null,
  node = null,
  gain = null,
  offset = 0,
  started = 0,
  playing = false,
  renderBusy = false,
  raf = 0,
  activePeaks = [],
  wave = [],
  hover = null,
  position = 0;
const current = () => selected,
  settings = () => ({ style: $("style-select").value });
const time = (t) =>
  `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, "0")}`;
function report(e) {
  $("error").hidden = !e;
  $("error").textContent = e ? String(e.message || e) : "";
}
function canvas(id) {
  const c = $(id),
    rect = c.getBoundingClientRect(),
    dpr = Math.min(2, window.devicePixelRatio || 1),
    w = Math.max(1, rect.width),
    h = Math.max(1, rect.height);
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  let g = c.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  return { g, w, h, c };
}
const RED = "#f17d74",
  GRID = "#403a35",
  DIM = "#a7a09a",
  INK = "#e9e6e2";
function spectrumLayout(w, h) {
  const p = current().profile.p,
    values = p.map((x) => x.mz);
  let min = Math.min(...values),
    max = Math.max(...values);
  if (max === min) {
    min *= 0.97;
    max *= 1.03;
  }
  const pad = (max - min) * 0.02;
  return {
    p,
    values,
    min: min - pad,
    max: max + pad,
    left: 43,
    right: w - 8,
    top: 11,
    bottom: h - 27,
  };
}
function drawSpectrum() {
  const { g, w, h } = canvas("spectrum"),
    v = spectrumLayout(w, h),
    X = (x) => v.left + ((x - v.min) / (v.max - v.min)) * (v.right - v.left);
  g.font = "10px Arial";
  g.fillStyle = DIM;
  g.textAlign = "right";
  for (const val of [0, 0.5, 1]) {
    const y = v.bottom - val * (v.bottom - v.top);
    g.strokeStyle = GRID;
    g.beginPath();
    g.moveTo(v.left, y + 0.5);
    g.lineTo(v.right, y + 0.5);
    g.stroke();
    g.fillText(Math.round(val * 100) + "%", v.left - 8, y + 3);
  }
  g.textAlign = "center";
  const nt = w < 400 ? 4 : 6;
  for (let i = 0; i < nt; i++) {
    const value = v.min + ((v.max - v.min) * i) / (nt - 1);
    g.fillText(
      value.toLocaleString("en-US", { maximumFractionDigits: 0 }),
      X(value),
      h - 9,
    );
  }
  const active = new Set(activePeaks);
  g.lineWidth = 1;
  for (let i = 0; i < v.p.length; i++) {
    const p = v.p[i],
      x = X(v.values[i]),
      y = v.bottom - p.a * (v.bottom - v.top);
    g.strokeStyle = active.has(p.id)
      ? RED
      : hover === i
        ? "#e1d7d0"
        : "#b0a7a5";
    g.globalAlpha = active.has(p.id) || hover === i ? 1 : 0.6;
    g.beginPath();
    g.moveTo(x, v.bottom);
    g.lineTo(x, Math.min(v.bottom - 1, y));
    g.stroke();
  }
  g.globalAlpha = 1;
  for (const id of active) {
    const p = v.p[id];
    if (!p) continue;
    const x = X(v.values[id]),
      y = v.bottom - p.a * (v.bottom - v.top);
    g.strokeStyle = RED;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, v.bottom);
    g.lineTo(x, Math.min(v.bottom - 6, y));
    g.stroke();
    g.fillStyle = RED;
    g.beginPath();
    g.arc(x, Math.min(v.bottom - 6, y), 3, 0, Math.PI * 2);
    g.fill();
  }
  if (hover !== null && v.p[hover]) {
    const x = X(v.values[hover]);
    g.strokeStyle = INK;
    g.setLineDash([2, 4]);
    g.beginPath();
    g.moveTo(x, v.top);
    g.lineTo(x, v.bottom);
    g.stroke();
    g.setLineDash([]);
  }
}
function drawWave() {
  const { g, w, h } = canvas("waveform");
  const data = wave.length ? wave : [];
  g.strokeStyle = GRID;
  g.beginPath();
  g.moveTo(0, h / 2);
  g.lineTo(w, h / 2);
  g.stroke();
  if (data.length) {
    let peak = Math.max(...data) || 1;
    for (let i = 0; i < data.length; i++) {
      const x = (i / (data.length - 1)) * w,
        a = (data[i] / peak) * (h / 2 - 5);
      g.strokeStyle = x <= position * w ? RED : "#777170";
      g.lineWidth = Math.max(0.6, (w / data.length) * 0.7);
      g.beginPath();
      g.moveTo(x, h / 2 - a);
      g.lineTo(x, h / 2 + a);
      g.stroke();
    }
    g.strokeStyle = RED;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(position * w, 0);
    g.lineTo(position * w, h);
    g.stroke();
  }
}
// The large portrait is a short oscilloscope-style view of the sound.
// Before rendering, show the selected molecule's actual synthesized wavetable.
function drawSoundWaves(t = 0) {
  const { g, w, h } = canvas("sound-waves");
  if (!inst) return;
  const cy = h * 0.5;
  const left = w * 0.055, right = w * 0.945;
  const count = Math.max(240, Math.min(750, Math.round(w * 1.5)));
  const table = inst.tables[1];
  const live = Boolean(audio);
  const sr = live ? audio.sampleRate : 44100;
  const span = Math.round(sr * 0.022);
  let end = live ? Math.min(audio.l.length - 1, Math.max(0, Math.round(t * sr))) : 0;
  // Stabilize sustained notes by aligning the displayed window to a nearby zero crossing.
  if (live && end > span) {
    const floor = Math.max(span, end - Math.round(sr * 0.012));
    const sample = i => (audio.l[i] + audio.r[i]) * 0.5;
    for (let i = end; i > floor; i--) {
      if (sample(i - 1) <= 0 && sample(i) > 0) { end = i; break; }
    }
  }
  const previewPeak = live ? 1 : Math.max(1e-8, ...table.map(Math.abs));
  // Visual gain only; audio and WAV export are not altered.
  const amplitude = h * 0.40;
  const lines = [
    { shift: 0.003, color: "rgba(237,107,102,0.25)", width: 1.0, mix: 0.1 },
    { shift: 0.0015, color: "rgba(242,142,134,0.42)", width: 1.15, mix: 0.9 },
    { shift: 0, color: "rgba(255,195,181,0.88)", width: 1.45, mix: 0.5 },
  ];
  for (const layer of lines) {
    const delay = Math.round(layer.shift * sr);
    g.beginPath();
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      let value;
      if (live) {
        const index = end - span - delay + Math.round(u * span);
        value = index >= 0 && index < audio.l.length
          ? audio.l[index] * layer.mix + audio.r[index] * (1 - layer.mix)
          : 0;
        value = Math.tanh(value * 3.5);
      } else {
        const p = ((u * 2.4 - layer.shift * 70 + 4) % 1) * table.length;
        const k = Math.floor(p), f = p - k;
        value = (table[k] * (1-f) + table[(k+1)%table.length] * f) / previewPeak * 0.68;
      }
      // A soft edge treatment leaves the canvas boundary invisible.
      const taper = Math.pow(Math.sin(Math.PI * u), 0.62);
      const x = left + u * (right - left);
      const y = cy - amplitude * value * taper;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.lineJoin = "round";
    g.lineCap = "round";
    g.strokeStyle = layer.color;
    g.lineWidth = layer.width;
    g.stroke();
  }
}
function redraw() {
  drawSpectrum();
  drawWave();
  drawSoundWaves(playing ? playbackTime() : offset);
}
function refresh() {
  report(null);
  const s = current();
  score = Voice.score(s.profile, settings(), s.kind);
  inst = Voice.instrument(s.profile);
  $("current-title").textContent = s.name;
  $("source-type").textContent =
    s.kind === "native" ? "Native MS" : "Peptide MS/MS · simulated";
  $("peak-count").textContent =
    s.profile.p.length.toLocaleString("en-US") + (s.profileData ? " positive points" : " peaks");
  $("source-select").value = s.choice;
  $("peptide-input").hidden = s.choice !== "peptide";
  if (s.kind === "bup") $("sequence").value = s.sequence;
  $("reupload").hidden = s.choice !== "upload";
  $("source-note").textContent =
    s.kind === "bup" ? s.sequence + " · linear fragment model" : (s.description || "");
  $("piece-meta").textContent =
    `${Voice.NOTES[score.root]} ${Voice.scaleLabels[score.mode].toLowerCase()}  ·  ${score.bpm} BPM`;
  $("total-time").textContent = time(score.duration);
  $("plot-inspect").textContent = "Hover to see the fixed pitch of a peak.";
  redraw();
}
function clearSource() {
  if (node) {
    node.onended = null;
    try {
      node.stop();
    } catch {}
    node.disconnect();
    node = null;
  }
}
function setTransport(state) {
  $("play-label").textContent = state === "playing" ? "Pause" : "Listen";
  $("play-icon").textContent = state === "playing" ? "Ⅱ" : "▶";
  $("play").setAttribute(
    "aria-label",
    state === "playing" ? "Pause composition" : "Play composition",
  );
  $("status").textContent =
    state === "playing"
      ? "Playing"
      : state === "paused"
        ? "Paused"
        : state === "done"
          ? "Finished"
          : "Ready";
}
function invalidate() {
  clearSource();
  playing = false;
  cancelAnimationFrame(raf);
  raf = 0;
  offset = 0;
  position = 0;
  activePeaks = [];
  audio = null;
  buffer = null;
  wave = [];
  $("download").disabled = true;
  $("seek").disabled = true;
  $("seek").value = 0;
  $("now-note").textContent = "—";
  $("now-data").textContent = "";
  $("current-time").textContent = "0:00";
  setTransport("idle");
  refresh();
}
function setData(data, choice) {
  selected = {
    ...data,
    choice,
    profile: data.profile || Voice.descriptor(data.rows),
  };
  hover = null;
  invalidate();
}
function peptide() {
  try {
    const { sequence, fragments } = computeFragments($("sequence").value);
    setData(
      {
        name: sequence,
        kind: "bup",
        sequence,
        rows: Voice.canonical(fragments.map((f) => [f.mz, f.intensity])),
      },
      "peptide",
    );
  } catch (e) {
    report(e);
    $("source-select").value = current().choice;
  }
}
$("source-select").onchange = () => {
  const v = $("source-select").value;
  if (v === "upload") {
    $("file-input").value = "";
    $("file-input").click();
    $("source-select").value = current().choice;
  } else if (v === "peptide") {
    peptide();
  } else setData(sources[v], v);
};
$("reupload").onclick = () => {
  $("file-input").value = "";
  $("file-input").click();
};
$("file-input").onchange = async () => {
  const f = $("file-input").files[0];
  if (!f) return;
  try {
    const rows = Voice.parse(await f.text());
    setData(
      { name: f.name.replace(/\.[^.]+$/, ""), kind: "native", rows },
      "upload",
    );
  } catch (e) {
    report(e);
    $("source-select").value = current().choice;
  }
};
$("apply-peptide").onclick = peptide;
$("sequence").onkeydown = (e) => {
  if (e.key === "Enter") peptide();
};
$("style-select").onchange = invalidate;
$("spectrum").onpointermove = (e) => {
  const r = $("spectrum").getBoundingClientRect(),
    v = spectrumLayout(r.width, r.height);
  const x =
    v.min +
    ((e.clientX - r.left - v.left) / (v.right - v.left)) * (v.max - v.min);
  let best = 0;
  for (let i = 1; i < v.values.length; i++)
    if (Math.abs(v.values[i] - x) < Math.abs(v.values[best] - x)) best = i;
  hover = best;
  const p = v.p[best];
  $("plot-inspect").textContent =
    `m/z ${p.mz.toFixed(3)} · ${(p.a * 100).toFixed(1)}% · ${(p.f / 1000).toFixed(2)} kHz · ${Voice.note(score.peaks[p.id].midi)}`;
  drawSpectrum();
};
$("spectrum").onpointerleave = () => {
  hover = null;
  $("plot-inspect").textContent = "Hover to see the fixed pitch of a peak.";
  drawSpectrum();
};
function updateVolume() {
  if (gain && ctx)
    gain.gain.setTargetAtTime(
      Number($("volume").value) / 100,
      ctx.currentTime,
      0.02,
    );
}
$("volume").oninput = updateVolume;
function playbackTime() {
  return playing
    ? Math.min(audio.duration, offset + ctx.currentTime - started)
    : offset;
}
function updateView(t) {
  if (!audio) return;
  const oldPeaks = activePeaks.join(",");
  position = Math.max(0, Math.min(1, t / audio.duration));
  $("seek").value = Math.round(position * 1000);
  $("current-time").textContent = time(t);
  $("total-time").textContent = time(audio.duration);
  const live = score.events.filter(
    (e) => e.role === "lead" && t >= e.start && t < e.end,
  );
  activePeaks = live.map((e) => e.peak);
  $("now-note").textContent = live.length
    ? live.map((e) => Voice.note(e.midi)).join(" + ")
    : "—";
  $("now-data").textContent = activePeaks.length
    ? activePeaks.map((i) => "m/z " + score.peaks[i].mz.toFixed(2)).join(" · ")
    : "";
  drawWave();
  if (oldPeaks !== activePeaks.join(",")) drawSpectrum();
  drawSoundWaves(t);
}
function frame() {
  if (!playing) return;
  updateView(playbackTime());
  raf = requestAnimationFrame(frame);
}
function done() {
  playing = false;
  node = null;
  cancelAnimationFrame(raf);
  offset = audio.duration;
  updateView(offset);
  setTransport("done");
}
function startAt(t) {
  clearSource();
  offset = Math.min(t, Math.max(0, audio.duration - 0.0001));
  node = ctx.createBufferSource();
  node.buffer = buffer;
  node.connect(gain);
  node.onended = done;
  started = ctx.currentTime;
  node.start(0, offset);
  playing = true;
  setTransport("playing");
  cancelAnimationFrame(raf);
  frame();
}
function pause() {
  offset = playbackTime();
  clearSource();
  playing = false;
  cancelAnimationFrame(raf);
  setTransport("paused");
  updateView(offset);
}
function lock(b) {
  renderBusy = b;
  for (const id of [
    "play",
    "source-select",
    "style-select",
    "apply-peptide",
    "reupload",
  ])
    $(id).disabled = b;
}
async function play() {
  if (renderBusy) return;
  report(null);
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw Error("Web Audio is not supported in this browser.");
    if (!ctx) {
      ctx = new AC();
      gain = ctx.createGain();
      gain.connect(ctx.destination);
      updateVolume();
    }
    await ctx.resume();
    if (audio) {
      if (playing) {
        pause();
        return;
      }
      startAt(offset >= audio.duration - 0.02 ? 0 : offset);
      return;
    }
    lock(true);
    $("status").textContent = "Creating sound…";
    await new Promise((r) => setTimeout(r, 45));
    audio = Voice.render(inst, score);
    wave = Voice.envelope(audio);
    buffer = ctx.createBuffer(2, audio.l.length, audio.sampleRate);
    buffer.copyToChannel(audio.l, 0);
    buffer.copyToChannel(audio.r, 1);
    $("seek").disabled = false;
    $("download").disabled = false;
    startAt(0);
  } catch (e) {
    report(e);
    $("status").textContent = "Unable to play";
    audio = null;
    buffer = null;
  } finally {
    lock(false);
  }
}
$("play").onclick = play;
$("seek").oninput = () => {
  if (!audio) return;
  const t = (Number($("seek").value) / 1000) * audio.duration;
  if (playing) startAt(Math.min(t, audio.duration - 0.0001));
  else {
    offset = t;
    updateView(t);
  }
};
$("download").onclick = () => {
  if (!audio) return;
  const n = audio.l.length,
    ab = new ArrayBuffer(44 + n * 4),
    d = new DataView(ab);
  const str = (i, s) => {
    for (let j = 0; j < s.length; j++) d.setUint8(i + j, s.charCodeAt(j));
  };
  str(0, "RIFF");
  d.setUint32(4, 36 + n * 4, true);
  str(8, "WAVE");
  str(12, "fmt ");
  d.setUint32(16, 16, true);
  d.setUint16(20, 1, true);
  d.setUint16(22, 2, true);
  d.setUint32(24, audio.sampleRate, true);
  d.setUint32(28, audio.sampleRate * 4, true);
  d.setUint16(32, 4, true);
  d.setUint16(34, 16, true);
  str(36, "data");
  d.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) {
    d.setInt16(44 + 4 * i, Math.round(audio.l[i] * 32767), true);
    d.setInt16(46 + 4 * i, Math.round(audio.r[i] * 32767), true);
  }
  const url = URL.createObjectURL(new Blob([ab], { type: "audio/wav" }));
  const a = document.createElement("a");
  a.href = url;
  a.download =
    current().name.replace(/[^\w-]/g, "_") + "_" + score.style + ".wav";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};
$("method-open").onclick = () => {
  $("method").open = true;
  $("method").scrollIntoView({ behavior: "smooth" });
};
window.addEventListener("resize", () => redraw());
refresh();
