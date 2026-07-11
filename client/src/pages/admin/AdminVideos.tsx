import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Video, Calendar, Clock, Building, MapPin, Download, Film, Sparkles, User, HardDrive, Trash2, Play, Pencil } from "lucide-react";
import { AdminLayout } from "@/components/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest, getAuthToken } from "@/lib/queryClient";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

interface VideoReport {
  id: string;
  startTime: string;
  endTime: string;
  videoUrl: string;
  thumbnailUrl: string | null;
  createdAt: string;
  fileSize: number;
  aiProcessed: string | null;
  aiIsGoal: string | null;
  aiPlayType: string | null;
  aiSummary: string | null;
  court: { id: string; name: string };
  field: { id: string; name: string } | null;
}

interface HighlightReport {
  id: string;
  title: string;
  status: string;
  videoUrl: string | null;
  thumbnailUrl: string | null;
  duration: string | null;
  createdAt: string;
  completedAt: string | null;
  fileSize: number;
  user: { firstName: string | null; lastName: string | null; email: string } | null;
}

const PLAY_TYPES = [
  "gol",
  "chute a gol",
  "jogada perigosa",
  "desarme",
  "falta",
  "escanteio",
  "lateral",
  "tiro de meta",
  "dribles",
  "passe",
  "outro",
];

function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function TableSkeleton() {
  return (
    <div className="space-y-3">
      {[...Array(5)].map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
    </div>
  );
}

function AiBadge({ video }: { video: VideoReport }) {
  if (!video.aiProcessed || video.aiProcessed === "false") {
    return <span className="text-xs text-muted-foreground italic">Pendente</span>;
  }
  if (video.aiIsGoal === "true") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300">
        ⚽ GOL
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-muted text-muted-foreground">
      {video.aiPlayType || "outro"}
    </span>
  );
}

