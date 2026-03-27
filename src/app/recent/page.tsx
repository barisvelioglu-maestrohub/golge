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

function getViewHistory(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem("golge-view-history") || "{}"); } catch { return {}; }
}

export default function RecentPage() {
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const [videosRes] = await Promise.all([fetch("/api/videos")]);
      const allVideos: Video[] = await videosRes.json();
      const history = getViewHistory();
      setVideos(allVideos.filter((v) => history[v.id]).sort((a, b) => (history[b.id] || 0) - (history[a.id] || 0)));
      setLoading(false);
    }
    load();
  }, []);

  return (
    <div className="min-h-screen flex">
      <Sidebar />
      <main className="flex-1 ml-56">
        <div className="px-8 pt-6 pb-2">
          <h1 className="text-2xl font-bold text-text-primary tracking-tight">Recent</h1>
          <p className="text-text-tertiary text-sm mt-1">Videos you&apos;ve watched recently</p>
        </div>
        <div className="px-8 py-6">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 animate-fade-in">
              {Array.from({ length: 4 }).map((_, i) => <VideoCardSkeleton key={i} />)}
            </div>
          ) : videos.length === 0 ? (
            <EmptyState
              icon={<svg className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
              title="No recent videos"
              description="Videos you watch will appear here"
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
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-all duration-200 flex items-center justify-center">
                        <div className="w-11 h-11 bg-white/15 backdrop-blur-sm rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 group-hover:scale-100 scale-75">
                          <svg className="w-5 h-5 text-white ml-0.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
                        </div>
                      </div>
                    </div>
                    <div className="p-3">
                      <h3 className="text-text-primary text-sm font-medium truncate group-hover:text-accent transition-colors duration-150">{video.title}</h3>
                      <p className="text-text-tertiary text-xs mt-0.5">Watched {timeAgo(new Date(getViewHistory()[video.id]).toISOString())}</p>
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
