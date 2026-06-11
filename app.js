const pitchClasses = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const notes = buildNoteRows(36, 84);
const drumRows = [
  ["Crash", 49, "crash"],
  ["Ride", 51, "ride"],
  ["Open Hat", 46, "openHat"],
  ["Closed Hat", 42, "closedHat"],
  ["High Tom", 50, "tomHigh"],
  ["Mid Tom", 47, "tomMid"],
  ["Low Tom", 45, "tomLow"],
  ["Clap", 39, "clap"],
  ["Rim", 37, "rim"],
  ["Snare", 38, "snare"],
  ["Kick", 36, "kick"],
];

const instruments = {
  piano: { label: "Piano", wave: "triangle", attack: 0.008, release: 0.18, octave: 0, program: 0 },
  bass: { label: "Bass", wave: "sawtooth", attack: 0.01, release: 0.12, octave: -12, program: 33 },
  strings: { label: "Strings", wave: "sine", attack: 0.08, release: 0.5, octave: 0, program: 48 },
  lead: { label: "Lead", wave: "square", attack: 0.006, release: 0.12, octave: 12, program: 80 },
  organ: { label: "Organ", wave: "triangle", attack: 0.02, release: 0.22, octave: 0, program: 19 },
  drums: { label: "Drums", type: "drum", program: null },
};

const trackColors = ["#28c48d", "#e6b443", "#7aa2ff", "#e76f7d", "#44c2d6", "#b891ff"];

const state = {
  name: "Untitled Song",
  tempo: 110,
  length: 16,
  gate: 0.95,
  volume: 72,
  tracks: [
    { name: "Piano", instrument: "piano", color: trackColors[0], notes: new Set(["0:7", "4:5", "8:3", "12:5"]) },
    { name: "Bass", instrument: "bass", color: trackColors[1], notes: new Set(["0:14", "4:12", "8:10", "12:12"]) },
    { name: "Strings", instrument: "strings", color: trackColors[2], notes: new Set(["0:7", "8:5"]) },
    { name: "Drums", instrument: "drums", color: trackColors[3], notes: new Set(["0:10", "4:9", "8:10", "12:9", "2:2", "6:2", "10:2", "14:2"]) },
  ],
};

let activeTrack = 0;
let audioContext = null;
let timerId = null;
let playingStep = -1;
let nextStepTime = 0;
let currentStep = 0;

const trackList = document.querySelector("#trackList");
const pianoRoll = document.querySelector("#pianoRoll");
const pianoRollViewport = document.querySelector("#pianoRollViewport");
const noteLabels = document.querySelector("#noteLabels");
const noteLabelsViewport = document.querySelector("#noteLabelsViewport");
const timeline = document.querySelector("#timeline");
const timelineViewport = document.querySelector("#timelineViewport");
const tempoInput = document.querySelector("#tempoInput");
const lengthInput = document.querySelector("#lengthInput");
const gateSelect = document.querySelector("#gateSelect");
const volumeInput = document.querySelector("#volumeInput");
const statusText = document.querySelector("#statusText");
const engineText = document.querySelector("#engineText");

document.querySelector("#playButton").addEventListener("click", startPlayback);
document.querySelector("#stopButton").addEventListener("click", stopPlayback);
document.querySelector("#clearButton").addEventListener("click", clearActiveTrack);
document.querySelector("#saveButton").addEventListener("click", saveProject);
document.querySelector("#openButton").addEventListener("click", openProject);
document.querySelector("#exportButton").addEventListener("click", exportMidi);
document.querySelector("#addTrackButton").addEventListener("click", addTrack);
pianoRollViewport.addEventListener("scroll", syncEditorScroll);

tempoInput.addEventListener("change", syncControlsToState);
gateSelect.addEventListener("change", syncControlsToState);
volumeInput.addEventListener("input", syncControlsToState);
lengthInput.addEventListener("change", () => {
  syncControlsToState();
  renderAll();
});

