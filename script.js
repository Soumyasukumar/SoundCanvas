const canvas = document.getElementById("visualizerCanvas");
const canvasWrapper = document.getElementById("canvasWrapper");
const ctx = canvas.getContext("2d");

const dropZone = document.getElementById("dropZone");
const audioFileInput = document.getElementById("audioFileInput");
const micBtn = document.getElementById("micBtn");
const demoBtn = document.getElementById("demoBtn");
const statusText = document.getElementById("statusText");
const ledDot = document.getElementById("ledDot");
const modeButtons = document.querySelectorAll(".mode-btn");
const paletteButtons = document.querySelectorAll(".palette-btn");

// Fullscreen, Snapshot & Video Recording Controls
const fullscreenBtn = document.getElementById("fullscreenBtn");
const fullscreenBtnLabel = document.getElementById("fullscreenBtnLabel");
const exitFullscreenBtn = document.getElementById("exitFullscreenBtn");
const snapshotBtn = document.getElementById("snapshotBtn");
const snapshotBtnLabel = document.getElementById("snapshotBtnLabel");
const recordBtn = document.getElementById("recordBtn");
const recordBtnLabel = document.getElementById("recordBtnLabel");

// Welcome Guide & Friendly Alert Elements
const helpBtn = document.getElementById("helpBtn");
const welcomeGuide = document.getElementById("welcomeGuide");
const closeGuideBtn = document.getElementById("closeGuideBtn");

const alertBanner = document.getElementById("alertBanner");
const alertTitle = document.getElementById("alertTitle");
const alertMessage = document.getElementById("alertMessage");
const alertCloseBtn = document.getElementById("alertCloseBtn");

// Sensitivity & Smoothness Sliders
const sensitivitySlider = document.getElementById("sensitivitySlider");
const sensitivityVal = document.getElementById("sensitivityVal");
const smoothnessSlider = document.getElementById("smoothnessSlider");
const smoothnessVal = document.getElementById("smoothnessVal");

// Uploaded Audio Player Elements
const playerControls = document.getElementById("playerControls");
const playPauseBtn = document.getElementById("playPauseBtn");
const timeDisplay = document.getElementById("timeDisplay");
const seekBar = document.getElementById("seekBar");
const volumeSlider = document.getElementById("volumeSlider");

// 4 Color Palettes (RGB tuples allow smooth color transitions)
const PALETTES = {
    espresso: {
        bg: "#190a09",
        grid: "rgba(245, 235, 214, 0.06)",
        primary: [229, 169, 59],   // Mustard yellow
        secondary: [224, 79, 51],  // Tomato red
        highlight: [245, 235, 214] // Cream
    },
    sunset: {
        bg: "#190a09",
        grid: "rgba(255, 190, 11, 0.06)",
        primary: [255, 190, 11],   // Warm amber
        secondary: [251, 86, 7],   // Tangerine
        highlight: [255, 0, 110]   // Retro magenta
    },
    hifi: {
        bg: "#190a09",
        grid: "rgba(142, 202, 230, 0.06)",
        primary: [142, 202, 230],  // Ice blue
        secondary: [255, 183, 3],  // Marigold
        highlight: [245, 235, 214] // Cream
    },
    tube: {
        bg: "#190a09",
        grid: "rgba(82, 183, 136, 0.06)",
        primary: [82, 183, 136],   // Phosphor green
        secondary: [229, 169, 59], // Mustard
        highlight: [216, 243, 220] // Mint cream
    }
};

// Web Audio API Nodes
let audioCtx = null;
let analyser = null;
let masterGain = null;       // Connected to speakers (file & demo ONLY, NEVER mic)
let mediaStreamDest = null;  // Optional audio track tap for video recordings
let freqData = null;
let timeData = null;

// Visual & State Parameters
let activeMode = "bars";
let targetPalette = PALETTES.espresso;
let currentColors = {
    primary: [...PALETTES.espresso.primary],
    secondary: [...PALETTES.espresso.secondary],
    highlight: [...PALETTES.espresso.highlight]
};

let sensitivity = parseFloat(sensitivitySlider.value);
let smoothness = parseFloat(smoothnessSlider.value);

let activeSourceType = null; // 'file' | 'mic' | 'demo' | null
let audioElement = null;
let fileSourceNode = null;
let currentObjectUrl = null;
let isSeeking = false;

