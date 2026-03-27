"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { formatDuration, formatSize, timeAgo } from "@/lib/format";
import { VideoCardSkeleton } from "./ui/Skeleton";
import Badge from "./ui/Badge";
import Button from "./ui/Button";
import EmptyState from "./ui/EmptyState";

interface Video {
  id: string;
  title: string;
  mime_type: string;
  size: number;
  duration: number | null;
  has_thumbnail: number;
  created_at: string;
  url: string;
}

type SortKey = "newest" | "oldest" | "name" | "duration";

interface VideoListProps {
  searchQuery?: string;
}

function getProfileInitials(): string {
  try {
    const p = JSON.parse(localStorage.getItem("golge-profile") || "{}");
    return p.initials || "U";
  } catch { return "U"; }
}

export default function VideoList({ searchQuery = "" }: VideoListProps) {
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState<SortKey>("newest");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [starredIds, setStarredIds] = useState<Set<string>>(new Set());
  const [watchProgress, setWatchProgress] = useState<Record<string, number>>({});
  const [initials, setInitials] = useState("U");

  useEffect(() => {
    fetch("/api/videos").then((r) => r.json()).then(setVideos).finally(() => setLoading(false));
    fetch("/api/stars").then((r) => r.json()).then((ids: string[]) => setStarredIds(new Set(ids))).catch(() => {});
    try { setWatchProgress(JSON.parse(localStorage.getItem("golge-watch-progress") || "{}")); } catch {}
    setInitials(getProfileInitials());
  }, []);

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm("Delete this recording?")) return;
    await fetch(`/api/videos/${id}`, { method: "DELETE" });
    setVideos((prev) => prev.filter((v) => v.id !== id));
  };

  const toggleStar = async (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    const wasStarred = starredIds.has(id);
    setStarredIds((prev) => {
      const next = new Set(prev);
      wasStarred ? next.delete(id) : next.add(id);
      return next;
    });
    const res = await fetch(`/api/videos/${id}/star`, { method: "POST" });
    const { starred } = await res.json();
    setStarredIds((prev) => {
      const next = new Set(prev);
      starred ? next.add(id) : next.delete(id);
      return next;
    });
  };

  const startEditing = (e: React.MouseEvent, video: Video) => {
    e.preventDefault();
    e.stopPropagation();
    setEditingId(video.id);
    setEditTitle(video.title || "");
  };

  const saveTitle = async (id: string) => {
    if (!editTitle.trim()) { setEditingId(null); return; }
    await fetch(`/api/videos/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: editTitle.trim() }),
    });
    setVideos((prev) => prev.map((v) => v.id === id ? { ...v, title: editTitle.trim() } : v));
    setEditingId(null);
  };

  const filtered = searchQuery
    ? videos.filter((v) => (v.title || "").toLowerCase().includes(searchQuery.toLowerCase()))
    : videos;

  const sorted = [...filtered].sort((a, b) => {
    switch (sort) {
      case "oldest": return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      case "name": return (a.title || "").localeCompare(b.title || "");
      case "duration": return (b.duration || 0) - (a.duration || 0);
      default: return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    }
  });

  // Skeleton loading
  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 animate-fade-in">
        {Array.from({ length: 8 }).map((_, i) => <VideoCardSkeleton key={i} />)}
      </div>
    );
  }

  if (videos.length === 0) {
    return (
      <EmptyState
        icon={
          <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 24 24">
            <path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z" />
          </svg>
        }
        title="No recordings yet"
        description="Click the red button to create your first recording"
      />
    );
  }

  const StarIcon = ({ filled }: { filled: boolean }) => (
    <svg className="w-4 h-4" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
    </svg>
  );

  const DeleteIcon = () => (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
    </svg>
  );

  return (
    <div className="animate-slide-up">
      {/* Controls bar */}
      <div className="flex items-center justify-between mb-5">
        <span className="text-text-secondary text-sm">{filtered.length} video{filtered.length !== 1 ? "s" : ""}</span>
        <div className="flex items-center gap-3">
          {/* View toggle */}
          <div className="flex items-center gap-0.5 p-0.5 bg-surface-2 rounded-lg border border-border-default">
            <button
              onClick={() => setView("grid")}
              className={`p-1.5 rounded-md cursor-pointer transition-all duration-150 ${view === "grid" ? "bg-surface-4 text-text-primary shadow-sm" : "text-text-tertiary hover:text-text-secondary"}`}
              aria-label="Grid view"
            >
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 16 16"><rect x="1" y="1" width="6" height="6" rx="1" /><rect x="9" y="1" width="6" height="6" rx="1" /><rect x="1" y="9" width="6" height="6" rx="1" /><rect x="9" y="9" width="6" height="6" rx="1" /></svg>
            </button>
            <button
              onClick={() => setView("list")}
              className={`p-1.5 rounded-md cursor-pointer transition-all duration-150 ${view === "list" ? "bg-surface-4 text-text-primary shadow-sm" : "text-text-tertiary hover:text-text-secondary"}`}
              aria-label="List view"
            >
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 16 16"><rect x="1" y="1" width="14" height="3" rx="1" /><rect x="1" y="6.5" width="14" height="3" rx="1" /><rect x="1" y="12" width="14" height="3" rx="1" /></svg>
            </button>
          </div>

          <div className="w-px h-5 bg-border-default" />

          {/* Sort */}
          <div className="flex items-center gap-1">
            {(["newest", "oldest", "name", "duration"] as SortKey[]).map((key) => (
              <Button
                key={key}
                variant={sort === key ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setSort(key)}
              >
                {key === "newest" ? "Newest" : key === "oldest" ? "Oldest" : key === "name" ? "A–Z" : "Duration"}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 && searchQuery && (
        <div className="text-center py-16 animate-fade-in">
          <p className="text-text-secondary">No videos matching &ldquo;{searchQuery}&rdquo;</p>
        </div>
      )}

      {/* Grid view */}
      {view === "grid" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {sorted.map((video) => (
            <Link key={video.id} href={`/watch/${video.id}`} className="group block">
              <div className="rounded-xl overflow-hidden border border-border-default hover:border-border-hover transition-all duration-200 hover:shadow-lg hover:shadow-black/30">
                {/* Thumbnail */}
                <div className="aspect-video bg-surface-2 relative overflow-hidden">
                  <div className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]">
                    {video.has_thumbnail ? (
                      <img src={`/api/videos/${video.id}/thumbnail`} alt="" className="w-full h-full object-cover" loading="lazy" />
                    ) : (
                      <video src={video.url} muted preload="metadata" className="w-full h-full object-cover" />
                    )}
                  </div>

                  {video.duration && video.duration > 0 && (
                    <div className="absolute bottom-2 right-2">
                      <Badge>{formatDuration(video.duration)}</Badge>
                    </div>
                  )}

                  {/* Play overlay */}
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-all duration-200 flex items-center justify-center">
                    <div className="w-11 h-11 bg-white/15 backdrop-blur-sm rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 group-hover:scale-100 scale-75">
                      <svg className="w-5 h-5 text-white ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
                    </div>
                  </div>

                  {/* Watch progress */}
                  {watchProgress[video.id] > 0 && (
                    <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/10">
                      <div className="h-full bg-gradient-to-r from-accent to-purple-400" style={{ width: `${watchProgress[video.id]}%` }} />
                    </div>
                  )}
                </div>

                {/* Info */}
                <div className="p-3">
                  <div className="flex items-start gap-2.5">
                    <div className="w-8 h-8 bg-surface-3 rounded-full flex items-center justify-center text-[10px] text-text-tertiary font-medium shrink-0 mt-0.5">
                      {initials}
                    </div>
                    <div className="flex-1 min-w-0">
                      {editingId === video.id ? (
                        <input
                          type="text" value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          onBlur={() => saveTitle(video.id)}
                          onKeyDown={(e) => { if (e.key === "Enter") saveTitle(video.id); if (e.key === "Escape") setEditingId(null); }}
                          onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
                          autoFocus
                          className="w-full bg-surface-3 text-text-primary text-sm font-medium px-1.5 py-0.5 rounded-md border border-accent focus:outline-none"
                        />
                      ) : (
                        <h3 className="text-text-primary text-sm font-medium truncate group-hover:text-accent transition-colors duration-150" onDoubleClick={(e) => startEditing(e, video)}>
                          {video.title || "Untitled"}
                        </h3>
                      )}
                      <p className="text-text-tertiary text-xs mt-0.5">
                        {timeAgo(video.created_at)}
                        {video.duration && video.duration > 0 ? ` · ${formatDuration(video.duration)}` : ""}
                        {` · ${formatSize(video.size)}`}
                      </p>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button onClick={(e) => toggleStar(e, video.id)} aria-label={starredIds.has(video.id) ? "Unstar" : "Star"}
                        className={`p-1 rounded transition-all duration-150 cursor-pointer ${starredIds.has(video.id) ? "text-warning" : "opacity-0 group-hover:opacity-100 text-text-tertiary hover:text-warning"}`}>
                        <StarIcon filled={starredIds.has(video.id)} />
                      </button>
                      <button onClick={(e) => handleDelete(e, video.id)} aria-label="Delete"
                        className="opacity-0 group-hover:opacity-100 p-1 rounded text-text-tertiary hover:text-danger transition-all duration-150 cursor-pointer">
                        <DeleteIcon />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        /* List view */
        <div className="space-y-1.5">
          {sorted.map((video) => (
            <Link key={video.id} href={`/watch/${video.id}`} className="group block">
              <div className="flex items-center gap-4 px-4 py-3 rounded-xl border border-transparent hover:border-border-hover hover:bg-surface-2/40 transition-all duration-200">
                <div className="w-40 h-24 bg-surface-2 rounded-lg overflow-hidden relative shrink-0">
                  {video.has_thumbnail ? (
                    <img src={`/api/videos/${video.id}/thumbnail`} alt="" className="w-full h-full object-cover" loading="lazy" />
                  ) : (
                    <video src={video.url} muted preload="metadata" className="w-full h-full object-cover" />
                  )}
                  {video.duration && video.duration > 0 && (
                    <div className="absolute bottom-1 right-1"><Badge>{formatDuration(video.duration)}</Badge></div>
                  )}
                  {watchProgress[video.id] > 0 && (
                    <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-white/10">
                      <div className="h-full bg-gradient-to-r from-accent to-purple-400" style={{ width: `${watchProgress[video.id]}%` }} />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  {editingId === video.id ? (
                    <input type="text" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} onBlur={() => saveTitle(video.id)} onKeyDown={(e) => { if (e.key === "Enter") saveTitle(video.id); if (e.key === "Escape") setEditingId(null); }} onClick={(e) => { e.preventDefault(); e.stopPropagation(); }} autoFocus className="bg-surface-3 text-text-primary text-sm font-medium px-1.5 py-0.5 rounded-md border border-accent focus:outline-none" />
                  ) : (
                    <h3 className="text-text-primary text-sm font-medium truncate group-hover:text-accent transition-colors duration-150" onDoubleClick={(e) => startEditing(e, video)}>{video.title || "Untitled"}</h3>
                  )}
                  <p className="text-text-tertiary text-xs mt-1">{timeAgo(video.created_at)}{video.duration && video.duration > 0 ? ` · ${formatDuration(video.duration)}` : ""}{` · ${formatSize(video.size)}`}</p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={(e) => toggleStar(e, video.id)} aria-label={starredIds.has(video.id) ? "Unstar" : "Star"}
                    className={`p-1.5 rounded transition-all duration-150 cursor-pointer ${starredIds.has(video.id) ? "text-warning" : "opacity-0 group-hover:opacity-100 text-text-tertiary hover:text-warning"}`}>
                    <StarIcon filled={starredIds.has(video.id)} />
                  </button>
                  <button onClick={(e) => handleDelete(e, video.id)} aria-label="Delete"
                    className="opacity-0 group-hover:opacity-100 p-1.5 rounded text-text-tertiary hover:text-danger transition-all duration-150 cursor-pointer">
                    <DeleteIcon />
                  </button>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