export default function AdminVideos() {
  const { toast } = useToast();
  const [selectedVideo, setSelectedVideo] = useState<VideoReport | null>(null);
  const [selectedHighlight, setSelectedHighlight] = useState<HighlightReport | null>(null);
  const [editingAI, setEditingAI] = useState<VideoReport | null>(null);
  const [aiForm, setAiForm] = useState({ isGoal: false, playType: "outro", summary: "" });

  const { data: videos, isLoading: isLoadingVideos } = useQuery<VideoReport[]>({
    queryKey: ["/api/admin/videos"],
  });

  const { data: highlights, isLoading: isLoadingHighlights } = useQuery<HighlightReport[]>({
    queryKey: ["/api/admin/highlights"],
  });

  const deleteVideoMutation = useMutation({
    mutationFn: async (id: string) => {
      const token = getAuthToken();
      const res = await fetch(`/api/admin/videos/${id}`, {
        method: "DELETE",
        credentials: "include",
        headers: token ? { "Authorization": `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Falha ao excluir vídeo");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/videos"] });
      toast({ title: "Vídeo excluído", description: "O vídeo foi removido com sucesso" });
    },
    onError: () => {
      toast({ title: "Erro", description: "Não foi possível excluir o vídeo", variant: "destructive" });
    },
  });

  const deleteHighlightMutation = useMutation({
    mutationFn: async (id: string) => {
      const token = getAuthToken();
      const res = await fetch(`/api/admin/highlights/${id}`, {
        method: "DELETE",
        credentials: "include",
        headers: token ? { "Authorization": `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Falha ao excluir highlight");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/highlights"] });
      toast({ title: "Highlight excluído", description: "O highlight foi removido com sucesso" });
    },
    onError: () => {
      toast({ title: "Erro", description: "Não foi possível excluir o highlight", variant: "destructive" });
    },
  });

  const aiCorrectionMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: { isGoal: boolean; playType: string; summary: string } }) => {
      const res = await apiRequest("POST", `/api/admin/replays/${id}/ai-correction`, data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/videos"] });
      setEditingAI(null);
      toast({ title: "Correção salva", description: "A análise de IA foi atualizada com sucesso" });
    },
    onError: (e: Error) => {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    },
  });

  const openAiEditor = (video: VideoReport) => {
    setAiForm({
      isGoal: video.aiIsGoal === "true",
      playType: video.aiPlayType || "outro",
      summary: video.aiSummary || "",
    });
    setEditingAI(video);
  };

  const totalVideosSize = videos?.reduce((acc, v) => acc + (v.fileSize || 0), 0) || 0;
  const totalHighlightsSize = highlights?.reduce((acc, h) => acc + (h.fileSize || 0), 0) || 0;
  const totalSize = totalVideosSize + totalHighlightsSize;

  const formatVideoTime = (isoString: string): string => {
    if (isoString.includes("T")) {
      const [datePart, timePart] = isoString.split("T");
      const [year, month, day] = datePart.split("-");
      const time = timePart.substring(0, 5);
      return `${day}/${month}/${year} ${time}`;
    }
    return format(new Date(isoString), "dd/MM/yyyy HH:mm", { locale: ptBR });
  };

  const exportVideosToCSV = () => {
    if (!videos || videos.length === 0) return;
    const headers = ["Data de Envio", "Horário", "Quadra", "Cancha", "Início do Vídeo", "Fim do Vídeo", "Tamanho", "IA: Gol", "IA: Tipo", "IA: Resumo"];
    const rows = videos.map((video) => [
      video.createdAt ? format(new Date(video.createdAt), "dd/MM/yyyy", { locale: ptBR }) : "-",
      video.createdAt ? format(new Date(video.createdAt), "HH:mm", { locale: ptBR }) : "-",
      video.court.name,
      video.field?.name || "-",
      formatVideoTime(video.startTime),
      formatVideoTime(video.endTime),
      formatFileSize(video.fileSize),
      video.aiIsGoal === "true" ? "Sim" : video.aiIsGoal === "false" ? "Não" : "-",
      video.aiPlayType || "-",
      video.aiSummary || "-",
    ]);
    const csvContent = [headers.join(";"), ...rows.map((row) => row.map((cell) => `"${cell}"`).join(";"))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `videos_${format(new Date(), "yyyy-MM-dd")}.csv`;
    link.click();
  };

  const exportHighlightsToCSV = () => {
    if (!highlights || highlights.length === 0) return;
    const headers = ["Data de Criação", "Título", "Usuário", "Email", "Status", "Duração", "Tamanho"];
    const rows = highlights.map((h) => [
      h.createdAt ? format(new Date(h.createdAt), "dd/MM/yyyy HH:mm", { locale: ptBR }) : "-",
      h.title,
      h.user ? `${h.user.firstName || ""} ${h.user.lastName || ""}`.trim() : "-",
      h.user?.email || "-",
      h.status,
      h.duration || "-",
      formatFileSize(h.fileSize),
    ]);
    const csvContent = [headers.join(";"), ...rows.map((row) => row.map((cell) => `"${cell}"`).join(";"))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `highlights_${format(new Date(), "yyyy-MM-dd")}.csv`;
    link.click();
  };

  return (
    <AdminLayout>
      <div className="container mx-auto p-6 max-w-6xl">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-foreground flex items-center gap-2">
            <Film className="w-8 h-8 text-primary" />
            Vídeos e Highlights
          </h1>
          <p className="text-muted-foreground">Relatório de vídeos enviados e highlights criados</p>
        </div>

        <Card className="mb-6 bg-gradient-to-r from-primary/10 to-primary/5 border-primary/20">
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <HardDrive className="w-8 h-8 text-primary" />
                <div>
                  <p className="text-sm text-muted-foreground">Espaço Total Utilizado</p>
                  <p className="text-3xl font-bold text-primary">{formatFileSize(totalSize)}</p>
                </div>
              </div>
              <div className="flex gap-6 text-sm">
                <div className="text-center">
                  <p className="text-muted-foreground">Vídeos</p>
                  <p className="font-bold">{formatFileSize(totalVideosSize)}</p>
                </div>
                <div className="text-center">
                  <p className="text-muted-foreground">Highlights</p>
                  <p className="font-bold">{formatFileSize(totalHighlightsSize)}</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Vídeos Enviados</CardTitle>
              <Video className="w-4 h-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{videos?.length || 0}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Último Envio</CardTitle>
              <Clock className="w-4 h-4 text-blue-600" />
            </CardHeader>
            <CardContent>
              <div className="text-sm font-medium text-blue-600">
                {videos && videos.length > 0 && videos[0].createdAt
                  ? format(new Date(videos[0].createdAt), "dd/MM 'às' HH:mm", { locale: ptBR })
                  : "-"}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Highlights Criados</CardTitle>
              <Sparkles className="w-4 h-4 text-yellow-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{highlights?.length || 0}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Gols detectados</CardTitle>
              <span className="text-lg">⚽</span>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {videos?.filter(v => v.aiIsGoal === "true").length || 0}
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="videos" className="space-y-4">
          <TabsList>
            <TabsTrigger value="videos" className="flex items-center gap-2">
              <Video className="w-4 h-4" />
              Vídeos ({videos?.length || 0})
            </TabsTrigger>
            <TabsTrigger value="highlights" className="flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              Highlights ({highlights?.length || 0})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="videos">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Lista de Vídeos</CardTitle>
                <Button onClick={exportVideosToCSV} disabled={!videos || videos.length === 0} size="sm">
                  <Download className="w-4 h-4 mr-2" />
                  Exportar CSV
                </Button>
              </CardHeader>
              <CardContent>
                {isLoadingVideos ? (
                  <TableSkeleton />
                ) : videos && videos.length > 0 ? (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>
                            <div className="flex items-center gap-2">
                              <Calendar className="w-4 h-4" />
                              Data de Envio
                            </div>
                          </TableHead>
                          <TableHead>
                            <div className="flex items-center gap-2">
                              <Building className="w-4 h-4" />
                              Quadra
                            </div>
                          </TableHead>
                          <TableHead>
                            <div className="flex items-center gap-2">
                              <MapPin className="w-4 h-4" />
                              Cancha
                            </div>
                          </TableHead>
                          <TableHead>
                            <div className="flex items-center gap-2">
                              <Video className="w-4 h-4" />
                              Período
                            </div>
                          </TableHead>
                          <TableHead>
                            <div className="flex items-center gap-2">
                              <HardDrive className="w-4 h-4" />
                              Tamanho
                            </div>
                          </TableHead>
                          <TableHead>
                            <div className="flex items-center gap-2">
                              <Sparkles className="w-4 h-4" />
                              IA
                            </div>
                          </TableHead>
                          <TableHead className="w-[120px]">Ações</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {videos.map((video) => (
                          <TableRow key={video.id}>
                            <TableCell>
                              <div>
                                <span className="font-medium">
                                  {video.createdAt
                                    ? format(new Date(video.createdAt), "dd/MM/yyyy", { locale: ptBR })
                                    : "-"}
                                </span>
                                <p className="text-xs text-muted-foreground">
                                  {video.createdAt
                                    ? format(new Date(video.createdAt), "HH:mm:ss", { locale: ptBR })
                                    : "-"}
                                </p>
                              </div>
                            </TableCell>
                            <TableCell>
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary">
                                {video.court.name}
                              </span>
                            </TableCell>
                            <TableCell>
                              <span className="text-sm text-muted-foreground">
                                {video.field?.name || "-"}
                              </span>
                            </TableCell>
                            <TableCell>
                              <div className="text-sm">
                                <span className="text-muted-foreground">
                                  {video.startTime.includes("T")
                                    ? video.startTime.split("T")[1].substring(0, 5)
                                    : format(new Date(video.startTime), "HH:mm", { locale: ptBR })}
                                </span>
                                <span className="mx-1">-</span>
                                <span className="text-muted-foreground">
                                  {video.endTime.includes("T")
                                    ? video.endTime.split("T")[1].substring(0, 5)
                                    : format(new Date(video.endTime), "HH:mm", { locale: ptBR })}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell>
                              <span className="text-sm font-medium">{formatFileSize(video.fileSize)}</span>
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-col gap-1">
                                <AiBadge video={video} />
                                {video.aiSummary && (
                                  <p className="text-xs text-muted-foreground line-clamp-2 max-w-[200px]">
                                    {video.aiSummary}
                                  </p>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setSelectedVideo(video)}
                                  title="Reproduzir"
                                >
                                  <Play className="w-4 h-4" />
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openAiEditor(video)}
                                  title="Corrigir análise de IA"
                                >
                                  <Pencil className="w-4 h-4" />
                                </Button>
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button variant="destructive" size="sm" title="Excluir">
                                      <Trash2 className="w-4 h-4" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>Excluir vídeo?</AlertDialogTitle>
                                      <AlertDialogDescription>
                                        Esta ação não pode ser desfeita. O vídeo será removido permanentemente.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                      <AlertDialogAction
                                        onClick={() => deleteVideoMutation.mutate(video.id)}
                                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                      >
                                        Excluir
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <Video className="w-12 h-12 text-muted-foreground/50 mx-auto mb-3" />
                    <p className="text-muted-foreground">Nenhum vídeo enviado</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="highlights">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Lista de Highlights</CardTitle>
                <Button onClick={exportHighlightsToCSV} disabled={!highlights || highlights.length === 0} size="sm">
                  <Download className="w-4 h-4 mr-2" />
                  Exportar CSV
                </Button>
              </CardHeader>
              <CardContent>
                {isLoadingHighlights ? (
                  <TableSkeleton />
                ) : highlights && highlights.length > 0 ? (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>
                            <div className="flex items-center gap-2">
                              <Calendar className="w-4 h-4" />
                              Data
                            </div>
                          </TableHead>
                          <TableHead>
                            <div className="flex items-center gap-2">
                              <Sparkles className="w-4 h-4" />
                              Título
                            </div>
                          </TableHead>
                          <TableHead>
                            <div className="flex items-center gap-2">
                              <User className="w-4 h-4" />
                              Usuário
                            </div>
                          </TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>
                            <div className="flex items-center gap-2">
                              <HardDrive className="w-4 h-4" />
                              Tamanho
                            </div>
                          </TableHead>
                          <TableHead className="w-[80px]">Ações</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {highlights.map((highlight) => (
                          <TableRow key={highlight.id}>
                            <TableCell>
                              <span className="font-medium">
                                {highlight.createdAt
                                  ? format(new Date(highlight.createdAt), "dd/MM/yyyy HH:mm", { locale: ptBR })
                                  : "-"}
                              </span>
                            </TableCell>
                            <TableCell>
                              <span className="font-medium">{highlight.title}</span>
                            </TableCell>
                            <TableCell>
                              <div className="text-sm">
                                <span className="font-medium">
                                  {highlight.user
                                    ? `${highlight.user.firstName || ""} ${highlight.user.lastName || ""}`.trim() || "Sem nome"
                                    : "-"}
                                </span>
                                {highlight.user && (
                                  <p className="text-xs text-muted-foreground">{highlight.user.email}</p>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                  highlight.status === "completed"
                                    ? "bg-green-100 text-green-800"
                                    : highlight.status === "processing"
                                    ? "bg-yellow-100 text-yellow-800"
                                    : highlight.status === "failed"
                                    ? "bg-red-100 text-red-800"
                                    : "bg-gray-100 text-gray-800"
                                }`}
                              >
                                {highlight.status === "completed"
                                  ? "Concluído"
                                  : highlight.status === "processing"
                                  ? "Processando"
                                  : highlight.status === "failed"
                                  ? "Falhou"
                                  : highlight.status}
                              </span>
                            </TableCell>
                            <TableCell>
                              <span className="text-sm font-medium">{formatFileSize(highlight.fileSize)}</span>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                {highlight.videoUrl && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setSelectedHighlight(highlight)}
                                  >
                                    <Play className="w-4 h-4" />
                                  </Button>
                                )}
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button variant="destructive" size="sm">
                                      <Trash2 className="w-4 h-4" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>Excluir highlight?</AlertDialogTitle>
                                      <AlertDialogDescription>
                                        Esta ação não pode ser desfeita. O highlight será removido permanentemente.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                      <AlertDialogAction
                                        onClick={() => deleteHighlightMutation.mutate(highlight.id)}
                                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                      >
                                        Excluir
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <Sparkles className="w-12 h-12 text-muted-foreground/50 mx-auto mb-3" />
                    <p className="text-muted-foreground">Nenhum highlight criado</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Video player dialog */}
        <Dialog open={!!selectedVideo} onOpenChange={(open) => !open && setSelectedVideo(null)}>
          <DialogContent className="max-w-3xl">
            <DialogHeader>
              <DialogTitle>
                {selectedVideo && `${selectedVideo.court.name}${selectedVideo.field ? ` — ${selectedVideo.field.name}` : ""}`}
              </DialogTitle>
            </DialogHeader>
            {selectedVideo && (
              <video
                src={`/api/video/${selectedVideo.id}`}
                controls
                autoPlay
                className="w-full rounded-lg"
              />
            )}
          </DialogContent>
        </Dialog>

        {/* Highlight player dialog */}
        <Dialog open={!!selectedHighlight} onOpenChange={(open) => !open && setSelectedHighlight(null)}>
          <DialogContent className="max-w-3xl">
            <DialogHeader>
              <DialogTitle>{selectedHighlight?.title}</DialogTitle>
            </DialogHeader>
            {selectedHighlight?.videoUrl && (
              <video
                src={selectedHighlight.videoUrl}
                controls
                autoPlay
                className="w-full rounded-lg"
              />
            )}
          </DialogContent>
        </Dialog>

        {/* AI Correction dialog */}
        <Dialog open={!!editingAI} onOpenChange={(open) => !open && setEditingAI(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Pencil className="w-5 h-5" />
                Corrigir Análise de IA
              </DialogTitle>
            </DialogHeader>
            {editingAI && (
              <div className="space-y-4 py-2">
                <p className="text-sm text-muted-foreground">
                  {editingAI.court.name}{editingAI.field ? ` — ${editingAI.field.name}` : ""} ·{" "}
                  {editingAI.startTime.includes("T")
                    ? editingAI.startTime.split("T")[1].substring(0, 5)
                    : format(new Date(editingAI.startTime), "HH:mm")}
                </p>

                <div className="flex items-center gap-3">
                  <Switch
                    id="isGoal"
                    checked={aiForm.isGoal}
                    onCheckedChange={(checked) =>
                      setAiForm((f) => ({ ...f, isGoal: checked, playType: checked ? "gol" : f.playType === "gol" ? "chute a gol" : f.playType }))
                    }
                    data-testid="switch-is-goal"
                  />
                  <Label htmlFor="isGoal" className="flex items-center gap-1.5 cursor-pointer">
                    <span className="text-lg">⚽</span>
                    <span className="font-medium">Foi GOL</span>
                  </Label>
                </div>

                <div className="space-y-1.5">
                  <Label>Tipo de jogada</Label>
                  <Select
                    value={aiForm.playType}
                    onValueChange={(v) => setAiForm((f) => ({ ...f, playType: v }))}
                  >
                    <SelectTrigger data-testid="select-play-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PLAY_TYPES.map((t) => (
                        <SelectItem key={t} value={t}>{t}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="summary">Resumo</Label>
                  <Textarea
                    id="summary"
                    rows={3}
                    value={aiForm.summary}
                    onChange={(e) => setAiForm((f) => ({ ...f, summary: e.target.value }))}
                    placeholder="Descreva o que aconteceu na jogada..."
                    data-testid="textarea-ai-summary"
                  />
                </div>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditingAI(null)}>
                Cancelar
              </Button>
              <Button
                disabled={aiCorrectionMutation.isPending || !aiForm.summary.trim()}
                onClick={() => editingAI && aiCorrectionMutation.mutate({ id: editingAI.id, data: aiForm })}
                data-testid="button-save-ai-correction"
              >
                {aiCorrectionMutation.isPending ? "Salvando..." : "Salvar Correção"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AdminLayout>
  );
}
