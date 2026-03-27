"use client";

import { useState, useEffect } from "react";
import Button from "./ui/Button";
import Input from "./ui/Input";

interface Profile {
  name: string;
  initials: string;
}

export function getProfile(): Profile | null {
  if (typeof window === "undefined") return null;
  try {
    const data = localStorage.getItem("golge-profile");
    return data ? JSON.parse(data) : null;
  } catch { return null; }
}

export function setProfile(profile: Profile) {
  localStorage.setItem("golge-profile", JSON.stringify(profile));
  localStorage.setItem("golge-username", profile.name);
}

function getInitials(name: string): string {
  return name.split(/\s+/).map((w) => w[0]).join("").toUpperCase().slice(0, 2) || "?";
}

export default function ProfileSetup() {
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const p = getProfile();
    setProfileState(p);
    if (p) setName(p.name);
    setLoaded(true);
  }, []);

  const save = () => {
    if (!name.trim()) return;
    const p = { name: name.trim(), initials: getInitials(name.trim()) };
    setProfile(p);
    setProfileState(p);
    setEditing(false);
  };

  if (!loaded) return null;

  if (!profile && !editing) {
    return (
      <button
        type="button"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setEditing(true); }}
        className="w-full flex items-center gap-3 px-3 py-2 text-sm text-text-tertiary hover:text-text-secondary hover:bg-surface-2/50 rounded-lg transition-all duration-150 cursor-pointer"
      >
        <div className="w-8 h-8 bg-surface-3 border border-border-default rounded-full flex items-center justify-center text-xs text-text-tertiary">?</div>
        Set your name
      </button>
    );
  }

  if (editing) {
    return (
      <div className="px-3 py-2 space-y-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(false); }}
          placeholder="Your name"
          autoFocus
        />
        <div className="flex gap-1.5">
          <Button onClick={save} size="sm" className="flex-1">Save</Button>
          <Button onClick={() => setEditing(false)} variant="ghost" size="sm" className="flex-1">Cancel</Button>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setEditing(true); }}
      className="w-full flex items-center gap-3 px-3 py-2 text-sm text-text-secondary hover:bg-surface-2/50 rounded-lg transition-all duration-150 cursor-pointer"
    >
      <div className="w-8 h-8 bg-gradient-to-br from-accent to-purple-500 rounded-full flex items-center justify-center text-xs text-white font-medium shadow-sm">
        {profile!.initials}
      </div>
      {profile!.name}
    </button>
  );
}
