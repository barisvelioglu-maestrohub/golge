"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import CameraBubble from "./CameraBubble";
import TrimEditor from "./TrimEditor";

type RecordingMode = "screen-cam" | "screen" | "camera";
type RecordingState = "idle" | "setup" | "countdown" | "recording";
type CamShape = "circle" | "rounded";

interface DeviceInfo {
  deviceId: string;
  label: string;
}

const QUALITY_OPTIONS = [
  { key: "1080p", label: "1080p", width: 1920, height: 1080, fps: 30, bitrate: 8_000_000 },
  { key: "720p", label: "720p", width: 1280, height: 720, fps: 30, bitrate: 4_000_000 },
  { key: "4k", label: "4K", width: 3840, height: 2160, fps: 30, bitrate: 20_000_000 },
];

const PIP_SIZE_MIN = 0.08;
const PIP_SIZE_MAX = 0.4;
const PIP_SCROLL_STEP = 0.02;

export default function RecordingWidget() {
  const router = useRouter();

  // Panel state
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<RecordingMode>("screen-cam");
  const [quality, setQuality] = useState("1080p");
  const [camShape, setCamShape] = useState<CamShape>("circle");
  const [state, setState] = useState<RecordingState>("idle");
  const [countdown, setCountdown] = useState(0);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showTrim, setShowTrim] = useState(false);
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);

  // Device selection
  const [cameras, setCameras] = useState<DeviceInfo[]>([]);
  const [mics, setMics] = useState<DeviceInfo[]>([]);
  const [selectedCamera, setSelectedCamera] = useState("");
  const [selectedMic, setSelectedMic] = useState("");
  const [cameraOn, setCameraOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [showBubble, setShowBubble] = useState(true);

  // Camera streams for bubble display
  const [previewCamStream, setPreviewCamStream] = useState<MediaStream | null>(null);
  const [activeCamStream, setActiveCamStream] = useState<MediaStream | null>(null);
  const previewCamRef = useRef<MediaStream | null>(null);

  // Refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const animFrameRef = useRef<number>(0);
  const recordedBlobRef = useRef<Blob | null>(null);
  const pendingStartRef = useRef(false);
  const recordingStartRef = useRef<number>(0);

  // Camera PiP state (using refs for perf)
  const camPosRef = useRef({ x: 0.85, y: 0.82 });
  const camSizeRef = useRef(0.18);
  const camShapeRef = useRef<CamShape>("circle");
  const isDraggingRef = useRef(false);
  const dragOffsetRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    camShapeRef.current = camShape;
  }, [camShape]);

  // Enumerate devices on mount
  useEffect(() => {
    async function loadDevices() {
      try {
        // Need a brief getUserMedia to get labels
        const tempStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
        tempStream.getTracks().forEach((t) => t.stop());

        const devices = await navigator.mediaDevices.enumerateDevices();
        const cams = devices
          .filter((d) => d.kind === "videoinput")
          .map((d) => ({ deviceId: d.deviceId, label: d.label || `Camera ${d.deviceId.slice(0, 4)}` }));
        const microphones = devices
          .filter((d) => d.kind === "audioinput")
          .map((d) => ({ deviceId: d.deviceId, label: d.label || `Mic ${d.deviceId.slice(0, 4)}` }));

        setCameras(cams);
        setMics(microphones);
        if (cams.length) setSelectedCamera(cams[0].deviceId);
        if (microphones.length) setSelectedMic(microphones[0].deviceId);
      } catch {
        // Permissions denied — will work without labels
      }
    }
    if (isOpen) loadDevices();
  }, [isOpen]);

  // Start/stop preview camera bubble
  useEffect(() => {
    const shouldShow = isOpen && cameraOn && mode !== "screen" && state === "idle" && showBubble;

    if (shouldShow) {
      const startPreview = async () => {
        // Don't restart if already running
        if (previewCamRef.current) return;
        try {
          const constraints: MediaStreamConstraints = {
            video: selectedCamera ? { deviceId: { exact: selectedCamera }, width: 640, height: 480 } : { width: 640, height: 480 },
            audio: false,
          };
          const stream = await navigator.mediaDevices.getUserMedia(constraints);
          previewCamRef.current = stream;
          setPreviewCamStream(stream);
        } catch {
          // Camera unavailable
        }
      };
      startPreview();
    } else {
      if (previewCamRef.current) {
        previewCamRef.current.getTracks().forEach((t) => t.stop());
        previewCamRef.current = null;
        setPreviewCamStream(null);
      }
    }
  }, [isOpen, cameraOn, mode, state, showBubble, selectedCamera]);

  // Cleanup preview on unmount
  useEffect(() => {
    return () => {
      previewCamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const stopAllStreams = useCallback(() => {
    cancelAnimationFrame(animFrameRef.current);
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    cameraStreamRef.current = null;
    setActiveCamStream(null);
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
      screenVideoRef.current = null;
    }
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = null;
      cameraVideoRef.current = null;
    }
  }, []);

  // --- Canvas compositing ---
  const getPipRect = useCallback(() => {
    const canvas = canvasRef.current;
    const camVid = cameraVideoRef.current;
    if (!canvas || !camVid) return null;

    const diameter = Math.round(canvas.width * camSizeRef.current);
    let pipW: number, pipH: number;
    if (camShapeRef.current === "circle") {
      pipW = diameter;
      pipH = diameter;
    } else {
      pipW = diameter;
      pipH = Math.round(diameter * (camVid.videoHeight / camVid.videoWidth));
    }

    return {
      x: camPosRef.current.x * canvas.width - pipW / 2,
      y: camPosRef.current.y * canvas.height - pipH / 2,
      w: pipW,
      h: pipH,
    };
  }, []);

  const canvasCoords = useCallback((e: MouseEvent | React.MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { cx: 0, cy: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      cx: (e.clientX - rect.left) * (canvas.width / rect.width),
      cy: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }, []);

  const isInsidePip = useCallback(
    (cx: number, cy: number) => {
      const pip = getPipRect();
      if (!pip) return false;
      if (camShapeRef.current === "circle") {
        const r = pip.w / 2;
        return (cx - pip.x - r) ** 2 + (cy - pip.y - r) ** 2 <= r * r;
      }
      return cx >= pip.x && cx <= pip.x + pip.w && cy >= pip.y && cy <= pip.y + pip.h;
    },
    [getPipRect]
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const { cx, cy } = canvasCoords(e.nativeEvent);
      if (isInsidePip(cx, cy)) {
        isDraggingRef.current = true;
        const canvas = canvasRef.current!;
        dragOffsetRef.current = {
          x: cx / canvas.width - camPosRef.current.x,
          y: cy / canvas.height - camPosRef.current.y,
        };
        e.preventDefault();
      }
    },
    [canvasCoords, isInsidePip]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const { cx, cy } = canvasCoords(e.nativeEvent);
      canvas.style.cursor = isInsidePip(cx, cy) || isDraggingRef.current
        ? isDraggingRef.current ? "grabbing" : "grab"
        : "default";
      if (!isDraggingRef.current) return;
      camPosRef.current = {
        x: Math.max(0.05, Math.min(0.95, cx / canvas.width - dragOffsetRef.current.x)),
        y: Math.max(0.05, Math.min(0.95, cy / canvas.height - dragOffsetRef.current.y)),
      };
    },
    [canvasCoords, isInsidePip]
  );

  const handleMouseUp = useCallback(() => {
    isDraggingRef.current = false;
  }, []);

  const handleWheel = useCallback(
    (e: React.WheelEvent<HTMLCanvasElement>) => {
      const { cx, cy } = canvasCoords(e.nativeEvent);
      if (!isInsidePip(cx, cy)) return;
      e.preventDefault();
      camSizeRef.current = Math.max(
        PIP_SIZE_MIN,
        Math.min(PIP_SIZE_MAX, camSizeRef.current + (e.deltaY > 0 ? -PIP_SCROLL_STEP : PIP_SCROLL_STEP))
      );
    },
    [canvasCoords, isInsidePip]
  );

  const drawComposite = useCallback(() => {
    const canvas = canvasRef.current;
    const screenVid = screenVideoRef.current;
    if (!canvas || !screenVid) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Screen (or black background for camera-only)
    if (screenVid.videoWidth) {
      ctx.drawImage(screenVid, 0, 0, canvas.width, canvas.height);
    } else {
      ctx.fillStyle = "#111";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    const camVid = cameraVideoRef.current;
    if (camVid && camVid.readyState >= 2) {
      const pip = getPipRect();
      if (pip) {
        const { x: px, y: py, w: pw, h: ph } = pip;

        ctx.save();
        ctx.beginPath();
        if (camShapeRef.current === "circle") {
          ctx.arc(px + pw / 2, py + ph / 2, pw / 2, 0, Math.PI * 2);
        } else {
          ctx.roundRect(px, py, pw, ph, 12);
        }
        ctx.clip();

        const srcA = camVid.videoWidth / camVid.videoHeight;
        const dstA = pw / ph;
        let sx = 0, sy = 0, sw = camVid.videoWidth, sh = camVid.videoHeight;
        if (srcA > dstA) { sw = camVid.videoHeight * dstA; sx = (camVid.videoWidth - sw) / 2; }
        else { sh = camVid.videoWidth / dstA; sy = (camVid.videoHeight - sh) / 2; }

        ctx.translate(px + pw, py);
        ctx.scale(-1, 1);
        ctx.drawImage(camVid, sx, sy, sw, sh, 0, 0, pw, ph);
        ctx.restore();

        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.5)";
        ctx.shadowBlur = 10;
        ctx.strokeStyle = "rgba(255,255,255,0.4)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        if (camShapeRef.current === "circle") {
          ctx.arc(px + pw / 2, py + ph / 2, pw / 2, 0, Math.PI * 2);
        } else {
          ctx.roundRect(px, py, pw, ph, 12);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    animFrameRef.current = requestAnimationFrame(drawComposite);
  }, [getPipRect]);

  // --- Recording flow ---
  const startSetup = useCallback(async () => {
    setError(null);
    const q = QUALITY_OPTIONS.find((o) => o.key === quality) || QUALITY_OPTIONS[0];
    const hasScreen = mode !== "camera";
    const hasCam = mode !== "screen";

    try {
      if (hasScreen) {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: { width: { ideal: q.width }, height: { ideal: q.height }, frameRate: { ideal: q.fps } },
          audio: true,
        });
        screenStreamRef.current = screenStream;
        screenStream.getVideoTracks()[0].onended = () => {
          if (mediaRecorderRef.current?.state === "recording") {
            mediaRecorderRef.current.stop();
          } else {
            stopAllStreams();
            setState("idle");
          }
        };
        const sv = document.createElement("video");
        sv.srcObject = screenStream;
        sv.muted = true;
        sv.playsInline = true;
        await sv.play();
        screenVideoRef.current = sv;
      }

      // Stop preview camera before starting recording camera
      if (previewCamRef.current) {
        previewCamRef.current.getTracks().forEach((t) => t.stop());
        previewCamRef.current = null;
        setPreviewCamStream(null);
      }

      if (hasCam && cameraOn) {
        const constraints: MediaStreamConstraints = {
          video: selectedCamera ? { deviceId: { exact: selectedCamera }, width: 640, height: 480 } : { width: 640, height: 480 },
          audio: micOn && selectedMic ? { deviceId: { exact: selectedMic } } : micOn,
        };
        const camStream = await navigator.mediaDevices.getUserMedia(constraints);
        cameraStreamRef.current = camStream;
        const cv = document.createElement("video");
        cv.srcObject = camStream;
        cv.muted = true;
        cv.playsInline = true;
        await cv.play();
        cameraVideoRef.current = cv;
        setActiveCamStream(camStream);
      }

      setIsOpen(false);
      setCountdown(3);
      setState("countdown");
    } catch (err) {
      stopAllStreams();
      setError(err instanceof Error ? err.message : "Failed to start");
    }
  }, [mode, quality, cameraOn, micOn, selectedCamera, selectedMic, stopAllStreams]);

  // Setup canvas once mounted, keep draw loop running through setup → countdown → recording
  const canvasInitializedRef = useRef(false);

  useEffect(() => {
    const isCanvasActive = state === "countdown" || state === "recording";
    if (!isCanvasActive) {
      canvasInitializedRef.current = false;
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    // Only set canvas dimensions once (on setup)
    if (!canvasInitializedRef.current) {
      canvasInitializedRef.current = true;
      const q = QUALITY_OPTIONS.find((o) => o.key === quality) || QUALITY_OPTIONS[0];
      if (screenStreamRef.current) {
        const s = screenStreamRef.current.getVideoTracks()[0].getSettings();
        canvas.width = s.width || q.width;
        canvas.height = s.height || q.height;
      } else {
        canvas.width = q.width;
        canvas.height = q.height;
      }

      if (mode === "camera") {
        camPosRef.current = { x: 0.5, y: 0.5 };
        camSizeRef.current = 0.4;
      }
    }

    // Start draw loop
    animFrameRef.current = requestAnimationFrame(drawComposite);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [state, quality, mode, drawComposite]);

  useEffect(() => {
    if (state !== "countdown") return;
    if (countdown <= 0) {
      pendingStartRef.current = true;
      setState("recording");
      return;
    }
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [state, countdown]);

  // Start MediaRecorder
  useEffect(() => {
    if (state !== "recording" || !pendingStartRef.current) return;
    pendingStartRef.current = false;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const q = QUALITY_OPTIONS.find((o) => o.key === quality) || QUALITY_OPTIONS[0];
    const canvasStream = canvas.captureStream(q.fps);

    // Add audio
    const screenAudio = screenStreamRef.current?.getAudioTracks() || [];
    const camAudio = cameraStreamRef.current?.getAudioTracks() || [];
    for (const t of screenAudio) canvasStream.addTrack(t);
    if (screenAudio.length === 0) for (const t of camAudio) canvasStream.addTrack(t);

    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
    const mr = new MediaRecorder(canvasStream, { mimeType, videoBitsPerSecond: q.bitrate });
    mediaRecorderRef.current = mr;
    chunksRef.current = [];

    mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
    mr.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: "video/webm" });
      recordedBlobRef.current = blob;
      stopAllStreams();
      setState("idle");
      setIsOpen(false);
      // Show trim editor
      setPendingBlob(blob);
      setShowTrim(true);
    };

    if (screenStreamRef.current) {
      screenStreamRef.current.getVideoTracks()[0].onended = () => mr.stop();
    }

    recordingStartRef.current = Date.now();
    mr.start(1000);
  }, [state, quality, drawComposite, stopAllStreams]);

  const capturedThumbnailRef = useRef<Blob | null>(null);

  const stopRecording = useCallback(() => {
    // Capture thumbnail from canvas before stopping
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.toBlob((blob) => {
        capturedThumbnailRef.current = blob;
      }, "image/jpeg", 0.85);
    }
    mediaRecorderRef.current?.stop();
  }, []);

  const cancelSetup = useCallback(() => {
    stopAllStreams();
    setCountdown(0);
    setState("idle");
  }, [stopAllStreams]);

  const uploadBlob = async (blob: Blob, overrideDuration?: number) => {
    setIsUploading(true);
    setShowTrim(false);
    setPendingBlob(null);
    const duration = overrideDuration ?? (Date.now() - recordingStartRef.current) / 1000;

    const formData = new FormData();
    formData.append("file", blob, "recording.webm");
    formData.append("title", title || "Untitled Recording");
    formData.append("duration", String(duration));
    try {
      const res = await fetch("/api/videos", { method: "POST", body: formData });
      if (!res.ok) throw new Error("Upload failed");
      const video = await res.json();

      // Upload thumbnail in background
      if (capturedThumbnailRef.current) {
        const thumbForm = new FormData();
        thumbForm.append("thumbnail", capturedThumbnailRef.current, "thumb.jpg");
        thumbForm.append("duration", String(duration));
        fetch(`/api/videos/${video.id}/thumbnail`, { method: "POST", body: thumbForm }).catch(() => {});
        capturedThumbnailRef.current = null;
      }

      setIsUploading(false);
      setTitle("");
      router.push(`/watch/${video.id}`);
    } catch {
      setIsUploading(false);
      setError("Upload failed");
    }
  };

  const showCam = mode !== "screen" && cameraOn;
  const isActive = state === "countdown" || state === "recording";

  return (
    <>
      {/* Trim editor */}
      {showTrim && pendingBlob && (
        <TrimEditor
          blob={pendingBlob}
          onConfirm={(trimmedBlob, duration) => uploadBlob(trimmedBlob, duration)}
          onCancel={() => { setShowTrim(false); setPendingBlob(null); }}
        />
      )}

      {/* Hidden canvas for compositing — never visible */}
      {isActive && (
        <canvas ref={canvasRef} className="fixed -left-[9999px] -top-[9999px]" />
      )}

      {/* Camera bubble — visible in idle (preview) and during countdown/recording */}
      <CameraBubble
        stream={isActive ? activeCamStream : previewCamStream}
        visible={(isOpen && state === "idle" && showBubble && showCam) || (isActive && showCam)}
        onClose={() => setShowBubble(false)}
      />

      {/* Countdown overlay — on top of the page, not fullscreen black */}
      {state === "countdown" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
          <div className="flex items-center gap-6 pointer-events-auto">
            {/* Cancel button */}
            <button
              onClick={cancelSetup}
              className="w-16 h-16 bg-gray-800/80 hover:bg-gray-700 rounded-full flex items-center justify-center cursor-pointer backdrop-blur-sm border border-gray-600 shadow-xl transition-colors"
              title="Cancel"
            >
              <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            {/* Countdown number */}
            <div className="w-28 h-28 bg-blue-500 rounded-full flex items-center justify-center shadow-2xl shadow-blue-500/30">
              <span key={countdown} className="text-6xl font-bold text-white animate-ping-once">
                {countdown}
              </span>
            </div>

            {/* Skip button */}
            <button
              onClick={() => { setCountdown(0); }}
              className="w-16 h-16 bg-gray-800/80 hover:bg-gray-700 rounded-full flex items-center justify-center cursor-pointer backdrop-blur-sm border border-gray-600 shadow-xl transition-colors"
              title="Skip countdown"
            >
              <svg className="w-6 h-6 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M5 5v14l11-7z" /><rect x="17" y="5" width="2" height="14" rx="1" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Recording controls — bottom bar */}
      {state === "recording" && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-gray-900/90 backdrop-blur-sm border border-gray-700 rounded-full px-4 py-2 shadow-2xl">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse" />
            <span className="text-white text-sm font-medium">Recording</span>
          </div>
          <div className="w-px h-5 bg-gray-700" />
          <button
            onClick={stopRecording}
            className="flex items-center gap-2 px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-full cursor-pointer transition-colors"
          >
            <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 16 16"><rect x="3" y="3" width="10" height="10" rx="1" /></svg>
            Stop
          </button>
        </div>
      )}

      {/* Uploading overlay */}
      {isUploading && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center">
          <div className="bg-gray-800 rounded-2xl p-8 text-center">
            <div className="w-8 h-8 border-2 border-white/20 border-t-white rounded-full animate-spin mx-auto mb-4" />
            <p className="text-white font-medium">Uploading recording...</p>
          </div>
        </div>
      )}

      {/* Floating trigger button */}
      <button
        onClick={() => { setIsOpen(!isOpen); setShowBubble(true); }}
        className="fixed bottom-6 right-6 z-40 w-14 h-14 bg-red-600 hover:bg-red-700 rounded-full shadow-lg flex items-center justify-center transition-all cursor-pointer hover:scale-105"
      >
        {isOpen ? (
          <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        ) : (
          <svg className="w-6 h-6 text-white" fill="currentColor" viewBox="0 0 24 24">
            <path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z" />
          </svg>
        )}
      </button>

      {/* Floating panel */}
      {isOpen && (
        <div className="fixed bottom-24 right-6 z-40 w-80 bg-gray-900 border border-gray-700 rounded-2xl shadow-2xl overflow-hidden">
          {error && (
            <div className="px-4 pt-3">
              <div className="p-2 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-xs">
                {error}
              </div>
            </div>
          )}

          {/* Mode tabs */}
          <div className="flex border-b border-gray-800">
            {([
              { key: "screen-cam" as RecordingMode, icon: "🖥️+📷", label: "Screen + Cam" },
              { key: "screen" as RecordingMode, icon: "🖥️", label: "Screen" },
              { key: "camera" as RecordingMode, icon: "📷", label: "Camera" },
            ]).map((m) => (
              <button
                key={m.key}
                onClick={() => setMode(m.key)}
                className={`flex-1 py-3 text-xs font-medium text-center cursor-pointer transition-colors ${
                  mode === m.key
                    ? "text-white border-b-2 border-blue-500 bg-gray-800/50"
                    : "text-gray-400 hover:text-gray-300"
                }`}
              >
                <span className="block text-lg mb-0.5">{m.icon}</span>
                {m.label}
              </button>
            ))}
          </div>

          <div className="p-4 space-y-3">
            {/* Quality */}
            <div>
              <label className="text-xs text-gray-400 mb-1 block">Quality</label>
              <div className="flex gap-1.5">
                {QUALITY_OPTIONS.map((q) => (
                  <button
                    key={q.key}
                    onClick={() => setQuality(q.key)}
                    className={`flex-1 py-1.5 text-xs rounded-lg cursor-pointer transition-colors ${
                      quality === q.key
                        ? "bg-blue-600 text-white"
                        : "bg-gray-800 text-gray-400 hover:bg-gray-700"
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Camera selector */}
            {mode !== "screen" && (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <span className="text-sm">📷</span>
                  <select
                    value={selectedCamera}
                    onChange={(e) => setSelectedCamera(e.target.value)}
                    disabled={!cameraOn}
                    className="bg-gray-800 text-gray-300 text-xs rounded-lg px-2 py-1.5 flex-1 min-w-0 truncate border border-gray-700 disabled:opacity-40"
                  >
                    {cameras.map((c) => (
                      <option key={c.deviceId} value={c.deviceId}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  onClick={() => setCameraOn(!cameraOn)}
                  className={`ml-2 px-2.5 py-1 text-xs rounded-full font-medium cursor-pointer ${
                    cameraOn ? "bg-green-600 text-white" : "bg-gray-700 text-gray-400"
                  }`}
                >
                  {cameraOn ? "On" : "Off"}
                </button>
              </div>
            )}

            {/* Mic selector */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <span className="text-sm">🎙️</span>
                <select
                  value={selectedMic}
                  onChange={(e) => setSelectedMic(e.target.value)}
                  disabled={!micOn}
                  className="bg-gray-800 text-gray-300 text-xs rounded-lg px-2 py-1.5 flex-1 min-w-0 truncate border border-gray-700 disabled:opacity-40"
                >
                  {mics.map((m) => (
                    <option key={m.deviceId} value={m.deviceId}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                onClick={() => setMicOn(!micOn)}
                className={`ml-2 px-2.5 py-1 text-xs rounded-full font-medium cursor-pointer ${
                  micOn ? "bg-green-600 text-white" : "bg-gray-700 text-gray-400"
                }`}
              >
                {micOn ? "On" : "Off"}
              </button>
            </div>

            {/* Title */}
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Recording title (optional)"
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white text-xs placeholder-gray-500 focus:outline-none focus:border-blue-500"
            />

            {/* Start button */}
            <button
              onClick={startSetup}
              className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-medium rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="10" />
              </svg>
              Start recording
            </button>
          </div>
        </div>
      )}
    </>
  );
}