function syncControlsToState() {
  state.tempo = Number(tempoInput.value);
  state.length = clampNumber(Number(lengthInput.value), 4, 512, 16);
  lengthInput.value = String(state.length);
  state.gate = Number(gateSelect.value);
  state.volume = Number(volumeInput.value);
}

function syncStateToControls() {
  tempoInput.value = String(state.tempo);
  lengthInput.value = String(state.length);
  gateSelect.value = String(state.gate);
  volumeInput.value = String(state.volume);
}

function clampNumber(value, min, max, fallback) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function getStepCount() {
  return state.length;
}

function secondsPerStep() {
  return 60 / state.tempo / 4;
}

function midiToFrequency(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function buildNoteRows(lowMidi, highMidi) {
  const rows = [];
  for (let midi = highMidi; midi >= lowMidi; midi -= 1) {
    const octave = Math.floor(midi / 12) - 1;
    rows.push([`${pitchClasses[midi % 12]}${octave}`, midi]);
  }
  return rows;
}

function rowsForTrack(track = state.tracks[activeTrack]) {
  return instruments[track.instrument]?.type === "drum" ? drumRows : notes;
}

function ensureAudio() {
  if (!audioContext) {
    audioContext = new AudioContext();
  }
  return audioContext;
}

function renderAll() {
  renderTracks();
  renderTimeline();
  renderNoteLabels();
  renderPianoRoll();
  engineText.textContent = window.miniDaw ? "Electron desktop app" : "Browser preview";
}

function renderTracks() {
  trackList.innerHTML = "";

  state.tracks.forEach((track, index) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = `track ${index === activeTrack ? "active" : ""}`;
    card.addEventListener("click", () => {
      activeTrack = index;
      renderAll();
    });

    const header = document.createElement("div");
    header.className = "trackHeader";

    const name = document.createElement("span");
    name.className = "trackName";
    name.textContent = track.name;

    const actions = document.createElement("div");
    actions.className = "trackActions";

    const swatch = document.createElement("span");
    swatch.className = "trackColor";
    swatch.style.background = track.color;

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "removeTrackButton";
    removeButton.title = `Remove ${track.name}`;
    removeButton.setAttribute("aria-label", `Remove ${track.name}`);
    removeButton.textContent = "x";
    removeButton.disabled = state.tracks.length <= 1;
    removeButton.addEventListener("click", (event) => {
      event.stopPropagation();
      removeTrack(index);
    });

    actions.append(swatch, removeButton);

    const select = document.createElement("select");
    select.setAttribute("aria-label", `${track.name} instrument`);
    Object.entries(instruments).forEach(([value, instrument]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = instrument.label;
      option.selected = track.instrument === value;
      select.appendChild(option);
    });
    select.addEventListener("click", (event) => event.stopPropagation());
    select.addEventListener("change", (event) => {
      track.instrument = event.target.value;
      statusText.textContent = `${track.name} changed to ${instruments[track.instrument].label}.`;
    });

    header.append(name, actions);
    card.append(header, select);
    trackList.appendChild(card);
  });
}

function removeTrack(index) {
  if (state.tracks.length <= 1) {
    statusText.textContent = "At least one track is required.";
    return;
  }

  const [removedTrack] = state.tracks.splice(index, 1);
  if (activeTrack >= state.tracks.length) {
    activeTrack = state.tracks.length - 1;
  } else if (index < activeTrack) {
    activeTrack -= 1;
  }
  renderAll();
  statusText.textContent = `${removedTrack.name} removed.`;
}

function renderTimeline() {
  timeline.innerHTML = "";
  timeline.style.gridTemplateColumns = `repeat(${getStepCount()}, var(--cell))`;
  timeline.style.width = `calc(${getStepCount()} * var(--cell))`;

  for (let step = 0; step < getStepCount(); step += 1) {
    const label = document.createElement("div");
    label.className = `stepLabel ${step === playingStep ? "playing" : ""}`;
    label.textContent = step % 4 === 0 ? String(step + 1) : "";
    timeline.appendChild(label);
  }
}

