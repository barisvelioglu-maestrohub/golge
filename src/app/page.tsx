"use client";

import { useState } from "react";
import Sidebar from "@/components/Sidebar";
import VideoList from "@/components/VideoList";
import RecordingWidget from "@/components/RecordingWidget";
import Input from "@/components/ui/Input";
import EmptyState from "@/components/ui/EmptyState";

export default function Home() {
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"videos" | "screenshots" | "archive">("videos");

  return (
    <div className="min-h-screen flex">
      <Sidebar />

      <main className="flex-1 ml-56">
        {/* Top bar */}
        <header className="border-b border-border-default glass sticky top-0 z-10">
          <div className="px-8 py-4">
            <div className="relative max-w-md">
              <svg
                className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
              </svg>
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search videos..."
                className="pl-10 pr-8"
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-secondary cursor-pointer transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Page header */}
        <div className="px-8 pt-6 pb-2">
          <p className="text-text-tertiary text-sm">Library</p>
          <h1 className="text-2xl font-bold text-text-primary mt-0.5 tracking-tight">Videos</h1>

          <div className="flex items-center gap-6 mt-4 border-b border-border-default">
            {(["videos", "screenshots", "archive"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`pb-3 text-sm font-medium cursor-pointer capitalize transition-colors duration-150 ${
                  tab === t
                    ? "text-text-primary border-b-2 border-accent"
                    : "text-text-tertiary hover:text-text-secondary"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="px-8 py-6">
          {tab === "videos" && <VideoList searchQuery={search} />}
          {tab === "screenshots" && (
            <EmptyState
              icon={
                <svg className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z" />
                </svg>
              }
              title="No screenshots yet"
              description="Screenshots you capture will appear here"
            />
          )}
          {tab === "archive" && (
            <EmptyState
              icon={
                <svg className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
                </svg>
              }
              title="No archived videos"
              description="Archived recordings will appear here"
            />
          )}
        </div>
      </main>

      <RecordingWidget />
    </div>
  );
}
