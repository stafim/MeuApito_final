import { Link } from "wouter";
import { Play, Clock } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { formatUTCTime } from "@/lib/timeUtils";
import { Button } from "@/components/ui/button";
import type { Replay, Court } from "@shared/schema";

interface ReplayCardProps {
  replay: Replay;
  court?: Court;
  showCourtName?: boolean;
}

export function ReplayCard({
  replay,
  court,
  showCourtName = false,
}: ReplayCardProps) {
  const startTime = new Date(replay.startTime);
  const endTime = new Date(replay.endTime);

  return (
    <Link href={`/replay/${replay.id}`}>
      <div
        data-testid={`card-replay-${replay.id}`}
        className="flex items-center gap-4 p-3 rounded-xl bg-card border border-card-border hover-elevate active-elevate-2 cursor-pointer"
      >
        <div className="relative w-28 h-20 flex-shrink-0 rounded-lg overflow-hidden">
          {replay.thumbnailUrl ? (
            <img
              src={replay.thumbnailUrl}
              alt="Replay thumbnail"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-primary/30 to-primary/10 flex items-center justify-center">
              <Play className="w-8 h-8 text-primary/60" />
            </div>
          )}
          <div className="absolute inset-0 bg-black/20 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
            <div className="w-10 h-10 rounded-full bg-white/90 flex items-center justify-center">
              <Play className="w-5 h-5 text-primary fill-primary ml-0.5" />
            </div>
          </div>
          <div className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/60 backdrop-blur-sm">
            <span className="text-[10px] font-medium text-white">
              {format(startTime, "dd/MM", { locale: ptBR })}
            </span>
          </div>
        </div>

        <div className="flex-1 min-w-0">
          {showCourtName && court && (
            <p className="text-xs font-medium text-primary mb-0.5 truncate">
              {court.name}
            </p>
          )}
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Clock className="w-3.5 h-3.5" />
            <span className="text-sm">
              {formatUTCTime(startTime)} - {formatUTCTime(endTime)}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1 capitalize">
            {format(startTime, "EEEE", { locale: ptBR })}
          </p>
        </div>

        <Button
          size="sm"
          variant="default"
          className="flex-shrink-0"
          data-testid={`button-watch-replay-${replay.id}`}
        >
          <Play className="w-4 h-4 mr-1.5" />
          Assistir
        </Button>
      </div>
    </Link>
  );
}