let micStream = null;
let micSourceNode = null;

let demoTimer = null;
let demoBusGain = null;
let noiseBuffer = null;

// Video Recording State
let mediaRecorder = null;
let recordedChunks = [];
let recordTimerInterval = null;
let recordStartTime = 0;

// Animation & Particle State
let peaks = [];
let particles = [];
let shockwaves = [];
let prevBass = 0;
let idlePhase = 0;
let lastFrameTime = performance.now();
let currentAlertType = null;
let canvasCssWidth = 0;
let canvasCssHeight = 0;

// Color Interpolation Helpers
function lerp(a, b, t) {
    return a + (b - a) * t;
}

function rgbStr(rgb, alpha = 1) {
    const r = Math.round(rgb[0]);
    const g = Math.round(rgb[1]);
    const b = Math.round(rgb[2]);
    return alpha < 1 ? `rgba(${r}, ${g}, ${b}, ${alpha})` : `rgb(${r}, ${g}, ${b})`;
}

function updateSmoothPalette(dtScale) {
    const factor = Math.min(1, 0.12 * dtScale);
    for (let i = 0; i < 3; i++) {
        currentColors.primary[i] = lerp(currentColors.primary[i], targetPalette.primary[i], factor);
        currentColors.secondary[i] = lerp(currentColors.secondary[i], targetPalette.secondary[i], factor);
        currentColors.highlight[i] = lerp(currentColors.highlight[i], targetPalette.highlight[i], factor);
    }
}

