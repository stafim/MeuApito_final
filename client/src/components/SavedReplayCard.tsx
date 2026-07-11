import { useState } from "react";
import { Link } from "wouter";
import { Play, Clock, Scissors } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { formatUTCTime } from "@/lib/timeUtils";
import { Button } from "@/components/ui/button";
import { VideoEditor } from "@/components/VideoEditor";
import type { Replay, Court } from "@shared/schema";

interface SavedReplayCardProps {
  replay: Replay;
  court?: Court;
  showCourtName?: boolean;
}

export function SavedReplayCard({
  replay,
  court,
  showCourtName = false,
}: SavedReplayCardProps) {
  const [showEditor, setShowEditor] = useState(false);
  const startTime = new Date(replay.startTime);
  const endTime = new Date(replay.endTime);

  return (
    <>
      <div
        data-testid={`card-saved-replay-${replay.id}`}
        className="p-3 rounded-xl bg-card border border-card-border"
      >
        <div className="flex gap-3">
          <Link href={`/replay/${replay.id}`}>
            <div className="relative w-24 h-16 sm:w-28 sm:h-20 flex-shrink-0 rounded-lg overflow-hidden hover-elevate active-elevate-2 cursor-pointer">
              {replay.thumbnailUrl ? (
                <img
                  src={replay.thumbnailUrl}
                  alt="Replay thumbnail"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-primary/30 to-primary/10 flex items-center justify-center">
                  <Play className="w-6 h-6 sm:w-8 sm:h-8 text-primary/60" />
                </div>
              )}
              <div className="absolute inset-0 bg-black/20 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white/90 flex items-center justify-center">
                  <Play className="w-4 h-4 sm:w-5 sm:h-5 text-primary fill-primary ml-0.5" />
                </div>
              </div>
              <div className="absolute top-1 right-1 px-1 py-0.5 rounded bg-black/60 backdrop-blur-sm">
                <span className="text-[9px] sm:text-[10px] font-medium text-white">
                  {format(startTime, "dd/MM", { locale: ptBR })}
                </span>
              </div>
            </div>
          </Link>

          <div className="flex-1 min-w-0">
            {showCourtName && court && (
              <p className="text-xs font-medium text-primary mb-0.5 truncate">
                {court.name}
              </p>
            )}
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Clock className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="text-sm">
                {formatUTCTime(startTime)} - {formatUTCTime(endTime)}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5 capitalize">
              {format(startTime, "EEEE", { locale: ptBR })}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 mt-3 pt-3 border-t border-border">
          <Button
            size="sm"
            variant="secondary"
            className="flex-1"
            onClick={() => setShowEditor(true)}
            data-testid={`button-edit-replay-${replay.id}`}
          >
            <Scissors className="w-4 h-4 mr-1.5" />
            Editar
          </Button>
          <Link href={`/replay/${replay.id}`} className="flex-1">
            <Button
              size="sm"
              variant="default"
              className="w-full"
              data-testid={`button-watch-saved-replay-${replay.id}`}
            >
              <Play className="w-4 h-4 mr-1.5" />
              Assistir
            </Button>
          </Link>
        </div>
      </div>

      <VideoEditor
        replay={replay}
        open={showEditor}
        onOpenChange={setShowEditor}
      />
    </>
  );
}
