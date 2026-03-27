import type { Metadata } from "next";
import Link from "next/link";
import { getVideo, incrementViewCount, getReactionCounts, getComments } from "@/lib/db";
import { notFound } from "next/navigation";
import { formatDuration } from "@/lib/format";
import VideoPlayer from "@/components/VideoPlayer";
import Sidebar from "@/components/Sidebar";
import Reactions from "@/components/Reactions";
import Comments from "@/components/Comments";
import VideoDescription from "@/components/VideoDescription";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const video = getVideo(id);
  if (!video) return { title: "Video not found" };

  const title = video.title || "Untitled Recording";
  const description = video.description
    || `${formatDuration(video.duration)} video · ${video.view_count} views`;

  return {
    title: `${title} — Golge`,
    description,
    openGraph: {
      title,
      description,
      type: "video.other",
      images: video.has_thumbnail ? [`/api/videos/${id}/thumbnail`] : [],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: video.has_thumbnail ? [`/api/videos/${id}/thumbnail`] : [],
    },
  };
}

export default async function WatchPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const video = getVideo(id);
  if (!video) notFound();

  incrementViewCount(id);

  const reactionCounts = getReactionCounts(id);
  const comments = getComments(id);

  return (
    <div className="min-h-screen flex">
      <Sidebar />

      <main className="flex-1 ml-56">
        <header className="border-b border-border-default px-8 py-4 flex items-center justify-between">
          <Link href="/" className="text-text-secondary hover:text-text-primary text-sm transition-colors duration-150 flex items-center gap-1.5">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
            </svg>
            Back to Library
          </Link>
          <div className="flex items-center gap-4 text-sm text-text-tertiary">
            <span>{video.view_count} view{video.view_count !== 1 ? "s" : ""}</span>
          </div>
        </header>

        <div className="px-8 py-8 animate-slide-up">
          <VideoPlayer
            id={video.id}
            title={video.title || "Untitled Recording"}
            createdAt={video.created_at}
            duration={video.duration}
            viewCount={video.view_count}
            commentMarkers={comments
              .filter((c) => c.timestamp !== null)
              .map((c) => ({ timestamp: c.timestamp!, body: c.body, author: c.author }))}
          />

          <div className="max-w-5xl mx-auto mt-4">
            <VideoDescription videoId={video.id} initialDescription={video.description} />
          </div>

          <div className="max-w-5xl mx-auto mt-6">
            <Reactions videoId={video.id} initialCounts={reactionCounts} />
          </div>

          <div className="max-w-5xl mx-auto mt-8">
            <Comments videoId={video.id} initialComments={comments} videoDuration={video.duration} />
          </div>
        </div>
      </main>
    </div>
  );
}
