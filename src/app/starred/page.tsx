"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import RecordingWidget from "@/components/RecordingWidget";
import { formatDuration, timeAgo } from "@/lib/format";
import Badge from "@/components/ui/Badge";
import EmptyState from "@/components/ui/EmptyState";
import { VideoCardSkeleton } from "@/components/ui/Skeleton";

interface Video {
  id: string;
  title: string;
  size: number;
  duration: number | null;
  has_thumbnail: number;
  created_at: string;
  url: string;
}

export default function StarredPage() {
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const [starRes, videosRes] = await Promise.all([fetch("/api/stars"), fetch("/api/videos")]);
      const starredIds: string[] = await starRes.json();
      const allVideos: Video[] = await videosRes.json();
      setVideos(allVideos.filter((v) => new Set(starredIds).has(v.id)));
      setLoading(false);
    }
    load();
  }, []);

  const unstar = async (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    await fetch(`/api/videos/${id}/star`, { method: "POST" });
    setVideos((prev) => prev.filter((v) => v.id !== id));
  };

  return (
    <div className="min-h-screen flex">
      <Sidebar />
      <main className="flex-1 ml-56">
        <div className="px-8 pt-6 pb-2">
          <h1 className="text-2xl font-bold text-text-primary tracking-tight">Starred</h1>
          <p className="text-text-tertiary text-sm mt-1">Your favorite recordings</p>
        </div>
        <div className="px-8 py-6">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 animate-fade-in">
              {Array.from({ length: 4 }).map((_, i) => <VideoCardSkeleton key={i} />)}
            </div>
          ) : videos.length === 0 ? (
            <EmptyState
              icon={<svg className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" /></svg>}
              title="No starred recordings"
              description="Star recordings from the library to find them here"
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 animate-slide-up">
              {videos.map((video) => (
                <Link key={video.id} href={`/watch/${video.id}`} className="group block">
                  <div className="rounded-xl overflow-hidden border border-border-default hover:border-border-hover transition-all duration-200 hover:shadow-lg hover:shadow-black/30">
                    <div className="aspect-video bg-surface-2 relative overflow-hidden">
                      <div className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]">
                        {video.has_thumbnail ? (
                          <img src={`/api/videos/${video.id}/thumbnail`} alt="" className="w-full h-full object-cover" loading="lazy" />
                        ) : (
                          <video src={video.url} muted preload="metadata" className="w-full h-full object-cover" />
                        )}
                      </div>
                      {video.duration && video.duration > 0 && (
                        <div className="absolute bottom-2 right-2"><Badge>{formatDuration(video.duration)}</Badge></div>
                      )}
                    </div>
                    <div className="p-3 flex items-start justify-between">
                      <div className="min-w-0">
                        <h3 className="text-text-primary text-sm font-medium truncate group-hover:text-accent transition-colors duration-150">{video.title}</h3>
                        <p className="text-text-tertiary text-xs mt-0.5">{timeAgo(video.created_at)}</p>
                      </div>
                      <button
                        onClick={(e) => unstar(e, video.id)}
                        className="text-warning p-1 cursor-pointer hover:scale-110 transition-transform active:scale-95"
                        aria-label="Unstar"
                      >
                        <svg className="w-4 h-4" fill="currentColor" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
      <RecordingWidget />
    </div>
  );
}
