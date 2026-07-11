import { useState, useRef, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Scissors, Loader2, Check } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { Replay } from "@shared/schema";

interface VideoEditorProps {
  replay: Replay;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function VideoEditor({ replay, open, onOpenChange }: VideoEditorProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [currentSecond, setCurrentSecond] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [title, setTitle] = useState(`Editado - ${new Date().toLocaleDateString('pt-BR')}`);
  const [startSecond, setStartSecond] = useState(0);
  const [endSecond, setEndSecond] = useState(0);
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    setStartSecond(0);
    setEndSecond(0);
    setCurrentSecond(0);
    setVideoDuration(0);
  }, [open, replay.id]);

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      setCurrentSecond(Math.floor(videoRef.current.currentTime));
    }
  };

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      const dur = Math.floor(videoRef.current.duration);
      setVideoDuration(dur);
      setEndSecond(dur);
    }
  };

  const handleSetStart = () => {
    if (currentSecond < endSecond) {
      setStartSecond(currentSecond);
      toast({ title: `Início definido: ${currentSecond} segundos` });
    } else {
      toast({ title: "O início deve ser antes do fim", variant: "destructive" });
    }
  };

  const handleSetEnd = () => {
    if (currentSecond > startSecond) {
      setEndSecond(currentSecond);
      toast({ title: `Fim definido: ${currentSecond} segundos` });
    } else {
      toast({ title: "O fim deve ser depois do início", variant: "destructive" });
    }
  };

  const jumpToSecond = (sec: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = sec;
      setCurrentSecond(sec);
    }
  };

  const handleSave = () => {
    if (endSecond <= startSecond) {
      toast({
        title: "Tempo inválido",
        description: "O tempo de fim deve ser maior que o tempo de início",
        variant: "destructive",
      });
      return;
    }
    if (startSecond < 0) {
      toast({
        title: "Tempo inválido",
        description: "O tempo de início não pode ser negativo",
        variant: "destructive",
      });
      return;
    }
    if (endSecond > videoDuration) {
      toast({
        title: "Tempo inválido",
        description: `O tempo de fim não pode ser maior que a duração do vídeo (${videoDuration}s)`,
        variant: "destructive",
      });
      return;
    }
    createEditedVideoMutation.mutate();
  };

  const createEditedVideoMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/edited-videos", {
        replayId: replay.id,
        title,
        trimStart: startSecond.toString(),
        trimEnd: endSecond.toString(),
        filter: "none",
        effects: [],
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/edited-videos"] });
      toast({ title: "Vídeo enviado para processamento!" });
      onOpenChange(false);
    },
    onError: (error: any) => {
      toast({
        title: "Erro ao processar vídeo",
        description: error.message || "Tente novamente",
        variant: "destructive",
      });
    },
  });

  const clipDuration = endSecond - startSecond;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg w-full p-4">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Scissors className="w-5 h-5" />
            Cortar Vídeo
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label className="text-base font-medium">Nome do vídeo</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Digite um nome para o vídeo"
              className="mt-1 text-lg"
              data-testid="input-title"
            />
          </div>

          <div className="bg-black rounded-lg overflow-hidden">
            <video
              ref={videoRef}
              src={`/api/video/${replay.id}`}
              className="w-full aspect-video"
              controls
              onTimeUpdate={handleTimeUpdate}
              onLoadedMetadata={handleLoadedMetadata}
              data-testid="video-player"
            />
          </div>

          <div className="text-center p-4 bg-primary/10 rounded-lg">
            <div className="text-4xl font-bold font-mono text-primary" data-testid="text-current-second">
              {currentSecond}s
            </div>
            <div className="text-sm text-muted-foreground">
              segundo atual (de {videoDuration}s)
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Início (segundo)</Label>
              <div className="flex gap-2">
                <Input
                  type="number"
                  value={startSecond}
                  onChange={(e) => setStartSecond(parseInt(e.target.value) || 0)}
                  className="font-mono text-center"
                  data-testid="input-start-second"
                />
                <Button 
                  variant="outline" 
                  onClick={() => jumpToSecond(startSecond)}
                  title="Ir para este segundo"
                >
                  Ir
                </Button>
              </div>
              <Button 
                variant="secondary" 
                className="w-full"
                onClick={handleSetStart}
                data-testid="button-set-start"
              >
                Definir início aqui ({currentSecond}s)
              </Button>
            </div>

            <div className="space-y-2">
              <Label>Fim (segundo)</Label>
              <div className="flex gap-2">
                <Input
                  type="number"
                  value={endSecond}
                  onChange={(e) => setEndSecond(parseInt(e.target.value) || 0)}
                  className="font-mono text-center"
                  data-testid="input-end-second"
                />
                <Button 
                  variant="outline" 
                  onClick={() => jumpToSecond(endSecond)}
                  title="Ir para este segundo"
                >
                  Ir
                </Button>
              </div>
              <Button 
                variant="secondary" 
                className="w-full"
                onClick={handleSetEnd}
                data-testid="button-set-end"
              >
                Definir fim aqui ({currentSecond}s)
              </Button>
            </div>
          </div>

          <div className="p-3 bg-muted rounded-lg text-center">
            <span className="text-muted-foreground">Corte: </span>
            <span className="font-bold">{startSecond}s</span>
            <span className="text-muted-foreground"> até </span>
            <span className="font-bold">{endSecond}s</span>
            <span className="text-muted-foreground"> = </span>
            <span className="font-bold text-primary">{clipDuration}s</span>
          </div>
        </div>

        <DialogFooter className="gap-2 mt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={handleSave}
            disabled={createEditedVideoMutation.isPending}
            data-testid="button-save"
          >
            {createEditedVideoMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Processando...
              </>
            ) : (
              <>
                <Check className="w-4 h-4 mr-2" />
                Salvar Corte
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
