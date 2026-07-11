import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Sparkles, Film, Check, Loader2, Scissors, Crown, AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { SavedReplayWithDetails, EditedVideo, Plan } from "@shared/schema";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

interface CreateHighlightDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  savedReplays: SavedReplayWithDetails[];
}

const TRANSITION_OPTIONS = [
  { value: "fade", label: "Suave (escurece entre os vídeos)" },
  { value: "slide", label: "Deslizante (um vídeo empurra o outro)" },
  { value: "zoom", label: "Aproximação (zoom entre os vídeos)" },
  { value: "none", label: "Direta (corte seco, sem efeito)" },
];

export function CreateHighlightDialog({
  open,
  onOpenChange,
  savedReplays,
}: CreateHighlightDialogProps) {
  const { toast } = useToast();
  const [title, setTitle] = useState("Melhores Momentos");
  const [selectedReplays, setSelectedReplays] = useState<string[]>([]);
  const [selectedEditedVideos, setSelectedEditedVideos] = useState<string[]>([]);
  const [transitionStyle, setTransitionStyle] = useState("fade");
  const [showLimitReached, setShowLimitReached] = useState(false);

  const { data: editedVideos } = useQuery<EditedVideo[]>({
    queryKey: ["/api/edited-videos"],
    enabled: open,
  });

  const { data: plans = [] } = useQuery<Plan[]>({
    queryKey: ["/api/plans"],
    enabled: showLimitReached,
  });

  const premiumPlans = plans.filter(p => p.isPremium === "true");

  const purchasePlanMutation = useMutation({
    mutationFn: async (planId: string) => {
      const today = new Date().toISOString().split("T")[0];
      return apiRequest("POST", "/api/purchase-plan", { 
        planId, 
        selectedDate: today 
      });
    },
    onSuccess: () => {
      toast({
        title: "Plano adquirido!",
        description: "Seu plano foi ativado com sucesso. Tente criar o highlight novamente.",
      });
      setShowLimitReached(false);
      queryClient.invalidateQueries({ queryKey: ["/api/user-plans"] });
      queryClient.invalidateQueries({ queryKey: ["/api/highlights"] });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao adquirir plano",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const completedEditedVideos = editedVideos?.filter(v => v.status === "completed") || [];

  const createHighlightMutation = useMutation({
    mutationFn: async (data: {
      title: string;
      replayIds: string[];
      editedVideoIds?: string[];
      musicTrack: string;
      includeEmojis: boolean;
      transitionStyle: string;
    }) => {
      return apiRequest("POST", "/api/highlights", data);
    },
    onSuccess: () => {
      toast({
        title: "Highlight em criação!",
        description: "Seu vídeo está sendo processado. Aguarde alguns minutos.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/highlights"] });
      onOpenChange(false);
      resetForm();
    },
    onError: (error: Error & { code?: string }) => {
      if (error.message?.includes("Limite") || error.message?.includes("LIMIT_REACHED")) {
        setShowLimitReached(true);
      } else {
        toast({
          title: "Erro ao criar highlight",
          description: error.message,
          variant: "destructive",
        });
      }
    },
  });

  const resetForm = () => {
    setTitle("Melhores Momentos");
    setSelectedReplays([]);
    setSelectedEditedVideos([]);
    setTransitionStyle("fade");
    setShowLimitReached(false);
  };

  const toggleReplay = (replayId: string) => {
    setSelectedReplays((prev) =>
      prev.includes(replayId)
        ? prev.filter((id) => id !== replayId)
        : [...prev, replayId]
    );
  };

  const toggleEditedVideo = (videoId: string) => {
    setSelectedEditedVideos((prev) =>
      prev.includes(videoId)
        ? prev.filter((id) => id !== videoId)
        : [...prev, videoId]
    );
  };

  const totalSelected = selectedReplays.length + selectedEditedVideos.length;

  const handleSubmit = () => {
    if (totalSelected < 2) {
      toast({
        title: "Selecione pelo menos 2 vídeos",
        description: "Para criar um highlight, você precisa de no mínimo 2 vídeos.",
        variant: "destructive",
      });
      return;
    }

    createHighlightMutation.mutate({
      title,
      replayIds: selectedReplays,
      editedVideoIds: selectedEditedVideos,
      musicTrack: "none",
      includeEmojis: true,
      transitionStyle,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary" />
            Criar Highlight
          </DialogTitle>
          <DialogDescription>
            Combine seus vídeos salvos em um único vídeo de melhores momentos
          </DialogDescription>
        </DialogHeader>

        {showLimitReached ? (
          <div className="space-y-4 py-4">
            <div className="flex items-center gap-3 p-4 bg-amber-500/10 border border-amber-500/20 rounded-lg">
              <AlertTriangle className="w-6 h-6 text-amber-500 flex-shrink-0" />
              <div>
                <p className="font-medium text-foreground">Limite de highlights atingido</p>
                <p className="text-sm text-muted-foreground">
                  Você atingiu o limite de highlights do seu plano. Faça upgrade para um plano premium e tenha acesso ilimitado.
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="font-semibold flex items-center gap-2">
                <Crown className="w-4 h-4 text-amber-500" />
                Planos Premium
              </h3>
              
              {premiumPlans.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  Nenhum plano premium disponível no momento.
                </p>
              ) : (
                <div className="space-y-2">
                  {premiumPlans.map((plan) => (
                    <Card 
                      key={plan.id} 
                      className="hover-elevate cursor-pointer" 
                      onClick={() => purchasePlanMutation.mutate(plan.id)}
                      data-testid={`plan-card-${plan.id}`}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <h4 className="font-medium">{plan.name}</h4>
                              <Badge className="text-xs bg-amber-500">Premium</Badge>
                              {plan.usageDays === "30" && (
                                <Badge variant="secondary" className="text-xs">Mensal</Badge>
                              )}
                            </div>
                            <p className="text-sm text-muted-foreground">
                              Acesso por {plan.usageDays} dias
                            </p>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className="text-lg font-bold">
                              R$ {parseFloat(plan.cost).toFixed(2).replace(".", ",")}
                            </p>
                            <Button 
                              size="sm" 
                              className="mt-2"
                              disabled={purchasePlanMutation.isPending}
                            >
                              {purchasePlanMutation.isPending ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                "Comprar"
                              )}
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>

            <div className="flex gap-2 pt-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setShowLimitReached(false)}
              >
                Voltar
              </Button>
              <Button
                className="flex-1"
                onClick={() => {
                  onOpenChange(false);
                  window.location.href = "/subscription";
                }}
              >
                <Crown className="w-4 h-4 mr-2" />
                Ver Planos
              </Button>
            </div>
          </div>
        ) : (
        <div className="space-y-6 py-4">
          <div className="space-y-2">
            <Label htmlFor="title">Título do Highlight</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Melhores Momentos do Jogo"
            />
          </div>

          <div className="space-y-2">
            <Label>
              Selecione os vídeos ({totalSelected} selecionados)
            </Label>
            <Tabs defaultValue="replays" className="w-full">
              <TabsList className="w-full">
                <TabsTrigger value="replays" className="flex-1">
                  Replays ({savedReplays.length})
                </TabsTrigger>
                <TabsTrigger value="edited" className="flex-1">
                  <Scissors className="w-3 h-3 mr-1" />
                  Editados ({completedEditedVideos.length})
                </TabsTrigger>
              </TabsList>
              
              <TabsContent value="replays" className="mt-2">
                <div className="space-y-2 max-h-48 overflow-y-auto border rounded-lg p-2">
                  {savedReplays.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      Nenhum replay salvo
                    </p>
                  ) : (
                    savedReplays.map((savedReplay) => {
                      const isSelected = selectedReplays.includes(savedReplay.replay.id);
                      return (
                        <div
                          key={savedReplay.id}
                          onClick={() => toggleReplay(savedReplay.replay.id)}
                          className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-primary/10 border border-primary"
                              : "hover:bg-muted border border-transparent"
                          }`}
                        >
                          <div
                            className={`w-5 h-5 rounded flex items-center justify-center ${
                              isSelected
                                ? "bg-primary text-primary-foreground"
                                : "border-2 border-muted-foreground"
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">
                              {savedReplay.replay.court.name}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {format(
                                new Date(savedReplay.replay.startTime),
                                "dd/MM/yyyy 'às' HH:mm",
                                { locale: ptBR }
                              )}
                            </p>
                          </div>
                          {savedReplay.replay.thumbnailUrl && (
                            <img
                              src={savedReplay.replay.thumbnailUrl}
                              alt=""
                              className="w-12 h-8 object-cover rounded"
                            />
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </TabsContent>

              <TabsContent value="edited" className="mt-2">
                <div className="space-y-2 max-h-48 overflow-y-auto border rounded-lg p-2">
                  {completedEditedVideos.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      Nenhum vídeo editado disponível
                    </p>
                  ) : (
                    completedEditedVideos.map((video) => {
                      const isSelected = selectedEditedVideos.includes(video.id);
                      return (
                        <div
                          key={video.id}
                          onClick={() => toggleEditedVideo(video.id)}
                          className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-primary/10 border border-primary"
                              : "hover:bg-muted border border-transparent"
                          }`}
                        >
                          <div
                            className={`w-5 h-5 rounded flex items-center justify-center ${
                              isSelected
                                ? "bg-primary text-primary-foreground"
                                : "border-2 border-muted-foreground"
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">
                              {video.title}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {video.duration || "0:00"}
                            </p>
                          </div>
                          {video.thumbnailUrl && (
                            <img
                              src={video.thumbnailUrl}
                              alt=""
                              className="w-12 h-8 object-cover rounded"
                            />
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </TabsContent>
            </Tabs>
            {totalSelected < 2 && (
              <p className="text-xs text-muted-foreground">
                Selecione pelo menos 2 vídeos para criar o highlight
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Film className="w-4 h-4" />
              Estilo de Transição
            </Label>
            <Select value={transitionStyle} onValueChange={setTransitionStyle}>
              <SelectTrigger>
                <SelectValue placeholder="Escolha um estilo" />
              </SelectTrigger>
              <SelectContent>
                {TRANSITION_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex gap-3">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              className="flex-1"
              onClick={handleSubmit}
              disabled={totalSelected < 2 || createHighlightMutation.isPending}
            >
              {createHighlightMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Criando...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 mr-2" />
                  Criar Highlight
                </>
              )}
            </Button>
          </div>
        </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
