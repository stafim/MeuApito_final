import { useQuery, useMutation } from "@tanstack/react-query";
import { Sparkles, Play, Loader2, Download, Trash2, Clock, CheckCircle, XCircle, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { Highlight } from "@shared/schema";

interface HighlightsListProps {
  onPlayHighlight?: (highlight: Highlight) => void;
}

export function HighlightsList({ onPlayHighlight }: HighlightsListProps) {
  const { toast } = useToast();

  const { data: highlights, isLoading } = useQuery<Highlight[]>({
    queryKey: ["/api/highlights"],
    refetchInterval: (query) => {
      const data = query.state.data as Highlight[] | undefined;
      const hasProcessing = data?.some((h) => h.status === "pending" || h.status === "processing");
      return hasProcessing ? 5000 : false;
    },
  });

  const deleteHighlightMutation = useMutation({
    mutationFn: async (highlightId: string) => {
      await apiRequest("DELETE", `/api/highlights/${highlightId}`);
    },
    onSuccess: () => {
      toast({ title: "Highlight excluído" });
      queryClient.invalidateQueries({ queryKey: ["/api/highlights"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao excluir",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "pending":
        return <Clock className="w-4 h-4 text-muted-foreground" />;
      case "processing":
        return <Loader2 className="w-4 h-4 text-primary animate-spin" />;
      case "completed":
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      case "failed":
        return <XCircle className="w-4 h-4 text-destructive" />;
      default:
        return <AlertCircle className="w-4 h-4 text-muted-foreground" />;
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case "pending":
        return "Aguardando...";
      case "processing":
        return "Processando...";
      case "completed":
        return "Concluído";
      case "failed":
        return "Erro";
      default:
        return status;
    }
  };

  const handleDownload = async (highlight: Highlight) => {
    if (!highlight.videoUrl) return;
    
    try {
      const token = localStorage.getItem("auth_token");
      const fetchUrl = token 
        ? `/api/highlight-video/${highlight.id}?token=${encodeURIComponent(token)}`
        : `/api/highlight-video/${highlight.id}`;
      const response = await fetch(fetchUrl, {
        credentials: "include",
      });
      
      if (!response.ok) throw new Error("Erro ao baixar vídeo");
      
      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = `${highlight.title.replace(/\s+/g, "_")}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(downloadUrl);
    } catch (error) {
      toast({
        title: "Erro ao baixar",
        description: "Não foi possível baixar o vídeo",
        variant: "destructive",
      });
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2].map((i) => (
          <Card key={i} className="animate-pulse">
            <CardContent className="p-4">
              <div className="h-16 bg-muted rounded" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (!highlights || highlights.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      {highlights.map((highlight) => (
        <Card key={highlight.id} className="overflow-hidden">
          <CardContent className="p-3">
            <div className="flex items-center gap-3">
              <div className="relative w-20 h-14 bg-muted rounded overflow-hidden flex-shrink-0">
                {highlight.thumbnailUrl ? (
                  <img
                    src={highlight.thumbnailUrl}
                    alt={highlight.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Sparkles className="w-6 h-6 text-muted-foreground" />
                  </div>
                )}
                {highlight.status === "completed" && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                    <Play className="w-6 h-6 text-white" />
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <h4 className="font-medium text-sm truncate">{highlight.title}</h4>
                <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
                  {getStatusIcon(highlight.status)}
                  <span>{getStatusText(highlight.status)}</span>
                  {highlight.duration && <span>• {highlight.duration}</span>}
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {format(new Date(highlight.createdAt!), "dd/MM/yyyy 'às' HH:mm", {
                    locale: ptBR,
                  })}
                </p>
              </div>

              <div className="flex items-center gap-1">
                {highlight.status === "completed" && (
                  <>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => onPlayHighlight?.(highlight)}
                    >
                      <Play className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => handleDownload(highlight)}
                    >
                      <Download className="w-4 h-4" />
                    </Button>
                  </>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-destructive hover:text-destructive"
                  onClick={() => deleteHighlightMutation.mutate(highlight.id)}
                  disabled={deleteHighlightMutation.isPending}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {highlight.status === "failed" && highlight.errorMessage && (
              <p className="text-xs text-destructive mt-2 bg-destructive/10 p-2 rounded">
                {highlight.errorMessage}
              </p>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
