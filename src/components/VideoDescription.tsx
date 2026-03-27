"use client";

import { useState } from "react";
import Button from "./ui/Button";

interface VideoDescriptionProps {
  videoId: string;
  initialDescription: string | null;
}

export default function VideoDescription({ videoId, initialDescription }: VideoDescriptionProps) {
  const [description, setDescription] = useState(initialDescription || "");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(description);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    await fetch(`/api/videos/${videoId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: draft.trim() }),
    });
    setDescription(draft.trim());
    setEditing(false);
    setSaving(false);
  };

  if (editing) {
    return (
      <div className="space-y-2 animate-fade-in">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add a description, notes, or agenda..."
          rows={4}
          autoFocus
          className="w-full px-3 py-2 bg-surface-3 border border-border-default rounded-lg text-sm text-text-primary placeholder-text-ghost focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent-muted resize-y transition-colors"
        />
        <div className="flex gap-2 justify-end">
          <Button variant="ghost" size="sm" onClick={() => { setEditing(false); setDraft(description); }}>Cancel</Button>
          <Button size="sm" onClick={save} disabled={saving}>{saving ? "Saving..." : "Save"}</Button>
        </div>
      </div>
    );
  }

  if (!description) {
    return (
      <button
        onClick={() => setEditing(true)}
        className="text-sm text-text-tertiary hover:text-text-secondary cursor-pointer transition-colors duration-150 flex items-center gap-1.5"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
        </svg>
        Add description or notes
      </button>
    );
  }

  return (
    <div
      onClick={() => { setDraft(description); setEditing(true); }}
      className="text-sm text-text-secondary whitespace-pre-wrap cursor-pointer hover:bg-surface-2/50 rounded-lg p-2 -m-2 transition-colors duration-150"
    >
      {description}
    </div>
  );
}
