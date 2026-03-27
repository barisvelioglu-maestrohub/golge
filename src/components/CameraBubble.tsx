"use client";

import { useRef, useEffect, useState, useCallback } from "react";

type BubbleSize = "small" | "medium" | "large";

interface CameraBubbleProps {
  stream: MediaStream | null;
  visible: boolean;
  onClose: () => void;
}

const SIZES: Record<BubbleSize, number> = {
  small: 140,
  medium: 240,
  large: 360,
};

export default function CameraBubble({ stream, visible, onClose }: CameraBubbleProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<BubbleSize>("medium");
  const [showToolbar, setShowToolbar] = useState(false);

  // Drag state
  const [position, setPosition] = useState({ x: 32, y: -1 }); // -1 = bottom-aligned
  const isDragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const posStart = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  // Initialize bottom position
  useEffect(() => {
    if (position.y === -1) {
      setPosition((p) => ({ ...p, y: window.innerHeight - SIZES[size] - 120 }));
    }
  }, [position.y, size]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    isDragging.current = true;
    dragStart.current = { x: e.clientX, y: e.clientY };
    posStart.current = { ...position };
    e.preventDefault();
  }, [position]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging.current) return;
      setPosition({
        x: posStart.current.x + (e.clientX - dragStart.current.x),
        y: posStart.current.y + (e.clientY - dragStart.current.y),
      });
    };
    const handleMouseUp = () => {
      isDragging.current = false;
    };
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, []);

  if (!visible || !stream) return null;

  const diameter = SIZES[size];

  return (
    <div
      ref={bubbleRef}
      className="fixed z-50 group"
      style={{ left: position.x, top: position.y }}
      onMouseEnter={() => setShowToolbar(true)}
      onMouseLeave={() => setShowToolbar(false)}
    >
      {/* Camera circle */}
      <div
        className="rounded-full overflow-hidden border-4 border-white/20 shadow-2xl cursor-grab active:cursor-grabbing"
        style={{ width: diameter, height: diameter }}
        onMouseDown={handleMouseDown}
      >
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          className="w-full h-full object-cover scale-x-[-1]"
        />
      </div>

      {/* Size label */}
      <div className="absolute left-1/2 -translate-x-1/2 -bottom-7">
        <span className="text-xs text-white bg-gray-800/90 px-2.5 py-1 rounded-full capitalize">
          {size}
        </span>
      </div>

      {/* Toolbar */}
      {showToolbar && (
        <div className="absolute left-1/2 -translate-x-1/2 -bottom-14 flex items-center gap-1 bg-gray-800 rounded-full px-2 py-1.5 shadow-xl border border-gray-700">
          {/* Close */}
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-gray-400 hover:text-white hover:bg-gray-700 cursor-pointer transition-colors"
            title="Hide camera"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          <div className="w-px h-4 bg-gray-700 mx-0.5" />

          {/* Size options */}
          {(["small", "medium", "large"] as BubbleSize[]).map((s) => (
            <button
              key={s}
              onClick={() => setSize(s)}
              className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                size === s ? "bg-white text-gray-900" : "text-gray-400 hover:text-white hover:bg-gray-700"
              }`}
              title={s}
            >
              <div
                className="rounded-full bg-current"
                style={{
                  width: s === "small" ? 8 : s === "medium" ? 12 : 16,
                  height: s === "small" ? 8 : s === "medium" ? 12 : 16,
                }}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