// Sharp HiDPI Canvas Sizing via ResizeObserver
function resizeCanvas() {
    const rect = canvasWrapper.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const dpr = window.devicePixelRatio || 1;
    canvasCssWidth = rect.width;
    canvasCssHeight = rect.height;

    const targetWidth = Math.round(rect.width * dpr);
    const targetHeight = Math.round(rect.height * dpr);

    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

const canvasResizeObserver = new ResizeObserver(() => resizeCanvas());
canvasResizeObserver.observe(canvasWrapper);
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

// Fullscreen Toggle
function isCanvasFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

function updateFullscreenButton() {
    const full = isCanvasFullscreen();
    fullscreenBtnLabel.textContent = full ? "Exit Fullscreen" : "Fullscreen";
    resizeCanvas();
}

async function toggleFullscreen() {
    try {
        if (!isCanvasFullscreen()) {
            if (canvasWrapper.requestFullscreen) {
                await canvasWrapper.requestFullscreen();
            } else if (canvasWrapper.webkitRequestFullscreen) {
                canvasWrapper.webkitRequestFullscreen();
            }
        } else {
            if (document.exitFullscreen) {
                await document.exitFullscreen();
            } else if (document.webkitExitFullscreen) {
                document.webkitExitFullscreen();
            }
        }
    } catch (err) {
        showFriendlyAlert(
            "fullscreen",
            "Fullscreen wasn't allowed by your browser",
            "Your device or browser settings blocked fullscreen mode. Try rotating your screen or tapping Fullscreen again.",
            true
        );
    }
}

fullscreenBtn.addEventListener("click", toggleFullscreen);
exitFullscreenBtn.addEventListener("click", toggleFullscreen);
document.addEventListener("fullscreenchange", updateFullscreenButton);
document.addEventListener("webkitfullscreenchange", updateFullscreenButton);

// Download PNG Snapshot
function downloadPngSnapshot() {
    const dataUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    link.download = `soundcanvas-${activeMode}-${stamp}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    snapshotBtn.classList.add("saved");
    snapshotBtnLabel.textContent = "Saved PNG!";
    setTimeout(() => {
        snapshotBtn.classList.remove("saved");
        snapshotBtnLabel.textContent = "Download PNG";
    }, 1600);
}

snapshotBtn.addEventListener("click", downloadPngSnapshot);

// Record Canvas Animation as Video File
function getSupportedVideoMime() {
    if (typeof MediaRecorder === "undefined") return null;
    const candidates = [
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm",
        "video/mp4"
    ];
    return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
        mediaRecorder.stop();
    }
    clearInterval(recordTimerInterval);
    recordTimerInterval = null;
    recordBtn.classList.remove("recording");
    recordBtnLabel.textContent = "Record Video";
}

function toggleRecording() {
    if (mediaRecorder && mediaRecorder.state === "recording") {
        stopRecording();
        return;
    }

    if (typeof MediaRecorder === "undefined" || typeof canvas.captureStream !== "function") {
        showFriendlyAlert(
            "record",
            "Video recording isn't supported in this browser",
            "Your browser doesn't support canvas video capture. You can still save high-resolution images with Download PNG."
        );
        return;
    }

    try {
        const canvasStream = canvas.captureStream(60);
        const tracks = [...canvasStream.getVideoTracks()];

        // Include synthesized or uploaded audio track in the recording if active
        if (mediaStreamDest && (activeSourceType === "file" || activeSourceType === "demo")) {
            tracks.push(...mediaStreamDest.stream.getAudioTracks());
        }

        const combinedStream = new MediaStream(tracks);
        const mimeType = getSupportedVideoMime();
        recordedChunks = [];

        mediaRecorder = mimeType
            ? new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 5000000 })
            : new MediaRecorder(combinedStream);

        mediaRecorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) {
                recordedChunks.push(e.data);
            }
        };

        mediaRecorder.onstop = () => {
            const outputType = mediaRecorder.mimeType || "video/webm";
            const ext = outputType.includes("mp4") ? "mp4" : "webm";
            const blob = new Blob(recordedChunks, { type: outputType });
            const url = URL.createObjectURL(blob);

            const link = document.createElement("a");
            const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
            link.download = `soundcanvas-${activeMode}-${stamp}.${ext}`;
            link.href = url;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            setTimeout(() => URL.revokeObjectURL(url), 5000);
            canvasStream.getTracks().forEach((t) => t.stop());
        };

        mediaRecorder.start(200);
        recordStartTime = Date.now();
        recordBtn.classList.add("recording");
        recordBtnLabel.textContent = "Stop (0:00)";

        recordTimerInterval = setInterval(() => {
            const elapsed = Math.floor((Date.now() - recordStartTime) / 1000);
            recordBtnLabel.textContent = `Stop (${formatTime(elapsed)})`;
        }, 500);
    } catch (err) {
        showFriendlyAlert(
            "record",
            "Couldn't start video recording",
            "Your browser blocked canvas stream recording. Try Download PNG for a crisp snapshot instead."
        );
    }
}

recordBtn.addEventListener("click", toggleRecording);

// Welcome Guide Toggle
function toggleWelcomeGuide(forceState) {
    const shouldShow =
        typeof forceState === "boolean"
            ? forceState
            : welcomeGuide.classList.contains("hidden");

    welcomeGuide.classList.toggle("hidden", !shouldShow);
    helpBtn.classList.toggle("active", shouldShow);
    helpBtn.setAttribute("aria-expanded", String(shouldShow));
}

helpBtn.addEventListener("click", () => toggleWelcomeGuide());
closeGuideBtn.addEventListener("click", () => toggleWelcomeGuide(false));

// Friendly Alert Banner Helpers
function showFriendlyAlert(type, title, message, isWarning = false) {
    currentAlertType = type;
    alertTitle.textContent = title;
    alertMessage.textContent = message;
    alertBanner.classList.toggle("warning", isWarning);
    alertBanner.classList.remove("hidden");
}

function clearFriendlyAlert(onlyType = null) {
    if (onlyType && currentAlertType !== onlyType) return;
    currentAlertType = null;
    alertBanner.classList.add("hidden");
}

alertCloseBtn.addEventListener("click", () => clearFriendlyAlert());

// Check if Tab Audio or Playback Volume is Muted
function checkMutedTabState() {
    const isPlayingOut =
        (activeSourceType === "file" && audioElement && !audioElement.paused) ||
        activeSourceType === "demo";

    if (!isPlayingOut) {
        clearFriendlyAlert("muted");
        return;
    }

    const isVolumeZero = parseFloat(volumeSlider.value) === 0;
    const isElementMuted = Boolean(audioElement && audioElement.muted);
    const isContextSuspended = Boolean(audioCtx && audioCtx.state !== "running");

    if (isVolumeZero || isElementMuted || isContextSuspended) {
        showFriendlyAlert(
            "muted",
            "Looks like your tab or volume is muted",
            "Your visuals will still dance! To hear the audio, unmute this browser tab (speaker icon) or turn up the volume slider.",
            true
        );
    } else {
        clearFriendlyAlert("muted");
    }
}

// Initialize Web Audio API & Resume Context on First Click
function ensureAudioContext() {
    if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContextClass();

        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = smoothness;

        masterGain = audioCtx.createGain();
        masterGain.gain.value = parseFloat(volumeSlider.value);
        masterGain.connect(audioCtx.destination);

        if (typeof audioCtx.createMediaStreamDestination === "function") {
            mediaStreamDest = audioCtx.createMediaStreamDestination();
            masterGain.connect(mediaStreamDest);
        }

        freqData = new Uint8Array(analyser.frequencyBinCount);
        timeData = new Uint8Array(analyser.fftSize);
        peaks = new Array(analyser.frequencyBinCount).fill(0);

        audioCtx.addEventListener("statechange", checkMutedTabState);
    }

    if (audioCtx.state === "suspended") {
        audioCtx.resume().then(checkMutedTabState);
    }
}

document.addEventListener(
    "click",
    () => {
        ensureAudioContext();
    },
    { once: true }
);

document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
        checkMutedTabState();
    }
});

function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function setStatus(text, isLive = false) {
    statusText.textContent = text;
    ledDot.classList.toggle("active", isLive);
}

function stopCurrentSource() {
    if (audioElement && !audioElement.paused) {
        audioElement.pause();
    }

    if (micStream) {
        micStream.getTracks().forEach((track) => track.stop());
        micStream = null;
    }
    if (micSourceNode) {
        micSourceNode.disconnect();
        micSourceNode = null;
    }

    if (demoTimer) {
        clearInterval(demoTimer);
        demoTimer = null;
    }
    if (demoBusGain) {
        demoBusGain.disconnect();
        demoBusGain = null;
    }

    micBtn.classList.remove("active");
    demoBtn.classList.remove("active");
    playerControls.classList.add("hidden");
    ledDot.classList.remove("active");
    activeSourceType = null;
    clearFriendlyAlert("muted");
}

function isSupportedAudioFile(file) {
    if (!file) return false;
    if (file.type && file.type.startsWith("audio/")) return true;
    const validExts = /\.(mp3|wav|ogg|m4a|aac|flac|webm|opus)$/i;
    return validExts.test(file.name);
}

// 1. Uploaded Audio File Playback
function loadAudioFile(file) {
    if (!isSupportedAudioFile(file)) {
        setStatus("UNSUPPORTED FILE — Try MP3, WAV, OGG, M4A, or FLAC", false);
        showFriendlyAlert(
            "unsupported",
            "That file isn't a supported audio format",
            "SoundCanvas works with audio files like MP3, WAV, OGG, M4A, and FLAC. Please drop or choose another file."
        );
        return;
    }

    clearFriendlyAlert();
    ensureAudioContext();
    stopCurrentSource();

    if (currentObjectUrl) {
        URL.revokeObjectURL(currentObjectUrl);
    }
    currentObjectUrl = URL.createObjectURL(file);

    if (!audioElement) {
        audioElement = new Audio();
        audioElement.crossOrigin = "anonymous";

        fileSourceNode = audioCtx.createMediaElementSource(audioElement);
        fileSourceNode.connect(analyser);
        fileSourceNode.connect(masterGain);

        audioElement.addEventListener("loadedmetadata", () => {
            seekBar.max = audioElement.duration || 100;
            timeDisplay.textContent = `0:00 / ${formatTime(audioElement.duration)}`;
        });

        audioElement.addEventListener("timeupdate", () => {
            if (!isSeeking) {
                seekBar.value = audioElement.currentTime;
            }
            timeDisplay.textContent = `${formatTime(audioElement.currentTime)} / ${formatTime(audioElement.duration)}`;
        });

        audioElement.addEventListener("volumechange", checkMutedTabState);

        audioElement.addEventListener("ended", () => {
            playPauseBtn.textContent = "Play";
            ledDot.classList.remove("active");
            setStatus(`FINISHED — ${file.name}`, false);
            clearFriendlyAlert("muted");
        });

        audioElement.addEventListener("error", () => {
            stopCurrentSource();
            setStatus("UNSUPPORTED FILE — Could not decode this audio file", false);
            showFriendlyAlert(
                "unsupported",
                "We couldn't play that audio file",
                "The file may be corrupted or use an unsupported codec. Try converting it to MP3 or WAV and drop it in again."
            );
        });
    }

    seekBar.value = 0;
    timeDisplay.textContent = "0:00 / 0:00";
    audioElement.src = currentObjectUrl;
    audioElement
        .play()
        .then(() => {
            checkMutedTabState();
        })
        .catch(() => {
            checkMutedTabState();
        });

    activeSourceType = "file";
    playPauseBtn.textContent = "Pause";
    playerControls.classList.remove("hidden");
    setStatus(`PLAYING — ${file.name}`, true);
}

// 2. Microphone Visualization (No Playback Through Speakers)
async function toggleMicrophone() {
    if (activeSourceType === "mic") {
        stopCurrentSource();
        setStatus("STANDBY — Microphone disconnected", false);
        return;
    }

    clearFriendlyAlert();
    ensureAudioContext();
    stopCurrentSource();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus("MIC UNAVAILABLE — Browser doesn't support mic input", false);
        showFriendlyAlert(
            "mic",
            "Microphone isn't available here",
            "Your browser blocked or doesn't support microphone capture. Try opening SoundCanvas over HTTPS or using an audio file."
        );
        return;
    }

    try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micSourceNode = audioCtx.createMediaStreamSource(micStream);
        micSourceNode.connect(analyser);

        activeSourceType = "mic";
        micBtn.classList.add("active");
        setStatus("LIVE MIC — Visualizing input (speakers muted)", true);
    } catch (err) {
        setStatus("MIC BLOCKED — Allow microphone permission in browser", false);
        const isNotFound = err && (err.name === "NotFoundError" || err.name === "DevicesNotFoundError");
        showFriendlyAlert(
            "mic",
            isNotFound ? "No microphone detected" : "Microphone access is blocked",
            isNotFound
                ? "Connect a microphone to your device and click Use microphone again, or try the built-in demo sound."
                : "Click the lock or microphone icon in your browser's address bar, allow microphone access, and try again."
        );
    }
}

// 3. Procedural Looping Beat & Melody ("Try demo sound")
function getNoiseBuffer() {
    if (noiseBuffer) return noiseBuffer;
    const length = audioCtx.sampleRate * 0.2;
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
    }
    noiseBuffer = buffer;
    return buffer;
}

function triggerKick(time) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);

    gain.gain.setValueAtTime(0.9, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);

    osc.connect(gain);
    gain.connect(demoBusGain);
    osc.start(time);
    osc.stop(time + 0.25);
}

function triggerSnare(time) {
    const noise = audioCtx.createBufferSource();
    noise.buffer = getNoiseBuffer();

    const filter = audioCtx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1400, time);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.45, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(demoBusGain);
    noise.start(time);
    noise.stop(time + 0.16);
}

function triggerHat(time) {
    const noise = audioCtx.createBufferSource();
    noise.buffer = getNoiseBuffer();

    const filter = audioCtx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(6500, time);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.18, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(demoBusGain);
    noise.start(time);
    noise.stop(time + 0.06);
}

function triggerNote(time, freq, duration, type, volume) {
    const osc = audioCtx.createOscillator();
    const filter = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1600, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(demoBusGain);
    osc.start(time);
    osc.stop(time + duration + 0.02);
}

function toggleDemoSound() {
    if (activeSourceType === "demo") {
        stopCurrentSource();
        setStatus("STANDBY — Demo stopped", false);
        return;
    }

    clearFriendlyAlert();
    ensureAudioContext();
    stopCurrentSource();

    demoBusGain = audioCtx.createGain();
    demoBusGain.gain.value = 0.45;
    demoBusGain.connect(analyser);
    demoBusGain.connect(masterGain);

    const bassLine = [110, 0, 110, 0, 130.81, 0, 146.83, 0, 98, 0, 98, 0, 130.81, 0, 146.83, 164.81];
    const melodyLine = [440, 0, 523.25, 440, 392, 0, 329.63, 0, 392, 0, 440, 523.25, 587.33, 0, 523.25, 0];
    let step = 0;

    function playStep() {
        if (!audioCtx || activeSourceType !== "demo") return;
        const now = audioCtx.currentTime;
        const idx = step % 16;

        if (idx % 4 === 0 || idx === 10) triggerKick(now);
        if (idx === 4 || idx === 12) triggerSnare(now);
        if (idx % 2 === 0) triggerHat(now);

        if (bassLine[idx] > 0) triggerNote(now, bassLine[idx], 0.22, "triangle", 0.42);
        if (melodyLine[idx] > 0) triggerNote(now, melodyLine[idx], 0.24, "sawtooth", 0.2);

        step++;
    }

    activeSourceType = "demo";
    demoBtn.classList.add("active");
    setStatus("DEMO LOOP — Synthesized Beat & Melody", true);
    checkMutedTabState();

    playStep();
    demoTimer = setInterval(playStep, 140);
}

// Event Listeners
dropZone.addEventListener("click", () => audioFileInput.click());
dropZone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        audioFileInput.click();
    }
});

audioFileInput.addEventListener("change", (e) => {
    if (e.target.files.length > 0) {
        loadAudioFile(e.target.files[0]);
    }
});

dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("drag-over");
});

dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("drag-over");
});

dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("drag-over");
    if (e.dataTransfer.files.length > 0) {
        loadAudioFile(e.dataTransfer.files[0]);
    }
});

playPauseBtn.addEventListener("click", () => {
    if (!audioElement) return;
    ensureAudioContext();
    if (audioElement.paused) {
        audioElement.play().then(checkMutedTabState);
        playPauseBtn.textContent = "Pause";
        ledDot.classList.add("active");
    } else {
        audioElement.pause();
        playPauseBtn.textContent = "Play";
        ledDot.classList.remove("active");
        clearFriendlyAlert("muted");
    }
});

seekBar.addEventListener("input", () => {
    isSeeking = true;
    if (audioElement) {
        timeDisplay.textContent = `${formatTime(parseFloat(seekBar.value))} / ${formatTime(audioElement.duration)}`;
    }
});

seekBar.addEventListener("change", () => {
    if (audioElement) {
        audioElement.currentTime = parseFloat(seekBar.value);
    }
    isSeeking = false;
});

volumeSlider.addEventListener("input", () => {
    if (masterGain) {
        masterGain.gain.value = parseFloat(volumeSlider.value);
    }
    checkMutedTabState();
});

// Sensitivity & Smoothness Sliders
sensitivitySlider.addEventListener("input", () => {
    sensitivity = parseFloat(sensitivitySlider.value);
    sensitivityVal.textContent = `${sensitivity.toFixed(2)}x`;
});

smoothnessSlider.addEventListener("input", () => {
    smoothness = parseFloat(smoothnessSlider.value);
    smoothnessVal.textContent = smoothness.toFixed(2);
    if (analyser) {
        analyser.smoothingTimeConstant = smoothness;
    }
});

micBtn.addEventListener("click", toggleMicrophone);
demoBtn.addEventListener("click", toggleDemoSound);

modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
        modeButtons.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activeMode = btn.dataset.mode;
    });
});

paletteButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
        paletteButtons.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        targetPalette = PALETTES[btn.dataset.palette] || PALETTES.espresso;
    });
});

// Compute Normalized Bass Energy
function getBassEnergy(hasSignal) {
    if (!hasSignal) {
        return 0.14 + 0.08 * Math.sin(idlePhase * 1.6);
    }
    let sum = 0;
    const bassBins = 8;
    for (let i = 0; i < bassBins; i++) {
        sum += freqData[i];
    }
    const avg = sum / (bassBins * 255);
    return Math.min(1.5, avg * sensitivity);
}

// Particle System Helpers
function spawnBurst(cx, cy, count, speedScale) {
    const colorChoices = [
        rgbStr(currentColors.primary),
        rgbStr(currentColors.secondary),
        rgbStr(currentColors.highlight)
    ];
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (1.5 + Math.random() * 4.5) * speedScale;
        particles.push({
            x: cx + Math.cos(angle) * 14,
            y: cy + Math.sin(angle) * 14,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 2.5 + Math.random() * 4.5,
            alpha: 1,
            decay: 0.012 + Math.random() * 0.014,
            color: colorChoices[i % colorChoices.length]
        });
    }
    if (particles.length > 260) {
        particles.splice(0, particles.length - 260);
    }
}

// Canvas Drawing Functions
function drawRetroGrid(width, height) {
    ctx.strokeStyle = targetPalette.grid;
    ctx.lineWidth = 1;
    const step = 32;

    for (let x = step; x < width; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
    }

    for (let y = step; y < height; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
    }
}

// Mode 1: Bars
function drawBars(width, height, hasSignal, bass, dtScale) {
    const barCount = width < 480 ? 32 : 52;
    const gap = width < 480 ? 4 : 5;
    const totalGap = gap * (barCount - 1);
    const pulseSpread = 1 + bass * 0.04;
    const usableWidth = (width - 36) * Math.min(1.06, pulseSpread);
    const barWidth = Math.max(3, (usableWidth - totalGap) / barCount);
    const startX = (width - (barWidth * barCount + totalGap)) / 2;
    const maxBarHeight = height - 56;

    const primaryColor = rgbStr(currentColors.primary);
    const secondaryColor = rgbStr(currentColors.secondary);
    const highlightColor = rgbStr(currentColors.highlight);

    ctx.fillStyle = rgbStr(currentColors.secondary, Math.min(0.45, bass * 0.35));
    ctx.fillRect(startX, height - 26 - bass * 10, barWidth * barCount + totalGap, 6 + bass * 10);

    for (let i = 0; i < barCount; i++) {
        const raw = hasSignal
            ? (freqData[i] / 255) * sensitivity
            : 0.09 + 0.05 * Math.sin(idlePhase + i * 0.25);

        const value = Math.min(1, raw);
        const barHeight = Math.max(6, value * maxBarHeight);
        const x = startX + i * (barWidth + gap);
        const y = height - 24 - barHeight;

        const grad = ctx.createLinearGradient(0, height - 24, 0, y);
        grad.addColorStop(0, primaryColor);
        grad.addColorStop(1, secondaryColor);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, [6, 6, 2, 2]);
        ctx.fill();

        if (barHeight > peaks[i]) {
            peaks[i] = barHeight;
        } else {
            peaks[i] = Math.max(barHeight, peaks[i] - 1.6 * dtScale);
        }

        ctx.fillStyle = highlightColor;
        ctx.fillRect(x, height - 24 - peaks[i] - 5, barWidth, 3);
    }
}

// Mode 2: Circular
function drawCircular(width, height, hasSignal, bass, isBassHit, dtScale) {
    const cx = width / 2;
    const cy = height / 2;
    const minDim = Math.min(width, height);
    const baseRadius = minDim * 0.16;
    const pulsedRadius = baseRadius * (1 + bass * 0.42);
    const rays = 64;

    const primaryColor = rgbStr(currentColors.primary);
    const secondaryColor = rgbStr(currentColors.secondary);
    const highlightColor = rgbStr(currentColors.highlight);

    if (isBassHit) {
        shockwaves.push({ r: pulsedRadius, alpha: 0.75 });
    }

    for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.r += 3.2 * dtScale;
        sw.alpha -= 0.022 * dtScale;
        if (sw.alpha <= 0) {
            shockwaves.splice(i, 1);
            continue;
        }
        ctx.strokeStyle = secondaryColor;
        ctx.globalAlpha = sw.alpha;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, sw.r, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < rays; i++) {
        const angle = (i / rays) * Math.PI * 2 - Math.PI / 2;
        const raw = hasSignal
            ? (freqData[i] / 255) * sensitivity
            : 0.14 + 0.08 * Math.sin(idlePhase + i * 0.3);

        const amp = Math.min(1, raw) * (minDim * 0.24);
        const innerR = pulsedRadius + 8;
        const outerR = innerR + amp;

        ctx.strokeStyle = i % 2 === 0 ? primaryColor : secondaryColor;
        ctx.lineWidth = 3.5;
        ctx.lineCap = "round";

        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
        ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
        ctx.stroke();
    }

    ctx.fillStyle = "#220f0d";
    ctx.beginPath();
    ctx.arc(cx, cy, pulsedRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = highlightColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = secondaryColor;
    ctx.beginPath();
    ctx.arc(cx, cy, pulsedRadius * 0.48, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = targetPalette.bg;
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
}

// Mode 3: Waveform
function drawWaveform(width, height, hasSignal, bass) {
    const count = hasSignal ? timeData.length : 140;
    const sliceWidth = width / (count - 1);

    const primaryColor = rgbStr(currentColors.primary);
    const secondaryColor = rgbStr(currentColors.secondary);
    const highlightColor = rgbStr(currentColors.highlight);

    ctx.save();
    ctx.lineWidth = 5 + bass * 10;
    ctx.strokeStyle = secondaryColor;
    ctx.globalAlpha = Math.min(0.65, 0.25 + bass * 0.45);
    ctx.shadowColor = rgbStr(currentColors.secondary, 0.6);
    ctx.shadowBlur = 14 + bass * 16;

    ctx.beginPath();
    for (let i = 0; i < count; i++) {
        const x = i * sliceWidth;
        let y;
        if (hasSignal) {
            const centered = ((timeData[i] - 128) / 128) * sensitivity;
            y = height / 2 + centered * (height * 0.42);
        } else {
            y = height / 2 + Math.sin(idlePhase * 1.5 + i * 0.1) * (14 + bass * 12);
        }
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    ctx.lineWidth = 3;
    ctx.strokeStyle = primaryColor;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
        const x = i * sliceWidth;
        let y;
        if (hasSignal) {
            const centered = ((timeData[i] - 128) / 128) * sensitivity;
            y = height / 2 + centered * (height * 0.42);
        } else {
            y = height / 2 + Math.sin(idlePhase * 1.5 + i * 0.1) * (14 + bass * 12);
        }
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.stroke();

    const anchorR = 6 + bass * 10;
    ctx.fillStyle = highlightColor;
    ctx.beginPath();
    ctx.arc(16, height / 2, anchorR, 0, Math.PI * 2);
    ctx.arc(width - 16, height / 2, anchorR, 0, Math.PI * 2);
    ctx.fill();
}

// Mode 4: Particles
function drawParticles(width, height, hasSignal, bass, isBassHit, dtScale) {
    const cx = width / 2;
    const cy = height / 2;

    const primaryColor = rgbStr(currentColors.primary);
    const secondaryColor = rgbStr(currentColors.secondary);
    const highlightColor = rgbStr(currentColors.highlight);

    if (isBassHit) {
        spawnBurst(cx, cy, 26, 1 + bass * 0.8);
    } else if (hasSignal && Math.random() < 0.35 + bass * 0.5) {
        spawnBurst(cx, cy, 2, 0.7 + bass * 0.6);
    } else if (!hasSignal && Math.random() < 0.15) {
        spawnBurst(cx, cy, 1, 0.5);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dtScale * (1 + bass * 0.45);
        p.y += p.vy * dtScale * (1 + bass * 0.45);
        p.vx *= Math.pow(0.985, dtScale);
        p.vy *= Math.pow(0.985, dtScale);
        p.alpha -= p.decay * dtScale;

        if (p.alpha <= 0) {
            particles.splice(i, 1);
            continue;
        }

        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.85 + bass * 0.35), 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;

    const coreRadius = 22 + bass * 38;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, coreRadius * 1.6);
    grad.addColorStop(0, highlightColor);
    grad.addColorStop(0.45, primaryColor);
    grad.addColorStop(0.8, secondaryColor);
    grad.addColorStop(1, "transparent");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, coreRadius * 1.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = highlightColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, coreRadius * 0.75, 0, Math.PI * 2);
    ctx.stroke();
}

// 60 FPS Render Loop
function render(now) {
    const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;
    const dtScale = dt * 60;

    updateSmoothPalette(dtScale);

    const width = canvasCssWidth || canvas.clientWidth;
    const height = canvasCssHeight || canvas.clientHeight;

    ctx.fillStyle = targetPalette.bg;
    ctx.fillRect(0, 0, width, height);
    drawRetroGrid(width, height);

    const isPlayingFile = activeSourceType === "file" && audioElement && !audioElement.paused;
    const hasSignal = Boolean(analyser && (isPlayingFile || activeSourceType === "mic" || activeSourceType === "demo"));

    if (hasSignal) {
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);
    } else {
        idlePhase += 0.04 * dtScale;
    }

    const bass = getBassEnergy(hasSignal);
    const isBassHit = hasSignal && bass > 0.58 && bass - prevBass > 0.07;
    prevBass = bass;

    if (activeMode === "bars") {
        drawBars(width, height, hasSignal, bass, dtScale);
    } else if (activeMode === "circular") {
        drawCircular(width, height, hasSignal, bass, isBassHit, dtScale);
    } else if (activeMode === "waveform") {
        drawWaveform(width, height, hasSignal, bass);
    } else if (activeMode === "particles") {
        drawParticles(width, height, hasSignal, bass, isBassHit, dtScale);
    }

    requestAnimationFrame(render);
}

requestAnimationFrame(render);