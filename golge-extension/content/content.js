// GOLGE Content Script — Injected on every page
// Renders the floating recording widget inside a Shadow DOM

(function () {
  // Prevent double injection
  if (window.__golgeExtensionLoaded) return;
  window.__golgeExtensionLoaded = true;

  // Clean up any existing root from previous injection
  const existing = document.getElementById("golge-extension-root");
  if (existing) existing.remove();

  // ===== CONFIG =====
  const QUALITY = {
    "720p": { w: 1280, h: 720, fps: 30, bps: 4000000 },
    "1080p": { w: 1920, h: 1080, fps: 30, bps: 8000000 },
    "4k": { w: 3840, h: 2160, fps: 30, bps: 20000000 },
  };

  // ===== STATE =====
  let state = "idle"; // idle | panel | countdown | recording | uploading
  let mode = "screen-cam";
  let quality = "1080p";
  let cameraOn = true;
  let micOn = true;
  let countdownNum = 3;
  let countdownTimer = null;
  let recordingStartTime = 0;

  // Streams & recorder
  let screenStream = null;
  let cameraStream = null;
  let mediaRecorder = null;
  let chunks = [];
  let canvas = null;
  let canvasCtx = null;
  let screenVideo = null;
  let cameraVideo = null;
  let animFrame = 0;
  let drawInterval = null;
  let thumbnailBlob = null;

  // Camera PiP
  let camPos = { x: 0.85, y: 0.82 };
  let camSize = 0.18;
  let camShape = "circle";
  let isDragging = false;
  let dragOffset = { x: 0, y: 0 };

  // ===== CREATE HOST =====
  const host = document.createElement("div");
  host.id = "golge-extension-root";
  document.body.appendChild(host);
  const shadow = host.attachShadow({ mode: "closed" });

  // ===== STYLES =====
  const style = document.createElement("style");
  style.textContent = `
    :host { all: initial; }
    * { margin: 0; padding: 0; box-sizing: border-box; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; }

    .trigger {
      position: fixed; bottom: 24px; right: 24px; width: 56px; height: 56px;
      background: linear-gradient(135deg, #635bff, #4338ca); border: none; border-radius: 50%;
      cursor: pointer; display: flex; align-items: center; justify-content: center;
      box-shadow: 0 4px 20px rgba(99,91,255,0.35); transition: all 0.2s; z-index: 999999;
    }
    .trigger:hover { transform: scale(1.08); box-shadow: 0 6px 28px rgba(99,91,255,0.5); }
    .trigger:active { transform: scale(0.95); }
    .trigger svg { width: 24px; height: 24px; fill: white; }

    .panel {
      position: fixed; bottom: 92px; right: 24px; width: 320px;
      background: rgba(12,12,20,0.92); backdrop-filter: blur(24px) saturate(200%);
      -webkit-backdrop-filter: blur(24px) saturate(200%);
      border: 1px solid rgba(255,255,255,0.08); border-radius: 16px;
      box-shadow: 0 16px 48px rgba(0,0,0,0.6); z-index: 999999;
      animation: scaleIn 0.2s cubic-bezier(0.16,1,0.3,1);
      overflow: hidden;
    }

    @keyframes scaleIn { from { opacity:0; transform:scale(0.95); } to { opacity:1; transform:scale(1); } }
    @keyframes fadeIn { from { opacity:0; } to { opacity:1; } }
    @keyframes countPop { 0%{transform:scale(1.5);opacity:0} 30%{transform:scale(1);opacity:1} 80%{transform:scale(1);opacity:1} 100%{transform:scale(0.8);opacity:0} }

    /* Tabs */
    .tabs { display: flex; border-bottom: 1px solid rgba(255,255,255,0.06); }
    .tab {
      flex: 1; padding: 12px 8px; background: none; border: none; border-bottom: 2px solid transparent;
      color: #56566a; font-size: 11px; font-weight: 600; cursor: pointer; transition: all 0.15s;
      display: flex; flex-direction: column; align-items: center; gap: 4px;
    }
    .tab:hover { color: #8e8ea0; }
    .tab.active { color: #ececf1; border-bottom-color: #635bff; background: rgba(255,255,255,0.03); }
    .tab svg { width: 20px; height: 20px; }

    /* Panel body */
    .body { padding: 16px; }
    .field { margin-bottom: 12px; }
    .field-label { font-size: 10px; color: #56566a; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px; font-weight: 600; }

    /* Quality pills */
    .pills { display: flex; gap: 6px; }
    .pill {
      flex: 1; padding: 6px; background: #1a1a28; border: 1px solid #1c1c2e; border-radius: 8px;
      color: #8e8ea0; font-size: 12px; font-weight: 500; cursor: pointer; text-align: center;
      transition: all 0.15s;
    }
    .pill:hover { border-color: #2a2a40; color: #ececf1; }
    .pill.active { background: #635bff; border-color: #635bff; color: white; }

    /* Device row */
    .device-row { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
    .device-icon { width: 16px; height: 16px; color: #56566a; flex-shrink: 0; }
    .device-select {
      flex: 1; min-width: 0; padding: 6px 10px; background: #1a1a28; border: 1px solid #1c1c2e;
      border-radius: 8px; color: #ececf1; font-size: 12px; appearance: none; cursor: pointer;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' fill='%2356566a' viewBox='0 0 16 16'%3E%3Cpath d='M4 6l4 4 4-4'/%3E%3C/svg%3E");
      background-repeat: no-repeat; background-position: right 8px center;
    }
    .device-select:disabled { opacity: 0.4; }

    /* Toggle */
    .toggle {
      width: 36px; height: 20px; background: #1a1a28; border: 1px solid #1c1c2e;
      border-radius: 10px; cursor: pointer; position: relative; transition: all 0.2s; flex-shrink: 0;
    }
    .toggle.on { background: #22c55e; border-color: #22c55e; }
    .toggle::after {
      content: ''; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px;
      background: white; border-radius: 50%; transition: transform 0.2s;
    }
    .toggle.on::after { transform: translateX(16px); }

    /* Input */
    .input {
      width: 100%; padding: 8px 12px; background: #1a1a28; border: 1px solid #1c1c2e;
      border-radius: 8px; color: #ececf1; font-size: 13px; outline: none; transition: border-color 0.15s;
    }
    .input:focus { border-color: #635bff; }
    .input::placeholder { color: #3b3b50; }

    /* Start button */
    .start-btn {
      width: 100%; padding: 12px; background: #ef4444; border: none; border-radius: 12px;
      color: white; font-size: 14px; font-weight: 600; cursor: pointer; transition: all 0.15s;
      display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 4px;
      position: relative; overflow: hidden;
    }
    .start-btn:hover { background: #dc2626; box-shadow: 0 0 24px rgba(239,68,68,0.3); }
    .start-btn:active { transform: scale(0.97); }
    .start-btn svg { width: 16px; height: 16px; fill: white; }

    /* Countdown */
    .countdown-overlay {
      position: fixed; inset: 0; display: flex; align-items: center; justify-content: center;
      z-index: 999999; pointer-events: none;
    }
    .countdown-controls { display: flex; align-items: center; gap: 24px; pointer-events: auto; }
    .countdown-num {
      width: 120px; height: 120px; background: #635bff; border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      font-size: 64px; font-weight: 700; color: white;
      box-shadow: 0 8px 40px rgba(99,91,255,0.4); animation: countPop 0.9s ease-out;
    }
    .countdown-btn {
      width: 56px; height: 56px; background: rgba(20,20,30,0.8); backdrop-filter: blur(12px);
      border: 1px solid rgba(255,255,255,0.1); border-radius: 50%; cursor: pointer;
      display: flex; align-items: center; justify-content: center; transition: all 0.15s;
    }
    .countdown-btn:hover { background: rgba(40,40,60,0.9); }
    .countdown-btn svg { width: 20px; height: 20px; fill: white; }

    /* Recording bar */
    .rec-bar {
      position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%);
      display: flex; align-items: center; gap: 12px; padding: 8px 16px;
      background: rgba(12,12,20,0.9); backdrop-filter: blur(24px);
      border: 1px solid rgba(255,255,255,0.08); border-radius: 9999px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.5); z-index: 999999; animation: scaleIn 0.2s;
    }
    .rec-dot { width: 10px; height: 10px; background: #ef4444; border-radius: 50%; animation: pulse 1.5s infinite; }
    @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
    .rec-label { color: #ececf1; font-size: 13px; font-weight: 600; }
    .rec-time { color: #8e8ea0; font-size: 12px; font-family: monospace; }
    .rec-stop {
      padding: 6px 16px; background: #ef4444; border: none; border-radius: 9999px;
      color: white; font-size: 12px; font-weight: 600; cursor: pointer; transition: all 0.15s;
      display: flex; align-items: center; gap: 6px;
    }
    .rec-stop:hover { background: #dc2626; }
    .rec-stop svg { width: 12px; height: 12px; fill: white; }

    /* Camera bubble */
    .cam-bubble {
      position: fixed; border-radius: 50%; overflow: hidden; cursor: grab;
      border: 3px solid rgba(255,255,255,0.15); box-shadow: 0 8px 32px rgba(0,0,0,0.5);
      z-index: 999998; transition: box-shadow 0.2s;
    }
    .cam-bubble:hover { border-color: rgba(255,255,255,0.25); }
    .cam-bubble:active { cursor: grabbing; }
    .cam-bubble video { width: 100%; height: 100%; object-fit: cover; transform: scaleX(-1); }

    /* Upload overlay */
    .upload-overlay {
      position: fixed; inset: 0; background: rgba(0,0,0,0.6); backdrop-filter: blur(8px);
      display: flex; align-items: center; justify-content: center; z-index: 999999;
    }
    .upload-box {
      background: rgba(12,12,20,0.95); border: 1px solid rgba(255,255,255,0.08);
      border-radius: 16px; padding: 32px; text-align: center;
    }
    .spinner {
      width: 32px; height: 32px; border: 3px solid rgba(255,255,255,0.1);
      border-top-color: #635bff; border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto 12px;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .upload-text { color: #ececf1; font-size: 14px; font-weight: 500; }

    .hidden { display: none !important; }
  `;
  shadow.appendChild(style);

  // ===== DOM ELEMENTS =====
  const container = document.createElement("div");
  shadow.appendChild(container);

  // ===== RENDER =====
  function render() {
    container.innerHTML = "";

    // Trigger button (always visible unless recording/countdown)
    if (state === "idle" || state === "panel") {
      const trigger = el("button", { class: "trigger", onclick: togglePanel }, `
        <svg viewBox="0 0 24 24"><path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/></svg>
      `);
      container.appendChild(trigger);
    }

    if (state === "panel") renderPanel();
    if (state === "countdown") renderCountdown();
    if (state === "recording") renderRecordingBar();
    if (state === "uploading") renderUploadOverlay();
  }

  function renderPanel() {
    const panel = el("div", { class: "panel" });

    // Mode tabs
    const tabs = el("div", { class: "tabs" });
    const modes = [
      { key: "screen-cam", label: "Screen + Cam", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/><circle cx="18" cy="20" r="2"/></svg>' },
      { key: "screen", label: "Screen", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>' },
      { key: "camera", label: "Camera", icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>' },
    ];
    modes.forEach((m) => {
      const tab = el("button", {
        class: `tab ${mode === m.key ? "active" : ""}`,
        onclick: () => { mode = m.key; render(); },
      }, `${m.icon}<span>${m.label}</span>`);
      tabs.appendChild(tab);
    });
    panel.appendChild(tabs);

    const body = el("div", { class: "body" });

    // Quality
    const qField = el("div", { class: "field" });
    qField.appendChild(el("div", { class: "field-label" }, "Quality"));
    const pills = el("div", { class: "pills" });
    ["720p", "1080p", "4k"].forEach((q) => {
      pills.appendChild(el("button", {
        class: `pill ${quality === q ? "active" : ""}`,
        onclick: () => { quality = q; render(); },
      }, q.toUpperCase()));
    });
    qField.appendChild(pills);
    body.appendChild(qField);

    // Camera (if applicable)
    if (mode !== "screen") {
      const camRow = el("div", { class: "device-row" });
      camRow.innerHTML = `<svg class="device-icon" viewBox="0 0 24 24" fill="none" stroke="#56566a" stroke-width="1.5"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>`;
      const camSelect = el("select", { class: "device-select", disabled: !cameraOn });
      camSelect.innerHTML = "<option>Default Camera</option>";
      camRow.appendChild(camSelect);
      const camToggle = el("div", { class: `toggle ${cameraOn ? "on" : ""}`, onclick: () => { cameraOn = !cameraOn; render(); } });
      camRow.appendChild(camToggle);
      body.appendChild(camRow);
    }

    // Mic
    const micRow = el("div", { class: "device-row" });
    micRow.innerHTML = `<svg class="device-icon" viewBox="0 0 24 24" fill="none" stroke="#56566a" stroke-width="1.5"><path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z"/><path d="M19 10v2a7 7 0 01-14 0v-2"/><path d="M12 19v4M8 23h8"/></svg>`;
    const micSelect = el("select", { class: "device-select", disabled: !micOn });
    micSelect.innerHTML = "<option>Default Microphone</option>";
    micRow.appendChild(micSelect);
    const micToggle = el("div", { class: `toggle ${micOn ? "on" : ""}`, onclick: () => { micOn = !micOn; render(); } });
    micRow.appendChild(micToggle);
    body.appendChild(micRow);

    // Title
    const titleField = el("div", { class: "field" });
    const titleInput = el("input", { class: "input", type: "text", placeholder: "Recording title (optional)", id: "golge-title" });
    titleField.appendChild(titleInput);
    body.appendChild(titleField);

    // Start button
    const startBtn = el("button", { class: "start-btn", onclick: startRecording }, `
      <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>
      Start recording
    `);
    body.appendChild(startBtn);

    // Load devices
    loadDevices(body);

    panel.appendChild(body);
    container.appendChild(panel);
  }

  function renderCountdown() {
    const overlay = el("div", { class: "countdown-overlay" });
    const controls = el("div", { class: "countdown-controls" });

    controls.appendChild(el("button", { class: "countdown-btn", onclick: cancelRecording },
      `<svg viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>`));

    const num = el("div", { class: "countdown-num" });
    num.textContent = countdownNum;
    controls.appendChild(num);

    controls.appendChild(el("button", { class: "countdown-btn", onclick: skipCountdown },
      `<svg viewBox="0 0 24 24"><path d="M5 4l10 8-10 8V4z"/><rect x="17" y="4" width="2" height="16" rx="1"/></svg>`));

    overlay.appendChild(controls);
    container.appendChild(overlay);

    // Camera bubble during countdown
    if (cameraStream && (mode !== "screen")) renderCameraBubble();
  }

  function renderRecordingBar() {
    const bar = el("div", { class: "rec-bar" });
    bar.innerHTML = `<div class="rec-dot"></div><span class="rec-label">REC</span>`;

    const timeEl = el("span", { class: "rec-time" });
    timeEl.textContent = "0:00";
    bar.appendChild(timeEl);

    // Update time
    const updateTime = () => {
      if (state !== "recording") return;
      const s = Math.floor((Date.now() - recordingStartTime) / 1000);
      const m = Math.floor(s / 60);
      timeEl.textContent = `${m}:${(s % 60).toString().padStart(2, "0")}`;
      requestAnimationFrame(updateTime);
    };
    requestAnimationFrame(updateTime);

    const stopBtn = el("button", { class: "rec-stop", onclick: stopRecording }, `
      <svg viewBox="0 0 16 16"><rect x="3" y="3" width="10" height="10" rx="1"/></svg> Stop
    `);
    bar.appendChild(stopBtn);
    container.appendChild(bar);

    // Camera bubble during recording
    if (cameraStream && (mode !== "screen")) renderCameraBubble();
  }

  function renderCameraBubble() {
    const size = 180;
    const bubble = el("div", { class: "cam-bubble" });
    bubble.style.cssText = `width:${size}px;height:${size}px;bottom:80px;left:24px;`;

    const vid = document.createElement("video");
    vid.srcObject = cameraStream;
    vid.autoplay = true;
    vid.muted = true;
    vid.playsInline = true;
    bubble.appendChild(vid);

    // Dragging
    let bx = 24, by = window.innerHeight - 80 - size;
    bubble.style.left = bx + "px";
    bubble.style.top = by + "px";
    bubble.style.bottom = "auto";

    bubble.addEventListener("mousedown", (e) => {
      isDragging = true;
      dragOffset = { x: e.clientX - bx, y: e.clientY - by };
      e.preventDefault();
    });
    document.addEventListener("mousemove", (e) => {
      if (!isDragging) return;
      bx = e.clientX - dragOffset.x;
      by = e.clientY - dragOffset.y;
      bubble.style.left = bx + "px";
      bubble.style.top = by + "px";
    });
    document.addEventListener("mouseup", () => { isDragging = false; });

    container.appendChild(bubble);
  }

  function renderUploadOverlay() {
    const overlay = el("div", { class: "upload-overlay" });
    overlay.appendChild(el("div", { class: "upload-box" }, `
      <div class="spinner"></div>
      <div class="upload-text">Uploading recording...</div>
    `));
    container.appendChild(overlay);
  }

  // ===== RECORDING LOGIC =====
  async function startRecording() {
    try {
      const q = QUALITY[quality] || QUALITY["1080p"];
      const hasScreen = mode !== "camera";
      const hasCam = mode !== "screen" && cameraOn;

      if (hasScreen) {
        screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: { width: { ideal: q.w }, height: { ideal: q.h }, frameRate: { ideal: q.fps } },
          audio: true,
        });
        screenStream.getVideoTracks()[0].onended = () => {
          if (mediaRecorder?.state === "recording") stopRecording();
          else cancelRecording();
        };
        screenVideo = document.createElement("video");
        screenVideo.srcObject = screenStream;
        screenVideo.muted = true;
        screenVideo.playsInline = true;
        await screenVideo.play();
      }

      if (hasCam) {
        cameraStream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480 },
          audio: !hasScreen || !screenStream?.getAudioTracks().length,
        });
        cameraVideo = document.createElement("video");
        cameraVideo.srcObject = cameraStream;
        cameraVideo.muted = true;
        cameraVideo.playsInline = true;
        await cameraVideo.play();
      }

      // Start countdown
      state = "countdown";
      countdownNum = 3;
      render();
      runCountdown();
    } catch (err) {
      console.error("GOLGE: Recording failed", err);
      cancelRecording();
    }
  }

  function runCountdown() {
    if (countdownNum <= 0) {
      beginRecording();
      return;
    }
    countdownTimer = setTimeout(() => {
      countdownNum--;
      render();
      runCountdown();
    }, 1000);
  }

  function skipCountdown() {
    clearTimeout(countdownTimer);
    countdownNum = 0;
    beginRecording();
  }

  function beginRecording() {
    const q = QUALITY[quality] || QUALITY["1080p"];

    // Setup canvas
    canvas = document.createElement("canvas");
    if (screenStream) {
      const s = screenStream.getVideoTracks()[0].getSettings();
      canvas.width = s.width || q.w;
      canvas.height = s.height || q.h;
    } else {
      canvas.width = q.w;
      canvas.height = q.h;
    }
    canvasCtx = canvas.getContext("2d");

    // Start draw loop — use both rAF (smooth when visible) and setInterval (keeps running in background tabs)
    drawFrame();
    drawInterval = setInterval(drawFrame, 33); // ~30fps fallback for background tabs

    // Start recording
    const stream = canvas.captureStream(q.fps);
    const audioTracks = screenStream?.getAudioTracks() || [];
    const camAudio = cameraStream?.getAudioTracks() || [];
    audioTracks.forEach((t) => stream.addTrack(t));
    if (!audioTracks.length) camAudio.forEach((t) => stream.addTrack(t));

    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
    mediaRecorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: q.bps });
    chunks = [];
    mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
    mediaRecorder.onstop = onRecordingStop;

    recordingStartTime = Date.now();
    mediaRecorder.start(1000);
    state = "recording";
    render();
  }

  function drawFrame() {
    if (!canvasCtx || !canvas) return;

    // Camera-only mode: draw camera full-frame
    if (mode === "camera") {
      if (cameraVideo && cameraVideo.readyState >= 2) {
        // Fill background
        canvasCtx.fillStyle = "#111";
        canvasCtx.fillRect(0, 0, canvas.width, canvas.height);

        // Draw camera centered, covering the canvas (mirrored)
        const vw = cameraVideo.videoWidth;
        const vh = cameraVideo.videoHeight;
        const canvasAspect = canvas.width / canvas.height;
        const videoAspect = vw / vh;

        let sx = 0, sy = 0, sw = vw, sh = vh;
        if (videoAspect > canvasAspect) {
          sw = vh * canvasAspect;
          sx = (vw - sw) / 2;
        } else {
          sh = vw / canvasAspect;
          sy = (vh - sh) / 2;
        }

        canvasCtx.save();
        canvasCtx.translate(canvas.width, 0);
        canvasCtx.scale(-1, 1);
        canvasCtx.drawImage(cameraVideo, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
        canvasCtx.restore();
      } else {
        canvasCtx.fillStyle = "#111";
        canvasCtx.fillRect(0, 0, canvas.width, canvas.height);
      }

      animFrame = requestAnimationFrame(drawFrame);
      return;
    }

    // Screen modes: draw screen as background
    if (screenVideo && screenVideo.readyState >= 2) {
      canvasCtx.drawImage(screenVideo, 0, 0, canvas.width, canvas.height);
    } else {
      canvasCtx.fillStyle = "#111";
      canvasCtx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // Screen+Cam mode: draw camera as PiP overlay
    if (cameraVideo && cameraVideo.readyState >= 2 && mode === "screen-cam") {
      const d = Math.round(canvas.width * camSize);
      const px = camPos.x * canvas.width - d / 2;
      const py = camPos.y * canvas.height - d / 2;

      canvasCtx.save();
      canvasCtx.beginPath();
      if (camShape === "circle") {
        canvasCtx.arc(px + d / 2, py + d / 2, d / 2, 0, Math.PI * 2);
      } else {
        canvasCtx.roundRect(px, py, d, d * 0.75, 12);
      }
      canvasCtx.clip();

      const sa = cameraVideo.videoWidth / cameraVideo.videoHeight;
      let sx = 0, sy = 0, sw = cameraVideo.videoWidth, sh = cameraVideo.videoHeight;
      if (sa > 1) { sw = sh; sx = (cameraVideo.videoWidth - sw) / 2; }

      canvasCtx.translate(px + d, py);
      canvasCtx.scale(-1, 1);
      canvasCtx.drawImage(cameraVideo, sx, sy, sw, sh, 0, 0, d, d);
      canvasCtx.restore();

      canvasCtx.strokeStyle = "rgba(255,255,255,0.3)";
      canvasCtx.lineWidth = 3;
      canvasCtx.beginPath();
      if (camShape === "circle") canvasCtx.arc(px + d / 2, py + d / 2, d / 2, 0, Math.PI * 2);
      else canvasCtx.roundRect(px, py, d, d * 0.75, 12);
      canvasCtx.stroke();
    }

    animFrame = requestAnimationFrame(drawFrame);
  }

  function stopRecording() {
    // Capture thumbnail before stopping
    if (canvas) {
      canvas.toBlob((blob) => { thumbnailBlob = blob; }, "image/jpeg", 0.85);
    }
    mediaRecorder?.stop();
  }

  async function onRecordingStop() {
    cancelAnimationFrame(animFrame);
    if (drawInterval) { clearInterval(drawInterval); drawInterval = null; }
    const duration = (Date.now() - recordingStartTime) / 1000;
    const blob = new Blob(chunks, { type: "video/webm" });

    // Stop all streams
    screenStream?.getTracks().forEach((t) => t.stop());
    cameraStream?.getTracks().forEach((t) => t.stop());
    screenStream = null;
    cameraStream = null;
    screenVideo = null;
    cameraVideo = null;

    state = "uploading";
    render();

    const titleEl = shadow.getElementById("golge-title");
    const title = titleEl?.value || "";

    console.log("[GOLGE] Recording complete, size:", blob.size);

    try {
      // Convert blob to base64 in small chunks to avoid stack overflow
      const base64 = await blobToBase64(blob);

      console.log("[GOLGE] Base64 ready, length:", base64.length, "sending to background...");

      // Send to background service worker which has full network access
      const response = await chrome.runtime.sendMessage({
        type: "upload-base64",
        base64: base64,
        mimeType: "video/webm",
        title: title,
        duration: duration,
      });

      if (response && response.success) {
        console.log("[GOLGE] Upload success:", response.video.id);

        // Upload thumbnail
        if (thumbnailBlob) {
          const thumbBase64 = await blobToBase64(thumbnailBlob);
          chrome.runtime.sendMessage({
            type: "upload-thumb-base64",
            videoId: response.video.id,
            base64: thumbBase64,
            duration: duration,
          });
          thumbnailBlob = null;
        }
      } else {
        throw new Error((response && response.error) || "Upload failed");
      }
    } catch (err) {
      console.error("[GOLGE] Upload error:", err);

      // If extension context died, save the recording as a downloadable file
      // so the user doesn't lose their work
      if (err.message && err.message.includes("Extension context invalidated")) {
        console.log("[GOLGE] Extension was reloaded. Saving recording as file download...");
        downloadBlob(blob, "golge-recording-" + Date.now() + ".webm");
        alert("GOLGE extension was reloaded during recording.\nYour recording has been saved as a download.\nPlease refresh this page and try again.");
      } else {
        // Generic error — also offer download as fallback
        var shouldDownload = confirm("GOLGE upload failed: " + err.message + "\n\nWould you like to download the recording file instead?");
        if (shouldDownload) {
          downloadBlob(blob, "golge-recording-" + Date.now() + ".webm");
        }
      }
    }

    state = "idle";
    render();
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
  }

  // Convert blob to base64 without stack overflow (chunked approach)
  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        // result is "data:video/webm;base64,XXXXX"
        const dataUrl = reader.result;
        const commaIdx = dataUrl.indexOf(",");
        resolve(dataUrl.substring(commaIdx + 1));
      };
      reader.onerror = () => reject(new Error("Failed to read blob"));
      reader.readAsDataURL(blob);
    });
  }

  function cancelRecording() {
    clearTimeout(countdownTimer);
    cancelAnimationFrame(animFrame);
    if (drawInterval) { clearInterval(drawInterval); drawInterval = null; }
    screenStream?.getTracks().forEach((t) => t.stop());
    cameraStream?.getTracks().forEach((t) => t.stop());
    screenStream = null;
    cameraStream = null;
    mediaRecorder = null;
    state = "idle";
    render();
  }

  // ===== DEVICE ENUMERATION =====
  async function loadDevices(bodyEl) {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices.filter((d) => d.kind === "videoinput");
      const mics = devices.filter((d) => d.kind === "audioinput");

      const camSelect = bodyEl.querySelector(".device-row:first-of-type .device-select");
      const micSelect = bodyEl.querySelector(".device-row:last-of-type .device-select");

      if (camSelect && cams.length) {
        camSelect.innerHTML = cams.map((d, i) => `<option value="${d.deviceId}">${d.label || `Camera ${i + 1}`}</option>`).join("");
      }
      if (micSelect && mics.length) {
        micSelect.innerHTML = mics.map((d, i) => `<option value="${d.deviceId}">${d.label || `Mic ${i + 1}`}</option>`).join("");
      }
    } catch {}
  }

  // ===== HELPERS =====
  function togglePanel() {
    state = state === "panel" ? "idle" : "panel";
    render();
  }

  function el(tag, attrs = {}, html = "") {
    const e = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => {
      if (k === "onclick") e.addEventListener("click", v);
      else if (k === "class") e.className = v;
      else e.setAttribute(k, v);
    });
    if (html) e.innerHTML = html;
    return e;
  }

  // ===== LISTEN FOR MESSAGES =====
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    console.log("[GOLGE] Message received:", msg.type);

    if (msg.type === "toggle-widget") {
      togglePanel();
      sendResponse({ ok: true });
    }

    if (msg.type === "start-recording") {
      // Apply settings from popup — but DON'T start recording yet
      // getDisplayMedia requires a user gesture, so we show our panel with a "Go" button
      mode = msg.mode || mode;
      cameraOn = msg.cameraOn !== undefined ? msg.cameraOn : cameraOn;
      micOn = msg.micOn !== undefined ? msg.micOn : micOn;

      console.log("[GOLGE] Settings received. Showing start prompt...");

      // Show the panel so user can click "Start" (which provides the user gesture)
      state = "panel";
      render();
      sendResponse({ ok: true });
    }

    return true;
  });

  // ===== LOAD SETTINGS =====
  chrome.storage.sync.get({ quality: "1080p", mode: "screen-cam" }, (items) => {
    quality = items.quality;
    mode = items.mode;
  });

  // ===== INIT =====
  console.log("[GOLGE] Content script loaded on", window.location.href);
  render();
})();
