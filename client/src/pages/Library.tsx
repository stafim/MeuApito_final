import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FolderOpen, Film, Sparkles, Play, Scissors } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { SavedReplayCard } from "@/components/SavedReplayCard";
import { ReplaysListSkeleton } from "@/components/SkeletonLoaders";
import { BottomNav } from "@/components/BottomNav";
import { CreateHighlightDialog } from "@/components/CreateHighlightDialog";
import { HighlightsList } from "@/components/HighlightsList";
import { EditedVideosList } from "@/components/EditedVideosList";
import { VideoPlayerModal } from "@/components/VideoPlayerModal";
import { useAuth } from "@/hooks/useAuth";
import type { SavedReplayWithDetails, Highlight, EditedVideo } from "@shared/schema";

export default function Library() {
  const { user } = useAuth();
  const [showCreateHighlight, setShowCreateHighlight] = useState(false);
  const [playingHighlight, setPlayingHighlight] = useState<Highlight | null>(null);
  const [activeTab, setActiveTab] = useState("saved");

  const { data: savedReplays, isLoading: isLoadingSaved } = useQuery<
    SavedReplayWithDetails[]
  >({
    queryKey: ["/api/saved-replays/details"],
    enabled: !!user,
  });

  const { data: highlights } = useQuery<Highlight[]>({
    queryKey: ["/api/highlights"],
    enabled: !!user,
  });

  const { data: editedVideos } = useQuery<EditedVideo[]>({
    queryKey: ["/api/edited-videos"],
    enabled: !!user,
  });

  const [playingEditedVideo, setPlayingEditedVideo] = useState<EditedVideo | null>(null);

  const handlePlayEditedVideo = (video: EditedVideo) => {
    setPlayingEditedVideo(null);
    setTimeout(() => setPlayingEditedVideo({ ...video }), 10);
  };

  const savedCount = savedReplays?.length || 0;
  const highlightsCount = highlights?.length || 0;
  const editedCount = editedVideos?.length || 0;

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-6 h-6 text-primary" />
            <h1 className="text-xl font-bold text-foreground">Biblioteca</h1>
          </div>
          {savedReplays && savedReplays.length >= 2 && (
            <Button
              size="sm"
              onClick={() => setShowCreateHighlight(true)}
              className="bg-gradient-to-r from-primary to-primary/80"
            >
              <Sparkles className="w-4 h-4 mr-2" />
              Criar Highlight
            </Button>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-4">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-3 mb-4">
            <TabsTrigger value="saved" className="flex items-center gap-2">
              <Film className="w-4 h-4" />
              Salvos ({savedCount})
            </TabsTrigger>
            <TabsTrigger value="edited" className="flex items-center gap-2">
              <Scissors className="w-4 h-4" />
              Editados ({editedCount})
            </TabsTrigger>
            <TabsTrigger value="highlights" className="flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              Highlights ({highlightsCount})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="saved" className="mt-0">
            {isLoadingSaved ? (
              <ReplaysListSkeleton count={3} />
            ) : savedReplays && savedReplays.length > 0 ? (
              <div className="space-y-3">
                {savedReplays.map((savedReplay) => (
                  <SavedReplayCard
                    key={savedReplay.id}
                    replay={savedReplay.replay}
                    court={savedReplay.replay.court}
                    showCourtName
                  />
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
                  <Film className="w-8 h-8 text-muted-foreground" />
                </div>
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  Nenhum vídeo salvo
                </h3>
                <p className="text-sm text-muted-foreground max-w-xs">
                  Salve seus replays favoritos para acessá-los rapidamente aqui
                </p>
              </div>
            )}
          </TabsContent>

          <TabsContent value="edited" className="mt-0">
            <EditedVideosList onPlayVideo={handlePlayEditedVideo} />
          </TabsContent>

          <TabsContent value="highlights" className="mt-0">
            {highlightsCount > 0 ? (
              <HighlightsList onPlayHighlight={(h) => setPlayingHighlight(h)} />
            ) : (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
                  <Sparkles className="w-8 h-8 text-muted-foreground" />
                </div>
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  Nenhum highlight criado
                </h3>
                <p className="text-sm text-muted-foreground max-w-xs mb-4">
                  Combine seus vídeos salvos em um único vídeo de melhores momentos
                </p>
                {savedReplays && savedReplays.length >= 2 && (
                  <Button
                    onClick={() => setShowCreateHighlight(true)}
                    className="bg-gradient-to-r from-primary to-primary/80"
                  >
                    <Sparkles className="w-4 h-4 mr-2" />
                    Criar Primeiro Highlight
                  </Button>
                )}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>

      <BottomNav />

      {savedReplays && (
        <CreateHighlightDialog
          open={showCreateHighlight}
          onOpenChange={setShowCreateHighlight}
          savedReplays={savedReplays}
        />
      )}

      {playingHighlight && (
        <VideoPlayerModal
          open={!!playingHighlight}
          onClose={() => setPlayingHighlight(null)}
          videoUrl={`/api/highlight-video/${playingHighlight.id}`}
          title={playingHighlight.title}
        />
      )}

      {playingEditedVideo && (
        <VideoPlayerModal
          open={!!playingEditedVideo}
          onClose={() => setPlayingEditedVideo(null)}
          videoUrl={`/api/edited-video/${playingEditedVideo.id}`}
          title={playingEditedVideo.title}
        />
      )}
    </div>
  );
}
