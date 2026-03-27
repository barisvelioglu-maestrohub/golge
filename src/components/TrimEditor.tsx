"use client";

import { useState, useRef, useEffect, useCallback } from "react";

interface TrimEditorProps {
  blob: Blob;
  onConfirm: (trimmedBlob: Blob, duration: number) => void;
  onCancel: () => void;
}

function fmtTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

export default function TrimEditor({ blob, onConfirm, onCancel }: TrimEditorProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [duration, setDuration] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [dragging, setDragging] = useState<"start" | "end" | null>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    const url = URL.createObjectURL(blob);
    setVideoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onMeta = () => { setDuration(v.duration); setTrimEnd(v.duration); };
    const onTime = () => {
      setCurrentTime(v.currentTime);
      if (v.currentTime >= trimEnd) { v.pause(); v.currentTime = trimStart; }
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    v.addEventListener("loadedmetadata", onMeta);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    return () => {
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
    };
  }, [trimStart, trimEnd]);

  const getTrackX = useCallback((e: MouseEvent | React.MouseEvent) => {
    const track = trackRef.current;
    if (!track || duration === 0) return 0;
    const rect = track.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * duration;
  }, [duration]);

  const handleMouseDown = useCallback((handle: "start" | "end") => {
    setDragging(handle);
  }, []);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: MouseEvent) => {
      const t = getTrackX(e);
      if (dragging === "start") {
        setTrimStart(Math.min(t, trimEnd - 0.5));
        if (videoRef.current) videoRef.current.currentTime = Math.min(t, trimEnd - 0.5);
      } else {
        setTrimEnd(Math.max(t, trimStart + 0.5));
        if (videoRef.current) videoRef.current.currentTime = Math.max(t, trimStart + 0.5);
      }
    };
    const onUp = () => setDragging(null);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [dragging, trimStart, trimEnd, getTrackX]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) { v.currentTime = Math.max(v.currentTime, trimStart); v.play(); }
    else v.pause();
  };

  const handleConfirm = async () => {
    const trimmedDuration = trimEnd - trimStart;

    // If no trimming needed, pass original blob
    if (trimStart < 0.5 && Math.abs(trimEnd - duration) < 0.5) {
      onConfirm(blob, trimmedDuration);
      return;
    }

    // Use MediaRecorder to re-encode the trimmed portion
    setProcessing(true);
    const v = videoRef.current!;
    v.currentTime = trimStart;
    v.muted = true;

    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const ctx = canvas.getContext("2d")!;

    const stream = canvas.captureStream(30);
    // Add audio from original
    const audioCtx = new AudioContext();
    const source = audioCtx.createMediaElementSource(v);
    const dest = audioCtx.createMediaStreamDestination();
    source.connect(dest);
    source.connect(audioCtx.destination);
    for (const t of dest.stream.getAudioTracks()) stream.addTrack(t);

    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
    const mr = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 });
    const chunks: Blob[] = [];
    mr.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

    mr.onstop = () => {
      const trimmed = new Blob(chunks, { type: "video/webm" });
      audioCtx.close();
      setProcessing(false);
      onConfirm(trimmed, trimmedDuration);
    };

    const drawFrame = () => {
      if (v.currentTime >= trimEnd || v.paused) {
        mr.stop();
        return;
      }
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
      requestAnimationFrame(drawFrame);
    };

    mr.start(100);
    await v.play();
    drawFrame();
  };

  const startPct = duration > 0 ? (trimStart / duration) * 100 : 0;
  const endPct = duration > 0 ? (trimEnd / duration) * 100 : 100;
  const playheadPct = duration > 0 ? (currentTime / duration) * 100 : 0;
  const trimmedDuration = trimEnd - trimStart;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center">
      <div className="w-full max-w-4xl mx-4">
        <h2 className="text-white text-lg font-semibold mb-4">Trim Recording</h2>

        {/* Video preview */}
        <div className="rounded-xl overflow-hidden bg-black mb-4">
          <video ref={videoRef} src={videoUrl} className="w-full" onClick={togglePlay} playsInline />
        </div>

        {/* Trim track */}
        <div className="mb-4">
          <div ref={trackRef} className="relative h-12 bg-gray-800 rounded-lg overflow-hidden cursor-pointer">
            {/* Dimmed areas */}
            <div className="absolute top-0 bottom-0 left-0 bg-black/60" style={{ width: `${startPct}%` }} />
            <div className="absolute top-0 bottom-0 right-0 bg-black/60" style={{ width: `${100 - endPct}%` }} />

            {/* Selected region */}
            <div
              className="absolute top-0 bottom-0 border-y-2 border-blue-500"
              style={{ left: `${startPct}%`, right: `${100 - endPct}%` }}
            />

            {/* Start handle */}
            <div
              className="absolute top-0 bottom-0 w-3 bg-blue-500 cursor-ew-resize flex items-center justify-center rounded-l hover:bg-blue-400"
              style={{ left: `${startPct}%` }}
              onMouseDown={() => handleMouseDown("start")}
            >
              <div className="w-0.5 h-4 bg-white/60 rounded" />
            </div>

            {/* End handle */}
            <div
              className="absolute top-0 bottom-0 w-3 bg-blue-500 cursor-ew-resize flex items-center justify-center rounded-r hover:bg-blue-400"
              style={{ left: `calc(${endPct}% - 12px)` }}
              onMouseDown={() => handleMouseDown("end")}
            >
              <div className="w-0.5 h-4 bg-white/60 rounded" />
            </div>

            {/* Playhead */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-white"
              style={{ left: `${playheadPct}%` }}
            />
          </div>

          {/* Times */}
          <div className="flex items-center justify-between mt-2 text-xs text-gray-400">
            <span>{fmtTime(trimStart)}</span>
            <span className="text-white font-medium">
              {fmtTime(trimmedDuration)} selected
              {trimStart > 0.5 || Math.abs(trimEnd - duration) > 0.5
                ? ` (trimmed ${fmtTime(duration - trimmedDuration)})`
                : ""}
            </span>
            <span>{fmtTime(trimEnd)}</span>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center justify-between">
          <button
            onClick={togglePlay}
            className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg cursor-pointer text-sm"
          >
            {playing ? "Pause" : "Preview"}
          </button>

          <div className="flex gap-3">
            <button
              onClick={onCancel}
              disabled={processing}
              className="px-5 py-2.5 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-white rounded-lg cursor-pointer"
            >
              Discard
            </button>
            <button
              onClick={handleConfirm}
              disabled={processing}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium rounded-lg cursor-pointer flex items-center gap-2"
            >
              {processing ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                  Trimming...
                </>
              ) : (
                "Upload & Share"
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
