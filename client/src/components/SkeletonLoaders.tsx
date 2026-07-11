import { Skeleton } from "@/components/ui/skeleton";

export function CourtCardSkeleton() {
  return (
    <div className="rounded-2xl overflow-hidden bg-card border border-card-border">
      <div className="aspect-video relative">
        <Skeleton className="w-full h-full" />
        <div className="absolute bottom-0 left-0 right-0 p-4 space-y-2">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      </div>
    </div>
  );
}

export function ReplayCardSkeleton() {
  return (
    <div className="flex items-center gap-4 p-3 rounded-xl bg-card border border-card-border">
      <Skeleton className="w-28 h-20 rounded-lg flex-shrink-0" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-3 w-16" />
      </div>
      <Skeleton className="h-8 w-20 rounded-md" />
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="flex flex-col items-center space-y-4">
      <Skeleton className="w-24 h-24 rounded-full" />
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-4 w-40" />
    </div>
  );
}

export function VideoPlayerSkeleton() {
  return (
    <div className="w-full aspect-video bg-card rounded-xl overflow-hidden">
      <Skeleton className="w-full h-full" />
    </div>
  );
}

export function CourtsGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <CourtCardSkeleton key={i} />
      ))}
    </div>
  );
}

export function ReplaysListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <ReplayCardSkeleton key={i} />
      ))}
    </div>
  );
}
