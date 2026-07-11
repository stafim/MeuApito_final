import { useState, useRef, useEffect, useCallback } from "react";
import { useLocation } from "wouter";
import { formatUTCTime } from "@/lib/timeUtils";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  X,
  MapPin,
  Calendar,
  Clock,
  ChevronUp,
  ChevronDown,
  Bookmark,
  BookmarkCheck,
  Share2,
  Download,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient, getAuthToken } from "@/lib/queryClient";
import type { ReplayWithDetails, SavedReplay } from "@shared/schema";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

interface VideoTimelineProps {
  replays: ReplayWithDetails[];
  initialIndex: number;
  onClose: () => void;
  hasAccess: boolean;
  gameDate?: string;
}

export function VideoTimeline({ replays, initialIndex, onClose, hasAccess, gameDate }: VideoTimelineProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const isSeekingRef = useRef(false);
  const controlsTimeoutRef = useRef<NodeJS.Timeout>();
  const closingRef = useRef(false);

  const handleClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    if (history.state?.videoTimeline) {
      history.back();
    } else {
      onClose();
    }
  }, [onClose]);

  useEffect(() => {
    history.pushState({ videoTimeline: true }, "");
    const handlePopState = () => {
      closingRef.current = true;
      onClose();
    };
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (controlsTimeoutRef.current) {
        clearTimeout(controlsTimeoutRef.current);
      }
    };
  }, []);
  const { toast } = useToast();
  const { isAuthenticated, user } = useAuth();
  const [, setLocation] = useLocation();

  const isAdmin = user?.userType === "admin";
  const canAccess = isAdmin || hasAccess;

  const { data: savedReplays } = useQuery<SavedReplay[]>({
    queryKey: ["/api/saved-replays"],
    enabled: isAuthenticated,
  });

  const currentReplay = replays[currentIndex];
  const isSaved = savedReplays?.some((sr) => sr.replayId === currentReplay?.id);

  const saveMutation = useMutation({
    mutationFn: async (replayId: string) => {
      const token = getAuthToken();
      const res = await fetch("/api/saved-replays", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ replayId }),
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to save replay");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/saved-replays"] });
      toast({ title: "Replay salvo!", description: "Adicionado aos seus favoritos" });
    },
  });

  const unsaveMutation = useMutation({
    mutationFn: async (replayId: string) => {
      const token = getAuthToken();
      const res = await fetch(`/api/saved-replays/${replayId}`, {
        method: "DELETE",
        credentials: "include",
        headers: token ? { "Authorization": `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Failed to unsave replay");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/saved-replays"] });
      toast({ title: "Replay removido", description: "Removido dos seus favoritos" });
    },
  });

  const scrollToIndex = useCallback((index: number) => {
    const container = containerRef.current;
    if (!container) return;
    
    const targetPosition = index * window.innerHeight;
    container.scrollTo({
      top: targetPosition,
      behavior: "smooth",
    });
  }, []);

  useEffect(() => {
    scrollToIndex(initialIndex);
  }, [initialIndex, scrollToIndex]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const scrollTop = container.scrollTop;
      const newIndex = Math.round(scrollTop / window.innerHeight);
      
      if (newIndex !== currentIndex && newIndex >= 0 && newIndex < replays.length) {
        setCurrentIndex(newIndex);
      }
    };

    container.addEventListener("scroll", handleScroll);
    return () => container.removeEventListener("scroll", handleScroll);
  }, [currentIndex, replays.length]);

  useEffect(() => {
    videoRefs.current.forEach((video, index) => {
      if (!video) return;
      
      if (index === currentIndex && canAccess) {
        video.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      } else {
        video.pause();
        video.currentTime = 0;
      }
    });
    setCurrentTime(0);
    setDuration(0);
  }, [currentIndex, canAccess]);

  useEffect(() => {
    const video = videoRefs.current[currentIndex];
    if (!video) return;

    const onTime = () => {
      if (!isSeekingRef.current) setCurrentTime(video.currentTime);
    };
    const onMeta = () => {
      if (Number.isFinite(video.duration)) setDuration(video.duration);
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);

    video.addEventListener("timeupdate", onTime);
    video.addEventListener("loadedmetadata", onMeta);
    video.addEventListener("durationchange", onMeta);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);

    if (Number.isFinite(video.duration) && video.duration > 0) {
      setDuration(video.duration);
    }

    return () => {
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("loadedmetadata", onMeta);
      video.removeEventListener("durationchange", onMeta);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
    };
  }, [currentIndex, canAccess, replays.length]);

  const formatTime = (seconds: number) => {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const handleSeek = (values: number[]) => {
    const video = videoRefs.current[currentIndex];
    if (!video) return;
    const newTime = values[0] ?? 0;
    setCurrentTime(newTime);
    video.currentTime = newTime;
    isSeekingRef.current = false;
    resetControlsTimeout();
  };

  const skip = (delta: number) => {
    const video = videoRefs.current[currentIndex];
    if (!video) return;
    const newTime = Math.max(0, Math.min((video.duration || 0), video.currentTime + delta));
    video.currentTime = newTime;
    setCurrentTime(newTime);
    resetControlsTimeout();
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleClose();
      } else if (e.key === "ArrowUp" && currentIndex > 0) {
        scrollToIndex(currentIndex - 1);
      } else if (e.key === "ArrowDown" && currentIndex < replays.length - 1) {
        scrollToIndex(currentIndex + 1);
      } else if (e.key === " ") {
        e.preventDefault();
        togglePlay();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentIndex, replays.length, scrollToIndex, handleClose]);

  const resetControlsTimeout = () => {
    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current);
    }
    setShowControls(true);
    controlsTimeoutRef.current = setTimeout(() => {
      setShowControls(false);
    }, 3000);
  };

  const togglePlay = () => {
    const video = videoRefs.current[currentIndex];
    if (!video || !canAccess) return;

    if (video.paused) {
      video.play().then(() => setIsPlaying(true));
    } else {
      video.pause();
      setIsPlaying(false);
    }
    resetControlsTimeout();
  };

  const toggleMute = () => {
    videoRefs.current.forEach((video) => {
      if (video) video.muted = !isMuted;
    });
    setIsMuted(!isMuted);
  };

  const handleSaveToggle = () => {
    if (!currentReplay) return;
    if (isSaved) {
      unsaveMutation.mutate(currentReplay.id);
    } else {
      saveMutation.mutate(currentReplay.id);
    }
  };

  const handleDownload = async () => {
    if (!currentReplay || !canAccess) return;
    
    try {
      toast({ title: "Iniciando download...", description: "Aguarde enquanto preparamos o arquivo" });
      
      const response = await fetch(`/api/video/${currentReplay.id}${gameDate ? `?gameDate=${gameDate}` : ""}`, { credentials: "include" });
      if (!response.ok) throw new Error("Falha ao baixar vídeo");
      
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      
      const startTime = new Date(currentReplay.startTime);
      const dateStr = format(startTime, "yyyy-MM-dd", { locale: ptBR });
      const timeStr = format(startTime, "HH-mm", { locale: ptBR });
      const courtName = currentReplay.court.name.replace(/[^a-zA-Z0-9]/g, "_");
      a.download = `${courtName}_${dateStr}_${timeStr}.mp4`;
      
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      
      toast({ title: "Download concluído!", description: "O vídeo foi salvo no seu dispositivo" });
    } catch {
      toast({ title: "Erro no download", description: "Não foi possível baixar o vídeo", variant: "destructive" });
    }
  };

  const handleShare = async () => {
    if (!currentReplay) return;
    
    const shareUrl = `${window.location.origin}/replay/${currentReplay.id}`;
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Replay - ${currentReplay.court.name}`,
          url: shareUrl,
        });
      } catch {
        await navigator.clipboard.writeText(shareUrl);
        toast({ title: "Link copiado!", description: "O link foi copiado para a área de transferência" });
      }
    } else {
      await navigator.clipboard.writeText(shareUrl);
      toast({ title: "Link copiado!", description: "O link foi copiado para a área de transferência" });
    }
  };

  const goToPrevious = () => {
    if (currentIndex > 0) {
      scrollToIndex(currentIndex - 1);
    }
  };

  const goToNext = () => {
    if (currentIndex < replays.length - 1) {
      scrollToIndex(currentIndex + 1);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black">
      <div
        ref={containerRef}
        className="h-full w-full overflow-y-scroll snap-y snap-mandatory scrollbar-hide"
        style={{ scrollSnapType: "y mandatory" }}
        onTouchStart={resetControlsTimeout}
        onMouseMove={resetControlsTimeout}
      >
        {replays.map((replay, index) => {
          const startTime = new Date(replay.startTime);
          const endTime = new Date(replay.endTime);
          const authToken = getAuthToken();
          const videoParams = new URLSearchParams();
          if (gameDate) videoParams.set("gameDate", gameDate);
          if (authToken) videoParams.set("token", authToken);
          const videoSrc = canAccess ? `/api/video/${replay.id}${videoParams.toString() ? `?${videoParams.toString()}` : ""}` : "";

          return (
            <div
              key={replay.id}
              className="h-[100dvh] w-full snap-start snap-always relative flex items-center justify-center"
              style={{ scrollSnapAlign: "start" }}
            >
              {canAccess ? (
                <video
                  ref={(el) => { videoRefs.current[index] = el; }}
                  src={videoSrc}
                  poster={replay.thumbnailUrl || undefined}
                  className="w-full h-full object-contain"
                  playsInline
                  loop
                  muted={isMuted}
                  onClick={togglePlay}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/20 to-primary/5">
                  <div className="text-center p-6">
                    <div className="w-20 h-20 rounded-full bg-white/10 flex items-center justify-center mx-auto mb-4">
                      <Play className="w-10 h-10 text-white/60" />
                    </div>
                    <h3 className="text-xl font-bold text-white mb-2">Acesso Restrito</h3>
                    <p className="text-white/70 mb-4">Adquira um plano para assistir</p>
                    <Button onClick={() => setLocation(`/replay/${replay.id}`)}>
                      Ver Planos
                    </Button>
                  </div>
                </div>
              )}

              <div className="absolute top-4 right-4 pointer-events-none select-none">
                <span className="text-white/70 text-lg font-bold tracking-wide drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">
                  UP Sports
                </span>
              </div>

              <div
                className={`absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-4 pt-8 transition-opacity duration-300 ${
                  showControls ? "opacity-100" : "opacity-0"
                }`}
                style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 1.25rem)" }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="max-w-2xl mx-auto space-y-3">
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-bold text-white truncate">{replay.court.name}</h2>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-white/70 text-xs mt-0.5">
                      {replay.field && <span className="text-white/85">{replay.field.name}</span>}
                      {replay.court.location && (
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {replay.court.location}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {format(startTime, "d 'de' MMM", { locale: ptBR })}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatUTCTime(startTime)} - {formatUTCTime(endTime)}
                      </span>
                    </div>
                  </div>

                  {canAccess && index === currentIndex && (
                    <div className="space-y-1.5" data-testid={`seek-bar-${replay.id}`}>
                      <Slider
                        value={[Math.min(currentTime, duration || 0)]}
                        max={duration || 0.0001}
                        step={0.1}
                        onValueChange={(v) => {
                          isSeekingRef.current = true;
                          setCurrentTime(v[0] ?? 0);
                        }}
                        onValueCommit={handleSeek}
                        onPointerDown={() => { isSeekingRef.current = true; }}
                        onPointerUp={() => { isSeekingRef.current = false; }}
                        onPointerCancel={() => { isSeekingRef.current = false; }}
                        onBlur={() => { isSeekingRef.current = false; }}
                        className="cursor-pointer"
                        aria-label="Avançar ou voltar o vídeo"
                      />
                      <div className="flex items-center justify-between text-[11px] font-medium text-white/80 tabular-nums">
                        <span data-testid={`time-current-${replay.id}`}>{formatTime(currentTime)}</span>
                        <span data-testid={`time-duration-${replay.id}`}>{formatTime(duration)}</span>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap">
                    {canAccess && (
                      <>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-white hover:bg-white/20 rounded-full w-10 h-10 sm:w-11 sm:h-11"
                          onClick={() => skip(-10)}
                          aria-label="Voltar 10 segundos"
                          data-testid="button-skip-back"
                        >
                          <SkipBack className="w-5 h-5" />
                        </Button>

                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-white hover:bg-white/20 rounded-full w-12 h-12 sm:w-14 sm:h-14 bg-white/10"
                          onClick={togglePlay}
                          aria-label={isPlaying && index === currentIndex ? "Pausar" : "Reproduzir"}
                          data-testid="button-play-pause"
                        >
                          {isPlaying && index === currentIndex ? (
                            <Pause className="w-6 h-6 sm:w-7 sm:h-7" />
                          ) : (
                            <Play className="w-6 h-6 sm:w-7 sm:h-7" />
                          )}
                        </Button>

                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-white hover:bg-white/20 rounded-full w-10 h-10 sm:w-11 sm:h-11"
                          onClick={() => skip(10)}
                          aria-label="Avançar 10 segundos"
                          data-testid="button-skip-forward"
                        >
                          <SkipForward className="w-5 h-5" />
                        </Button>

                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-white hover:bg-white/20 rounded-full w-10 h-10 sm:w-11 sm:h-11"
                          onClick={toggleMute}
                          aria-label={isMuted ? "Ativar som" : "Desativar som"}
                          data-testid="button-mute"
                        >
                          {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                        </Button>
                      </>
                    )}

                    {isAuthenticated && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="text-white hover:bg-white/20 rounded-full w-10 h-10 sm:w-11 sm:h-11"
                        onClick={handleSaveToggle}
                        aria-label={isSaved ? "Remover dos favoritos" : "Salvar nos favoritos"}
                        data-testid="button-save"
                      >
                        {isSaved ? <BookmarkCheck className="w-5 h-5" /> : <Bookmark className="w-5 h-5" />}
                      </Button>
                    )}

                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-white hover:bg-white/20 rounded-full w-10 h-10 sm:w-11 sm:h-11"
                      onClick={handleShare}
                      aria-label="Compartilhar"
                      data-testid="button-share"
                    >
                      <Share2 className="w-5 h-5" />
                    </Button>

                    {canAccess && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="text-white hover:bg-white/20 rounded-full w-10 h-10 sm:w-11 sm:h-11"
                        onClick={handleDownload}
                        aria-label="Baixar vídeo"
                        data-testid="button-download"
                      >
                        <Download className="w-5 h-5" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="absolute top-1/2 left-4 -translate-y-1/2 text-white/60 text-xs">
                <span>{index + 1} / {replays.length}</span>
              </div>
            </div>
          );
        })}
      </div>

      <Button
        variant="secondary"
        className="absolute top-4 left-4 z-10 bg-black/60 hover:bg-black/80 text-white border border-white/30 shadow-lg gap-2 px-4"
        onClick={handleClose}
      >
        <X className="w-5 h-5" />
        <span className="font-medium">Sair</span>
      </Button>

      <div className="absolute right-4 top-1/2 -translate-y-1/2 flex flex-col gap-2 z-10">
        <Button
          size="icon"
          variant="ghost"
          className="text-white hover:bg-white/20 rounded-full w-10 h-10 disabled:opacity-30"
          onClick={goToPrevious}
          disabled={currentIndex === 0}
        >
          <ChevronUp className="w-6 h-6" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="text-white hover:bg-white/20 rounded-full w-10 h-10 disabled:opacity-30"
          onClick={goToNext}
          disabled={currentIndex === replays.length - 1}
        >
          <ChevronDown className="w-6 h-6" />
        </Button>
      </div>
    </div>
  );
}
