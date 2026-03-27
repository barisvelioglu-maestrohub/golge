"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import ShareModal from "./ShareModal";

interface CommentMarker {
  timestamp: number;
  body: string;
  author: string;
}

interface VideoPlayerProps {
  id: string;
  title: string;
  createdAt: string;
  duration?: number | null;
  viewCount?: number;
  commentMarkers?: CommentMarker[];
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function fmtTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function VideoPlayer({ id, title, createdAt, viewCount, commentMarkers = [], duration: dbDuration }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [starred, setStarred] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState(title);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(dbDuration && dbDuration > 0 ? dbDuration : 0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // shareUrl removed — handled by ShareModal

  useEffect(() => {
    fetch(`/api/videos/${id}/star`).then((r) => r.json()).then((d) => setStarred(d.starred)).catch(() => {});
  }, [id]);

  const toggleStar = async () => {
    const res = await fetch(`/api/videos/${id}/star`, { method: "POST" });
    const { starred: s } = await res.json();
    setStarred(s);
  };

  const saveTitle = async () => {
    setEditingTitle(false);
    if (titleValue.trim() && titleValue !== title) {
      await fetch(`/api/videos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: titleValue.trim() }),
      });
    }
  };

  // Copy link handled by ShareModal

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play();
    else v.pause();
  }, []);

  const seek = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const v = videoRef.current;
    const bar = progressRef.current;
    if (!v || !bar) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    v.currentTime = ratio * v.duration;
  }, []);

  const changeSpeed = useCallback((s: number) => {
    if (videoRef.current) videoRef.current.playbackRate = s;
    setSpeed(s);
    setShowSpeedMenu(false);
    try { localStorage.setItem("golge-speed", String(s)); } catch {}
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else containerRef.current.requestFullscreen();
  }, []);

  const toggleMute = useCallback(() => {
    if (!videoRef.current) return;
    videoRef.current.muted = !videoRef.current.muted;
    setMuted(videoRef.current.muted);
  }, []);

  const changeVolume = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
    }
    setVolume(val);
    setMuted(val === 0);
  }, []);

  // Track view in localStorage for Recent page
  useEffect(() => {
    try {
      const history = JSON.parse(localStorage.getItem("golge-view-history") || "{}");
      history[id] = Date.now();
      localStorage.setItem("golge-view-history", JSON.stringify(history));
    } catch {}
  }, [id]);

  // Track watch progress for library cards
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const saveProgress = () => {
      if (!v.duration || !isFinite(v.duration)) return;
      const pct = Math.min(100, Math.round((v.currentTime / v.duration) * 100));
      try {
        const progress = JSON.parse(localStorage.getItem("golge-watch-progress") || "{}");
        progress[id] = Math.max(progress[id] || 0, pct);
        localStorage.setItem("golge-watch-progress", JSON.stringify(progress));
      } catch {}
    };
    v.addEventListener("timeupdate", saveProgress);
    return () => v.removeEventListener("timeupdate", saveProgress);
  }, [id]);

  // Restore preferred speed
  useEffect(() => {
    try {
      const saved = localStorage.getItem("golge-speed");
      if (saved) {
        const s = parseFloat(saved);
        if (SPEEDS.includes(s)) {
          setSpeed(s);
          if (videoRef.current) videoRef.current.playbackRate = s;
        }
      }
    } catch {}
  }, []);

  // Video event listeners
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;

    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onTime = () => setCurrentTime(v.currentTime);
    const updateDuration = () => {
      if (v.duration && isFinite(v.duration) && v.duration > 0) {
        setDuration(v.duration);
      }
      v.playbackRate = speed;
    };
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);

    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("loadedmetadata", updateDuration);
    v.addEventListener("durationchange", updateDuration);
    v.addEventListener("canplay", updateDuration);
    document.addEventListener("fullscreenchange", onFs);

    // If metadata already loaded
    if (v.duration && isFinite(v.duration)) setDuration(v.duration);

    return () => {
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("loadedmetadata", updateDuration);
      v.removeEventListener("durationchange", updateDuration);
      v.removeEventListener("canplay", updateDuration);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, [speed]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const v = videoRef.current;
      if (!v) return;

      switch (e.key) {
        case " ": case "k": e.preventDefault(); togglePlay(); break;
        case "ArrowLeft": e.preventDefault(); v.currentTime = Math.max(0, v.currentTime - 5); break;
        case "ArrowRight": e.preventDefault(); v.currentTime = Math.min(v.duration, v.currentTime + 5); break;
        case "ArrowUp": e.preventDefault(); v.volume = Math.min(1, v.volume + 0.1); setVolume(v.volume); break;
        case "ArrowDown": e.preventDefault(); v.volume = Math.max(0, v.volume - 0.1); setVolume(v.volume); break;
        case "f": e.preventDefault(); toggleFullscreen(); break;
        case "m": e.preventDefault(); toggleMute(); break;
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [togglePlay, toggleFullscreen, toggleMute]);

  // Auto-hide controls
  const resetHideTimer = useCallback(() => {
    setShowControls(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    if (playing) {
      hideTimerRef.current = setTimeout(() => setShowControls(false), 3000);
    }
  }, [playing]);

  useEffect(() => {
    resetHideTimer();
    return () => { if (hideTimerRef.current) clearTimeout(hideTimerRef.current); };
  }, [playing, resetHideTimer]);

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {/* Player */}
      <div
        ref={containerRef}
        className={`relative overflow-hidden bg-black group ${isFullscreen ? "w-full h-full" : "rounded-xl ring-1 ring-border-default shadow-xl"}`}
        onMouseMove={resetHideTimer}
        onMouseLeave={() => playing && setShowControls(false)}
      >
        <video
          ref={videoRef}
          src={`/api/videos/${id}`}
          className="w-full h-full object-contain cursor-pointer"
          onClick={togglePlay}
          preload="metadata"
          playsInline
        />

        {/* Big play button overlay */}
        {!playing && (
          <div
            className="absolute inset-0 flex items-center justify-center cursor-pointer"
            onClick={togglePlay}
          >
            <div className="w-16 h-16 bg-white/15 backdrop-blur-md rounded-full flex items-center justify-center hover:bg-white/25 transition-all duration-200 hover:scale-105 animate-scale-in shadow-xl">
              <svg className="w-8 h-8 text-white ml-1" fill="currentColor" viewBox="0 0 24 24">
                <path d="M8 5v14l11-7z" />
              </svg>
            </div>
          </div>
        )}

        {/* Controls bar */}
        <div
          className={`absolute bottom-0 left-0 right-0 glass-heavy pt-8 pb-3 px-4 transition-opacity duration-200 ${
            showControls ? "opacity-100" : "opacity-0"
          }`}
        >
          {/* Progress bar */}
          <div
            ref={progressRef}
            className="w-full h-1.5 bg-white/15 rounded-full cursor-pointer mb-3 group/progress hover:h-2.5 transition-all duration-150 relative"
            onClick={seek}
          >
            <div
              className="h-full bg-accent rounded-full relative"
              style={{ width: `${progress}%` }}
            >
              <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3.5 h-3.5 bg-accent rounded-full opacity-0 group-hover/progress:opacity-100 transition-all duration-150 shadow-glow-accent" />
            </div>
            {/* Comment timestamp markers */}
            {duration > 0 && commentMarkers.map((marker, i) => (
              <div
                key={i}
                className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 bg-accent rounded-full ring-2 ring-accent-glow z-10 hover:scale-150 transition-transform duration-150 cursor-pointer"
                style={{ left: `${(marker.timestamp / duration) * 100}%` }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (videoRef.current) { videoRef.current.currentTime = marker.timestamp; videoRef.current.play(); }
                }}
                title={`${marker.author}: ${marker.body}`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {/* Play/Pause */}
              <button onClick={togglePlay} className="text-white hover:text-white/80 cursor-pointer">
                {playing ? (
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" /></svg>
                ) : (
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
                )}
              </button>

              {/* Volume */}
              <div className="flex items-center gap-1.5 group/vol">
                <button onClick={toggleMute} className="text-white hover:text-white/80 cursor-pointer">
                  {muted || volume === 0 ? (
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" /></svg>
                  ) : (
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" /></svg>
                  )}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={muted ? 0 : volume}
                  onChange={changeVolume}
                  className="w-0 group-hover/vol:w-16 transition-all accent-white h-1 cursor-pointer"
                />
              </div>

              {/* Time */}
              <span className="text-white/70 text-xs font-mono">
                {fmtTime(currentTime)} / {fmtTime(duration)}
              </span>
            </div>

            <div className="flex items-center gap-3">
              {/* Speed */}
              <div className="relative">
                <button
                  onClick={() => setShowSpeedMenu(!showSpeedMenu)}
                  className="text-white/70 hover:text-white text-xs font-medium px-2 py-1 rounded hover:bg-white/10 cursor-pointer"
                >
                  {speed}x
                </button>
                {showSpeedMenu && (
                  <div className="absolute bottom-full right-0 mb-2 glass-heavy rounded-lg shadow-xl overflow-hidden animate-slide-down">
                    {SPEEDS.map((s) => (
                      <button
                        key={s}
                        onClick={() => changeSpeed(s)}
                        className={`block w-full px-4 py-1.5 text-xs text-left cursor-pointer hover:bg-surface-4 transition-colors ${
                          speed === s ? "text-accent font-medium" : "text-text-secondary"
                        }`}
                      >
                        {s}x
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Fullscreen */}
              <button onClick={toggleFullscreen} className="text-white/70 hover:text-white cursor-pointer">
                {isFullscreen ? (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Video info */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          {editingTitle ? (
            <input
              type="text"
              value={titleValue}
              onChange={(e) => setTitleValue(e.target.value)}
              onBlur={saveTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveTitle();
                if (e.key === "Escape") { setEditingTitle(false); setTitleValue(title); }
              }}
              autoFocus
              className="text-xl font-semibold text-text-primary bg-surface-3 border border-accent rounded-lg px-2 py-1 w-full focus:outline-none"
            />
          ) : (
            <h1
              className="text-xl font-semibold text-text-primary cursor-pointer hover:text-accent transition-colors duration-150"
              onDoubleClick={() => setEditingTitle(true)}
            >
              {titleValue}
            </h1>
          )}
          <div className="flex items-center gap-3 mt-1">
            <p className="text-sm text-gray-400">
              {new Date(createdAt).toLocaleDateString("en-US", {
                year: "numeric",
                month: "long",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
            {viewCount !== undefined && (
              <span className="text-sm text-gray-500">{viewCount} view{viewCount !== 1 ? "s" : ""}</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={toggleStar}
            className={`p-2 rounded-lg border transition-all duration-150 cursor-pointer active:scale-[0.95] ${
              starred
                ? "border-warning/30 bg-warning-muted text-warning"
                : "border-border-default text-text-tertiary hover:text-warning hover:border-border-hover"
            }`}
            title={starred ? "Unstar" : "Star"}
          >
            <svg className="w-5 h-5" fill={starred ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
            </svg>
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); setShowShareModal(true); }}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded-lg transition-colors shrink-0 cursor-pointer flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z" />
            </svg>
            Share
          </button>
        </div>
      </div>

      {/* Keyboard shortcuts hint */}
      <div className="flex flex-wrap gap-3 text-xs text-text-tertiary">
        <span><kbd className="px-1.5 py-0.5 bg-surface-3 border border-border-default rounded text-text-secondary font-mono text-[10px]">Space</kbd> play/pause</span>
        <span><kbd className="px-1.5 py-0.5 bg-surface-3 border border-border-default rounded text-text-secondary font-mono text-[10px]">←</kbd><kbd className="px-1.5 py-0.5 bg-surface-3 border border-border-default rounded text-text-secondary font-mono text-[10px] ml-0.5">→</kbd> seek 5s</span>
        <span><kbd className="px-1.5 py-0.5 bg-surface-3 border border-border-default rounded text-text-secondary font-mono text-[10px]">F</kbd> fullscreen</span>
        <span><kbd className="px-1.5 py-0.5 bg-surface-3 border border-border-default rounded text-text-secondary font-mono text-[10px]">M</kbd> mute</span>
      </div>

      <ShareModal videoId={id} isOpen={showShareModal} onClose={() => setShowShareModal(false)} />
    </div>
  );
}
