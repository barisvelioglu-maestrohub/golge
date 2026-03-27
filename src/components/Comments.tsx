"use client";

import { useState } from "react";
import { fmtTime, timeAgo } from "@/lib/format";
import Button from "./ui/Button";
import Input from "./ui/Input";

interface Comment {
  id: number;
  video_id: string;
  author: string;
  body: string;
  timestamp: number | null;
  created_at: string;
}

interface CommentsProps {
  videoId: string;
  initialComments: Comment[];
  videoDuration: number | null;
}

export default function Comments({ videoId, initialComments }: CommentsProps) {
  const [comments, setComments] = useState<Comment[]>(initialComments);
  const [body, setBody] = useState("");
  const [author, setAuthor] = useState(() => {
    if (typeof window !== "undefined") return localStorage.getItem("golge-username") || "";
    return "";
  });
  const [useTimestamp, setUseTimestamp] = useState(false);
  const [timestampInput, setTimestampInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [newCommentId, setNewCommentId] = useState<number | null>(null);

  const parseTimestamp = (input: string): number | null => {
    if (!input.trim()) return null;
    const parts = input.split(":").map(Number);
    if (parts.some(isNaN)) return null;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return null;
  };

  const submit = async () => {
    if (!body.trim()) return;
    setSubmitting(true);

    if (author.trim()) {
      try { localStorage.setItem("golge-username", author.trim()); } catch {}
    }

    const timestamp = useTimestamp ? parseTimestamp(timestampInput) : null;
    const res = await fetch(`/api/videos/${videoId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ author: author.trim() || "Anonymous", body: body.trim(), timestamp }),
    });

    if (res.ok) {
      const comment = await res.json();
      setComments((prev) => [...prev, comment]);
      setNewCommentId(comment.id);
      setTimeout(() => setNewCommentId(null), 500);
      setBody("");
      setTimestampInput("");
    }
    setSubmitting(false);
  };

  const handleDelete = async (commentId: number) => {
    await fetch(`/api/videos/${videoId}/comments?commentId=${commentId}`, { method: "DELETE" });
    setComments((prev) => prev.filter((c) => c.id !== commentId));
  };

  const jumpToTimestamp = (ts: number) => {
    const video = document.querySelector("video");
    if (video) { video.currentTime = ts; video.play(); }
  };

  return (
    <div>
      <h2 className="text-text-primary font-semibold mb-4">
        Comments {comments.length > 0 && <span className="text-text-tertiary font-normal">({comments.length})</span>}
      </h2>

      {/* Comment form */}
      <div className="bg-surface-2 border border-border-default rounded-xl p-4 mb-6">
        {author && (
          <p className="text-xs text-text-tertiary mb-2">
            Commenting as <span className="text-text-secondary font-medium">{author}</span>
            <button onClick={() => setAuthor("")} className="ml-1.5 text-text-ghost hover:text-text-tertiary cursor-pointer transition-colors">(change)</button>
          </p>
        )}
        <div className="flex gap-3 mb-3">
          {!author && (
            <Input
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Your name"
              className="!w-36 flex-none"
            />
          )}
          <Input
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
            placeholder="Leave a comment..."
          />
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-text-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={useTimestamp}
                onChange={(e) => setUseTimestamp(e.target.checked)}
              />
              Add timestamp
            </label>
            {useTimestamp && (
              <Input
                value={timestampInput}
                onChange={(e) => setTimestampInput(e.target.value)}
                placeholder="0:30"
                className="!w-20 !py-1 !text-xs font-mono"
              />
            )}
          </div>

          <Button onClick={submit} disabled={!body.trim() || submitting} size="sm">
            {submitting ? "Posting..." : "Post"}
          </Button>
        </div>
      </div>

      {/* Comment list */}
      {comments.length === 0 ? (
        <p className="text-text-tertiary text-sm text-center py-8">No comments yet. Be the first!</p>
      ) : (
        <div className="space-y-4">
          {comments.map((comment) => (
            <div
              key={comment.id}
              className={`flex gap-3 group ${newCommentId === comment.id ? "animate-slide-up" : ""}`}
            >
              <div className="w-8 h-8 bg-surface-3 rounded-full flex items-center justify-center text-[10px] text-text-tertiary font-medium shrink-0 mt-0.5">
                {comment.author[0]?.toUpperCase() || "A"}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-text-primary text-sm font-medium">{comment.author}</span>
                  <span className="text-text-ghost text-xs">{timeAgo(comment.created_at)}</span>
                  {comment.timestamp !== null && (
                    <button
                      onClick={() => jumpToTimestamp(comment.timestamp!)}
                      className="text-accent hover:text-accent-hover text-xs font-mono cursor-pointer transition-colors"
                    >
                      {fmtTime(comment.timestamp)}
                    </button>
                  )}
                </div>
                <p className="text-text-secondary text-sm mt-0.5">{comment.body}</p>
              </div>

              <button
                onClick={() => handleDelete(comment.id)}
                className="opacity-0 group-hover:opacity-100 p-1 text-text-ghost hover:text-danger transition-all duration-150 cursor-pointer shrink-0"
                aria-label="Delete comment"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
