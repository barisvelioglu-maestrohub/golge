"use client";

import { useState, useCallback } from "react";

const EMOJIS = ["👍", "❤️", "😂", "🔥", "👏", "🎉"];

interface ReactionsProps {
  videoId: string;
  initialCounts: Record<string, number>;
}

export default function Reactions({ videoId, initialCounts }: ReactionsProps) {
  const [counts, setCounts] = useState<Record<string, number>>(initialCounts);
  const [animatingEmoji, setAnimatingEmoji] = useState<string | null>(null);

  const react = useCallback(async (emoji: string) => {
    setCounts((prev) => ({ ...prev, [emoji]: (prev[emoji] || 0) + 1 }));
    setAnimatingEmoji(emoji);
    setTimeout(() => setAnimatingEmoji(null), 300);
    await fetch(`/api/videos/${videoId}/reactions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emoji }),
    });
  }, [videoId]);

  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div className="flex items-center gap-2 flex-wrap">
      {EMOJIS.map((emoji) => {
        const count = counts[emoji] || 0;
        return (
          <button
            key={emoji}
            onClick={() => react(emoji)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm cursor-pointer transition-all duration-150 active:scale-[0.92] hover:scale-105 ${
              count > 0
                ? "border-accent/20 bg-accent-muted text-text-primary"
                : "border-border-default bg-surface-2 text-text-secondary hover:border-border-hover hover:bg-surface-3"
            }`}
          >
            <span className={animatingEmoji === emoji ? "animate-pop" : ""}>{emoji}</span>
            <span className="text-xs font-medium font-mono min-w-[1ch] text-center">{count}</span>
          </button>
        );
      })}
      {total > 0 && (
        <span className="text-xs text-text-tertiary ml-2">{total} reaction{total !== 1 ? "s" : ""}</span>
      )}
    </div>
  );
}
