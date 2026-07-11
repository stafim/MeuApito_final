import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LogOut, Film, Sparkles, Play, Clock, Scissors } from "lucide-react";
import { Link } from "wouter";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { formatUTCTime } from "@/lib/timeUtils";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ProfileSkeleton, ReplaysListSkeleton } from "@/components/SkeletonLoaders";
import { ThemeToggle } from "@/components/ThemeToggle";
import { BottomNav } from "@/components/BottomNav";
import { VideoEditor } from "@/components/VideoEditor";
import { VideoPlayerModal } from "@/components/VideoPlayerModal";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { SavedReplayWithDetails, Highlight, EditedVideo } from "@shared/schema";

export default function Profile() {
  const { user, isLoading: isLoadingUser } = useAuth();
  const [activeTab, setActiveTab] = useState("saved");
  const [editingReplay, setEditingReplay] = useState<SavedReplayWithDetails["replay"] | null>(null);
  const [playingHighlight, setPlayingHighlight] = useState<Highlight | null>(null);
  const [playingEditedVideo, setPlayingEditedVideo] = useState<EditedVideo | null>(null);

  const handlePlayEditedVideo = (video: EditedVideo) => {
    setPlayingEditedVideo(null);
    setTimeout(() => setPlayingEditedVideo({ ...video }), 10);
  };

  const handleLogout = async () => {
    try {
      await apiRequest("POST", "/api/auth/logout", {});
      queryClient.clear();
      window.location.href = "/";
    } catch (error) {
      console.error("Logout error:", error);
      window.location.href = "/";
    }
  };

  const { data: savedReplays, isLoading: isLoadingSaved } = useQuery<SavedReplayWithDetails[]>({
    queryKey: ["/api/saved-replays/details"],
    enabled: !!user,
  });

  const { data: highlights, isLoading: isLoadingHighlights } = useQuery<Highlight[]>({
    queryKey: ["/api/highlights"],
    enabled: !!user,
  });

  const { data: editedVideos, isLoading: isLoadingEdited } = useQuery<EditedVideo[]>({
    queryKey: ["/api/edited-videos"],
    enabled: !!user,
  });

  interface UsageData {
    saved: { current: number; max: number };
    highlights: { current: number; max: number };
    edited: { current: number; max: number };
  }

  const { data: usage } = useQuery<UsageData>({
    queryKey: ["/api/user/usage"],
    enabled: !!user,
  });

  const displayName =
    user?.firstName && user?.lastName
      ? `${user.firstName} ${user.lastName}`
      : user?.firstName || user?.email || "Usuário";

  const savedCount = savedReplays?.length || 0;
  const highlightsCount = highlights?.length || 0;
  const editedCount = editedVideos?.length || 0;

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <h1 className="text-xl font-bold text-foreground">Meu Perfil</h1>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button
              variant="ghost"
              size="icon"
              onClick={handleLogout}
              data-testid="button-logout"
            >
              <LogOut className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-4">
        {isLoadingUser ? (
          <ProfileSkeleton />
        ) : (
          <div className="flex items-center gap-4 mb-6 p-4 bg-card rounded-xl border border-card-border">
            <Avatar className="w-16 h-16 border-2 border-background shadow-lg flex-shrink-0">
              <AvatarImage
                src={user?.profileImageUrl || undefined}
                alt={displayName}
                className="object-cover"
              />
              <AvatarFallback className="bg-primary/10 text-primary text-xl">
                {displayName[0]?.toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <h2
                className="text-lg font-bold text-foreground truncate"
                data-testid="text-user-name"
              >
                {displayName}
              </h2>
              {user?.email && (
                <p
                  className="text-sm text-muted-foreground truncate"
                  data-testid="text-user-email"
                >
                  {user.email}
                </p>
              )}
              <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                <span>{usage ? `${usage.saved.current}/${usage.saved.max}` : savedCount} salvos</span>
                <span>{usage ? `${usage.edited.current}/${usage.edited.max}` : editedCount} editados</span>
                <span>{usage ? `${usage.highlights.current}/${usage.highlights.max}` : highlightsCount} highlights</span>
              </div>
            </div>
          </div>
        )}

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-3 mb-4">
            <TabsTrigger value="saved" className="flex items-center gap-1 text-xs sm:text-sm">
              <Film className="w-4 h-4" />
              <span className="hidden sm:inline">Salvos</span>
              <span className="sm:hidden">{savedCount}</span>
              <span className="hidden sm:inline">({savedCount})</span>
            </TabsTrigger>
            <TabsTrigger value="edited" className="flex items-center gap-1 text-xs sm:text-sm">
              <Scissors className="w-4 h-4" />
              <span className="hidden sm:inline">Editados</span>
              <span className="sm:hidden">{editedCount}</span>
              <span className="hidden sm:inline">({editedCount})</span>
            </TabsTrigger>
            <TabsTrigger value="highlights" className="flex items-center gap-1 text-xs sm:text-sm">
              <Sparkles className="w-4 h-4" />
              <span className="hidden sm:inline">Highlights</span>
              <span className="sm:hidden">{highlightsCount}</span>
              <span className="hidden sm:inline">({highlightsCount})</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="saved" className="mt-0">
            {isLoadingSaved ? (
              <ReplaysListSkeleton count={3} />
            ) : savedReplays && savedReplays.length > 0 ? (
              <div className="space-y-3">
                {savedReplays.map((savedReplay) => {
                  const startTime = new Date(savedReplay.replay.startTime);
                  const endTime = new Date(savedReplay.replay.endTime);
                  return (
                    <div
                      key={savedReplay.id}
                      className="p-3 rounded-xl bg-card border border-card-border"
                      data-testid={`card-saved-replay-${savedReplay.replay.id}`}
                    >
                      <div className="flex gap-3">
                        <Link href={`/replay/${savedReplay.replay.id}`}>
                          <div className="relative w-24 h-16 flex-shrink-0 rounded-lg overflow-hidden hover-elevate active-elevate-2 cursor-pointer">
                            {savedReplay.replay.thumbnailUrl ? (
                              <img
                                src={savedReplay.replay.thumbnailUrl}
                                alt="Thumbnail"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full bg-gradient-to-br from-primary/30 to-primary/10 flex items-center justify-center">
                                <Play className="w-6 h-6 text-primary/60" />
                              </div>
                            )}
                            <div className="absolute top-1 right-1 px-1 py-0.5 rounded bg-black/60 backdrop-blur-sm">
                              <span className="text-[9px] font-medium text-white">
                                {format(startTime, "dd/MM", { locale: ptBR })}
                              </span>
                            </div>
                          </div>
                        </Link>
                        <div className="flex-1 min-w-0">
                          {savedReplay.replay.court && (
                            <p className="text-xs font-medium text-primary mb-0.5 truncate">
                              {savedReplay.replay.court.name}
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
                          onClick={() => setEditingReplay(savedReplay.replay)}
                        >
                          <Scissors className="w-4 h-4 mr-1.5" />
                          Editar
                        </Button>
                        <Link href={`/replay/${savedReplay.replay.id}`} className="flex-1">
                          <Button size="sm" variant="default" className="w-full">
                            <Play className="w-4 h-4 mr-1.5" />
                            Assistir
                          </Button>
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center mb-3">
                  <Film className="w-7 h-7 text-muted-foreground" />
                </div>
                <h3 className="text-base font-semibold text-foreground mb-1">Nenhum vídeo salvo</h3>
                <p className="text-sm text-muted-foreground max-w-xs">
                  Salve seus replays favoritos para acessá-los aqui
                </p>
              </div>
            )}
          </TabsContent>

          <TabsContent value="edited" className="mt-0">
            {isLoadingEdited ? (
              <ReplaysListSkeleton count={3} />
            ) : editedVideos && editedVideos.length > 0 ? (
              <div className="space-y-3">
                {editedVideos.map((video) => (
                  <div
                    key={video.id}
                    className="p-3 rounded-xl bg-card border border-card-border"
                    data-testid={`card-edited-video-${video.id}`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <h3 className="font-medium text-foreground truncate flex-1">
                        {video.title}
                      </h3>
                      <Badge variant={video.status === "completed" ? "default" : "secondary"}>
                        {video.status === "completed" ? "Pronto" : video.status === "processing" ? "Processando" : "Pendente"}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
                      <span>Corte: {video.trimStart}s - {video.trimEnd}s</span>
                      <span>({Number(video.trimEnd) - Number(video.trimStart)}s)</span>
                    </div>
                    {video.status === "completed" && video.videoUrl && (
                      <Button
                        size="sm"
                        className="w-full"
                        onClick={() => handlePlayEditedVideo(video)}
                      >
                        <Play className="w-4 h-4 mr-1.5" />
                        Assistir
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center mb-3">
                  <Scissors className="w-7 h-7 text-muted-foreground" />
                </div>
                <h3 className="text-base font-semibold text-foreground mb-1">Nenhum vídeo editado</h3>
                <p className="text-sm text-muted-foreground max-w-xs">
                  Edite seus replays para criar cortes personalizados
                </p>
              </div>
            )}
          </TabsContent>

          <TabsContent value="highlights" className="mt-0">
            {isLoadingHighlights ? (
              <ReplaysListSkeleton count={3} />
            ) : highlights && highlights.length > 0 ? (
              <div className="space-y-3">
                {highlights.map((highlight) => (
                  <div
                    key={highlight.id}
                    className="p-3 rounded-xl bg-card border border-card-border"
                    data-testid={`card-highlight-${highlight.id}`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <h3 className="font-medium text-foreground truncate flex-1">
                        {highlight.title}
                      </h3>
                      <Badge variant={highlight.status === "completed" ? "default" : "secondary"}>
                        {highlight.status === "completed" ? "Pronto" : highlight.status === "processing" ? "Processando" : "Pendente"}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
                      <Sparkles className="w-3 h-3" />
                      <span>{(highlight.replayIds as string[])?.length || 0} vídeos combinados</span>
                      {highlight.duration && <span>({highlight.duration})</span>}
                    </div>
                    {highlight.status === "completed" && highlight.videoUrl && (
                      <Button
                        size="sm"
                        className="w-full"
                        onClick={() => setPlayingHighlight(highlight)}
                      >
                        <Play className="w-4 h-4 mr-1.5" />
                        Assistir
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center mb-3">
                  <Sparkles className="w-7 h-7 text-muted-foreground" />
                </div>
                <h3 className="text-base font-semibold text-foreground mb-1">Nenhum highlight</h3>
                <p className="text-sm text-muted-foreground max-w-xs">
                  Combine vídeos para criar highlights
                </p>
                <Link href="/library">
                  <Button size="sm" className="mt-3">
                    <Sparkles className="w-4 h-4 mr-1.5" />
                    Ir para Biblioteca
                  </Button>
                </Link>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>

      <BottomNav />

      {editingReplay && (
        <VideoEditor
          replay={editingReplay}
          open={!!editingReplay}
          onOpenChange={(open) => !open && setEditingReplay(null)}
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