function renderNoteLabels() {
  noteLabels.innerHTML = "";

  rowsForTrack().forEach(([name]) => {
    const label = document.createElement("div");
    label.className = "noteLabel";
    label.textContent = name;
    noteLabels.appendChild(label);
  });
}

function renderPianoRoll() {
  const activeNotes = state.tracks[activeTrack].notes;
  const rows = rowsForTrack();
  pianoRoll.innerHTML = "";

  rows.forEach(([, midi], rowIndex) => {
    const row = document.createElement("div");
    row.className = "row";
    row.style.gridTemplateColumns = `repeat(${getStepCount()}, var(--cell))`;

    for (let step = 0; step < getStepCount(); step += 1) {
      const key = `${step}:${rowIndex}`;
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = [
        "cell",
        step % 4 === 0 ? "beat" : "",
        activeNotes.has(key) ? "active" : "",
        step === playingStep ? "playing" : "",
      ].join(" ");
      cell.title = `${rows[rowIndex][0]} step ${step + 1}`;
      cell.dataset.midi = String(midi);
      cell.addEventListener("click", () => toggleNote(step, rowIndex));
      row.appendChild(cell);
    }

    pianoRoll.appendChild(row);
  });
  syncEditorScroll();
}

function syncEditorScroll() {
  timelineViewport.scrollLeft = pianoRollViewport.scrollLeft;
  noteLabelsViewport.scrollTop = pianoRollViewport.scrollTop;
}

function toggleNote(step, rowIndex) {
  const key = `${step}:${rowIndex}`;
  const track = state.tracks[activeTrack];

  if (track.notes.has(key)) {
    track.notes.delete(key);
  } else {
    track.notes.add(key);
    playRow(rowIndex, track.instrument, 0.16, 0.75);
  }

  renderPianoRoll();
}

function playRow(rowIndex, instrumentName, duration, velocity = 1) {
  const instrument = instruments[instrumentName];
  if (instrument?.type === "drum") {
    playDrum(rowIndex, velocity);
    return;
  }
  playNote(notes[rowIndex][1], instrumentName, duration, velocity);
}

function playNote(midi, instrumentName, duration, velocity = 1) {
  const ctx = ensureAudio();
  const instrument = instruments[instrumentName];
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  const now = ctx.currentTime;
  const noteMidi = midi + instrument.octave;
  const volume = state.volume / 100;

  oscillator.type = instrument.wave;
  oscillator.frequency.setValueAtTime(midiToFrequency(noteMidi), now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, 0.22 * volume * velocity), now + instrument.attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration + instrument.release);

  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start(now);
  oscillator.stop(now + duration + instrument.release + 0.03);
}

function playDrum(rowIndex, velocity = 1) {
  const row = drumRows[rowIndex];
  if (!row) return;

  const ctx = ensureAudio();
  const [, , drumType] = row;
  const now = ctx.currentTime;
  const volume = state.volume / 100 * velocity;

  if (drumType === "kick") {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(145, now);
    oscillator.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    gain.gain.setValueAtTime(0.42 * volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.2);
    return;
  }

  const bufferSize = ctx.sampleRate * 0.5;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }

  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.buffer = buffer;

  const settings = drumSettings(drumType);
  filter.type = settings.filterType;
  filter.frequency.setValueAtTime(settings.frequency, now);
  filter.Q.setValueAtTime(settings.q, now);
  gain.gain.setValueAtTime(settings.gain * volume, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + settings.decay);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(now);
  source.stop(now + settings.decay + 0.03);
}

