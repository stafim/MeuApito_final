import { useQuery, useMutation } from "@tanstack/react-query";
import { Play, Trash2, Loader2, AlertCircle, Download, Scissors, Clock, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { EditedVideo } from "@shared/schema";

interface EditedVideosListProps {
  onPlayVideo?: (video: EditedVideo) => void;
}

export function EditedVideosList({ onPlayVideo }: EditedVideosListProps) {
  const { toast } = useToast();

  const { data: editedVideos, isLoading, refetch } = useQuery<EditedVideo[]>({
    queryKey: ["/api/edited-videos"],
    refetchInterval: (query) => {
      const data = query.state.data as EditedVideo[] | undefined;
      if (data?.some(v => v.status === "pending" || v.status === "processing")) {
        return 3000;
      }
      return false;
    },
  });

  const deleteVideoMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/edited-videos/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/edited-videos"] });
      toast({
        title: "Vídeo excluído",
        description: "O vídeo editado foi removido com sucesso.",
      });
    },
    onError: () => {
      toast({
        title: "Erro",
        description: "Não foi possível excluir o vídeo.",
        variant: "destructive",
      });
    },
  });

  const handleDownload = async (video: EditedVideo) => {
    if (!video.videoUrl) return;
    
    const link = document.createElement("a");
    link.href = video.videoUrl;
    link.download = `${video.title}.mp4`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!editedVideos || editedVideos.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
          <Scissors className="w-8 h-8 text-muted-foreground" />
        </div>
        <h3 className="text-lg font-semibold text-foreground mb-2">
          Nenhum vídeo editado
        </h3>
        <p className="text-sm text-muted-foreground max-w-xs">
          Use o botão "Editar" em um vídeo salvo para criar edições personalizadas
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {editedVideos.map((video) => (
        <div
          key={video.id}
          data-testid={`card-edited-video-${video.id}`}
          className="flex items-center gap-4 p-3 rounded-xl bg-card border border-card-border"
        >
          <div className="relative w-28 h-20 flex-shrink-0 rounded-lg overflow-hidden">
            {video.status === "completed" && video.thumbnailUrl ? (
              <img
                src={video.thumbnailUrl}
                alt={video.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-primary/30 to-primary/10 flex items-center justify-center">
                {video.status === "processing" ? (
                  <Loader2 className="w-6 h-6 animate-spin text-primary" />
                ) : video.status === "failed" ? (
                  <AlertCircle className="w-6 h-6 text-destructive" />
                ) : (
                  <Clock className="w-6 h-6 text-muted-foreground" />
                )}
              </div>
            )}
            {video.status === "completed" && (
              <div className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/60 backdrop-blur-sm">
                <span className="text-[10px] font-medium text-white">
                  {video.duration || "0:00"}
                </span>
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-lg text-foreground" data-testid={`text-title-${video.id}`}>
              {video.title}
            </h3>
            <div className="flex items-center gap-2 mt-1">
              {video.status === "pending" && (
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Aguardando...
                </span>
              )}
              {video.status === "processing" && (
                <span className="text-xs text-primary flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" /> Processando...
                </span>
              )}
              {video.status === "completed" && (
                <span className="text-xs text-green-600 flex items-center gap-1">
                  <CheckCircle className="w-3 h-3" /> Concluído
                </span>
              )}
              {video.status === "failed" && (
                <span className="text-xs text-destructive flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> Falhou
                </span>
              )}
              {video.filter && video.filter !== "none" && (
                <span className="text-xs px-1.5 py-0.5 rounded bg-primary/10 text-primary capitalize">
                  {video.filter}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {video.status === "completed" && video.videoUrl && (
              <>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => handleDownload(video)}
                  data-testid={`button-download-edited-${video.id}`}
                >
                  <Download className="w-4 h-4" />
                </Button>
                <Button
                  size="sm"
                  variant="default"
                  onClick={() => onPlayVideo?.(video)}
                  data-testid={`button-play-edited-${video.id}`}
                >
                  <Play className="w-4 h-4 mr-1.5" />
                  Assistir
                </Button>
              </>
            )}
            <Button
              size="icon"
              variant="ghost"
              onClick={() => deleteVideoMutation.mutate(video.id)}
              disabled={deleteVideoMutation.isPending}
              data-testid={`button-delete-edited-${video.id}`}
            >
              <Trash2 className="w-4 h-4 text-muted-foreground" />
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
