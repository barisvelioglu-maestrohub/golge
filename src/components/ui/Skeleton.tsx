interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = "" }: SkeletonProps) {
  return <div className={`animate-skeleton bg-surface-3 rounded-lg ${className}`} />;
}

export function VideoCardSkeleton() {
  return (
    <div className="rounded-xl overflow-hidden border border-border-default">
      <div className="aspect-video animate-skeleton bg-surface-3" />
      <div className="p-3 space-y-2">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-full animate-skeleton bg-surface-3 shrink-0" />
          <div className="flex-1 space-y-1.5">
            <div className="h-4 animate-skeleton bg-surface-3 rounded w-3/4" />
            <div className="h-3 animate-skeleton bg-surface-3 rounded w-1/2" />
          </div>
        </div>
      </div>
    </div>
  );
}
