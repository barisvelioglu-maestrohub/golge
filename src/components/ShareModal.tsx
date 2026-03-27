"use client";

import { useCallback } from "react";
import Modal from "./ui/Modal";
import Button from "./ui/Button";
import Input from "./ui/Input";
import { useToast } from "./Toast";

interface ShareModalProps {
  videoId: string;
  isOpen: boolean;
  onClose: () => void;
}

export default function ShareModal({ videoId, isOpen, onClose }: ShareModalProps) {
  const toast = useToast();

  const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/watch/${videoId}` : "";
  const embedCode = `<iframe src="${shareUrl}?embed=1" width="640" height="360" frameborder="0" allowfullscreen></iframe>`;

  const copy = useCallback(async (text: string, label: string) => {
    await navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard`);
  }, [toast]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="w-full max-w-md mx-4">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-border-default">
        <h2 className="text-text-primary font-semibold">Share video</h2>
        <button onClick={onClose} className="text-text-tertiary hover:text-text-primary cursor-pointer p-1 transition-colors">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="p-5 space-y-5">
        {/* Share link */}
        <div>
          <label className="text-xs text-text-tertiary mb-1.5 block font-medium">Video link</label>
          <div className="flex gap-2">
            <Input value={shareUrl} readOnly className="font-mono text-xs" />
            <Button onClick={() => copy(shareUrl, "Link")} className="shrink-0">Copy</Button>
          </div>
        </div>

        {/* Access level */}
        <div>
          <label className="text-xs text-text-tertiary mb-1.5 block font-medium">Access</label>
          <div className="flex items-center gap-3 p-3 bg-surface-2 rounded-lg border border-border-default">
            <div className="w-8 h-8 bg-success-muted rounded-lg flex items-center justify-center shrink-0">
              <svg className="w-4 h-4 text-success" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12.75 3.03v.568c0 .334.148.65.405.864A6.75 6.75 0 0118 10.5v.75" />
              </svg>
            </div>
            <div>
              <p className="text-text-primary text-sm font-medium">Public</p>
              <p className="text-text-tertiary text-xs">Anyone with the link can view</p>
            </div>
          </div>
        </div>

        {/* Embed code */}
        <div>
          <label className="text-xs text-text-tertiary mb-1.5 block font-medium">Embed code</label>
          <div className="flex gap-2">
            <Input value={embedCode} readOnly className="font-mono !text-xs" />
            <Button onClick={() => copy(embedCode, "Embed code")} variant="secondary" className="shrink-0">Copy</Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