function drumSettings(type) {
  const settings = {
    snare: { filterType: "bandpass", frequency: 1600, q: 0.8, gain: 0.34, decay: 0.18 },
    clap: { filterType: "bandpass", frequency: 1800, q: 0.7, gain: 0.28, decay: 0.16 },
    rim: { filterType: "highpass", frequency: 1400, q: 0.8, gain: 0.2, decay: 0.08 },
    closedHat: { filterType: "highpass", frequency: 7000, q: 0.7, gain: 0.18, decay: 0.06 },
    openHat: { filterType: "highpass", frequency: 6500, q: 0.6, gain: 0.16, decay: 0.28 },
    crash: { filterType: "highpass", frequency: 4800, q: 0.5, gain: 0.24, decay: 0.48 },
    ride: { filterType: "highpass", frequency: 5200, q: 0.8, gain: 0.14, decay: 0.34 },
    tomHigh: { filterType: "bandpass", frequency: 420, q: 1.2, gain: 0.28, decay: 0.18 },
    tomMid: { filterType: "bandpass", frequency: 310, q: 1.2, gain: 0.3, decay: 0.2 },
    tomLow: { filterType: "bandpass", frequency: 220, q: 1.2, gain: 0.32, decay: 0.22 },
  };
  return settings[type] || settings.snare;
}

function startPlayback() {
  ensureAudio();
  stopPlayback(false);
  currentStep = 0;
  nextStepTime = audioContext.currentTime;
  statusText.textContent = "Playing.";
  timerId = window.setInterval(scheduleLoop, 25);
}

function stopPlayback(resetStatus = true) {
  if (timerId) {
    window.clearInterval(timerId);
    timerId = null;
  }
  playingStep = -1;
  renderTimeline();
  renderPianoRoll();
  if (resetStatus) {
    statusText.textContent = "Stopped.";
  }
}

function scheduleLoop() {
  const lookAhead = 0.12;
  const stepDuration = secondsPerStep();

  while (nextStepTime < audioContext.currentTime + lookAhead) {
    scheduleStep(currentStep, nextStepTime, stepDuration);
    currentStep = (currentStep + 1) % getStepCount();
    nextStepTime += stepDuration;
  }
}

function scheduleStep(step, time, stepDuration) {
  window.setTimeout(() => {
    playingStep = step;
    renderTimeline();
    renderPianoRoll();
  }, Math.max(0, (time - audioContext.currentTime) * 1000));

  state.tracks.forEach((track) => {
    track.notes.forEach((key) => {
      const [noteStep, rowIndex] = key.split(":").map(Number);
      if (noteStep !== step) return;
      const rows = rowsForTrack(track);
      const delay = Math.max(0, time - audioContext.currentTime);
      window.setTimeout(() => {
        if (rowIndex < rows.length) {
          playRow(rowIndex, track.instrument, stepDuration * state.gate, 0.9);
        }
      }, delay * 1000);
    });
  });
}

function addTrack() {
  const index = state.tracks.length;
  state.tracks.push({
    name: `Track ${index + 1}`,
    instrument: "piano",
    color: trackColors[index % trackColors.length],
    notes: new Set(),
  });
  activeTrack = state.tracks.length - 1;
  renderAll();
  statusText.textContent = "Added a new track.";
}

function clearActiveTrack() {
  state.tracks[activeTrack].notes.clear();
  renderPianoRoll();
  statusText.textContent = `${state.tracks[activeTrack].name} cleared.`;
}

async function saveProject() {
  const payload = serializeProject();
  if (window.miniDaw?.saveProject) {
    const result = await window.miniDaw.saveProject(payload);
    if (!result.canceled) {
      statusText.textContent = `Project saved: ${result.filePath}`;
    }
    return;
  }
  downloadBlob(JSON.stringify(payload, null, 2), "mini-midi-daw.mmdaw", "application/json");
  statusText.textContent = "Project file downloaded.";
}

async function openProject() {
  if (!window.miniDaw?.openProject) {
    statusText.textContent = "Open project is available in the desktop app.";
    return;
  }

  const result = await window.miniDaw.openProject();
  if (result.canceled) return;
  loadProject(result.project);
  statusText.textContent = `Project opened: ${result.filePath}`;
}

function serializeProject() {
  return {
    version: 1,
    name: state.name,
    tempo: state.tempo,
    length: state.length,
    gate: state.gate,
    volume: state.volume,
    tracks: state.tracks.map((track) => ({
      ...track,
      notes: [...track.notes],
    })),
  };
}

function loadProject(project) {
  state.name = project.name || "Untitled Song";
  state.tempo = Number(project.tempo) || 110;
  state.length = Number(project.length) || 16;
  state.gate = Number(project.gate) || 0.95;
  state.volume = Number(project.volume) || 72;
  state.tracks = (project.tracks || []).map((track, index) => ({
    name: track.name || `Track ${index + 1}`,
    instrument: instruments[track.instrument] ? track.instrument : "piano",
    color: track.color || trackColors[index % trackColors.length],
    notes: new Set(Array.isArray(track.notes) ? track.notes : []),
  }));
  if (state.tracks.length === 0) {
    state.tracks.push({
      name: "Track 1",
      instrument: "piano",
      color: trackColors[0],
      notes: new Set(),
    });
  }
  activeTrack = 0;
  syncStateToControls();
  renderAll();
}

function exportMidi() {
  const bytes = buildMidiFile();
  downloadBlob(new Uint8Array(bytes), "mini-midi-daw.mid", "audio/midi");
  statusText.textContent = "MIDI file exported.";
}

function downloadBlob(data, filename, type) {
  const blob = new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function buildMidiFile() {
  const ticksPerQuarter = 480;
  const ticksPerStep = ticksPerQuarter / 4;
  const microsecondsPerQuarter = Math.round(60000000 / state.tempo);
  const events = [];

  events.push({ tick: 0, data: [0xff, 0x51, 0x03, (microsecondsPerQuarter >> 16) & 255, (microsecondsPerQuarter >> 8) & 255, microsecondsPerQuarter & 255] });

  state.tracks.forEach((track, trackIndex) => {
    const channel = trackIndex % 16;
    events.push({ tick: 0, data: [0xc0 + channel, programForInstrument(track.instrument)] });
    track.notes.forEach((key) => {
      const [step, rowIndex] = key.split(":").map(Number);
      if (step >= state.length) return;
      const isDrumTrack = instruments[track.instrument]?.type === "drum";
      const rows = rowsForTrack(track);
      if (rowIndex >= rows.length) return;
      const midi = isDrumTrack ? rows[rowIndex][1] : rows[rowIndex][1] + instruments[track.instrument].octave;
      const start = step * ticksPerStep;
      const end = start + Math.max(60, Math.round(ticksPerStep * state.gate));
      const eventChannel = isDrumTrack ? 9 : channel;
      events.push({ tick: start, order: 1, data: [0x90 + eventChannel, midi, 92] });
      events.push({ tick: end, order: 0, data: [0x80 + eventChannel, midi, 0] });
    });
  });

  events.sort((a, b) => a.tick - b.tick || (a.order ?? 0) - (b.order ?? 0));

  const trackData = [];
  let previousTick = 0;
  events.forEach((event) => {
    trackData.push(...varLen(event.tick - previousTick), ...event.data);
    previousTick = event.tick;
  });
  trackData.push(0x00, 0xff, 0x2f, 0x00);

  return [
    ...ascii("MThd"),
    0x00, 0x00, 0x00, 0x06,
    0x00, 0x00,
    0x00, 0x01,
    (ticksPerQuarter >> 8) & 255, ticksPerQuarter & 255,
    ...ascii("MTrk"),
    ...u32(trackData.length),
    ...trackData,
  ];
}

function programForInstrument(name) {
  return instruments[name]?.program ?? 0;
}

function ascii(text) {
  return [...text].map((char) => char.charCodeAt(0));
}

function u32(value) {
  return [(value >> 24) & 255, (value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function varLen(value) {
  let buffer = value & 0x7f;
  const bytes = [];
  while ((value >>= 7)) {
    buffer <<= 8;
    buffer |= ((value & 0x7f) | 0x80);
  }
  while (true) {
    bytes.push(buffer & 0xff);
    if (buffer & 0x80) {
      buffer >>= 8;
    } else {
      break;
    }
  }
  return bytes;
}

syncStateToControls();
renderAll();
