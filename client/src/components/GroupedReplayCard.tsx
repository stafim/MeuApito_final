import { useRef, useState, useEffect, useCallback } from "react";
import { Play, Clock, Video, Layers, Maximize2, X, Pause, Volume2, VolumeX, Sparkles, Lock, Bookmark, BookmarkCheck, Download, Loader2, Trophy, ListVideo } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { formatUTCTime } from "@/lib/timeUtils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest, getAuthToken } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import type { ReplayWithDetails, SavedReplay } from "@shared/schema";

// ── Classification config ───────────────────────────────────────────────────
const CLASSIFICATIONS = [
  { key: "gol",          label: "GOL",          emoji: "⚽" },
  { key: "golaco",       label: "Golaço",       emoji: "🌟" },
  { key: "defesaca",     label: "Defesaça !",   emoji: "🧤" },
  { key: "boa_jogada",   label: "Boa jogada",   emoji: "⭐" },
  { key: "bizarro",      label: "Bizarro",      emoji: "😂" },
  { key: "jogada_forte", label: "Jogada forte", emoji: "💪" },
] as const;

type ClassificationKey = typeof CLASSIFICATIONS[number]["key"];

interface ClassificationData {
  counts: Record<string, number>;
  userClassification: string | null;
}

function ReplayClassification({ replayId }: { replayId: string }) {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["/api/replays/classifications", replayId];
  const [collapsed, setCollapsed] = useState(false);
  const initializedRef = useRef(false);

  const { data } = useQuery<ClassificationData>({
    queryKey,
    queryFn: async () => {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`/api/replays/${replayId}/classifications`, { headers });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  // Start collapsed if user already voted (only on first load)
  useEffect(() => {
    if (!initializedRef.current && data !== undefined) {
      initializedRef.current = true;
      if (data.userClassification) setCollapsed(true);
    }
  }, [data]);

  const mutation = useMutation({
    mutationFn: async (classification: ClassificationKey) => {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`/api/replays/${replayId}/classify`, {
        method: "POST",
        headers,
        body: JSON.stringify({ classification }),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json() as Promise<ClassificationData>;
    },
    onSuccess: (newData) => {
      queryClient.setQueryData(queryKey, newData);
      queryClient.invalidateQueries({ queryKey: ["/api/replays/classifications/batch"] });
      // Collapse like a curtain after voting; stay open if vote was removed
      if (newData.userClassification) {
        setTimeout(() => setCollapsed(true), 350);
      }
    },
  });

  const userPick = data?.userClassification ?? null;
  const counts = data?.counts ?? {};

  // Only show categories with at least 1 vote for the summary badges
  const summaryItems = CLASSIFICATIONS.filter(c => (counts[c.key] ?? 0) > 0);

  return (
    <div className="border-t border-border/50">
      {/* ── Summary row — always visible ── */}
      <div className="flex items-center gap-2 px-4 py-2">
        <div className="flex flex-wrap gap-1.5 flex-1 min-w-0">
          {summaryItems.length > 0 ? (
            summaryItems.map(({ key, emoji, label }) => {
              const count = counts[key];
              const isMyPick = userPick === key;
              return (
                <span
                  key={key}
                  title={label}
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold border
                    ${isMyPick
                      ? "bg-primary/10 border-primary text-primary"
                      : "bg-muted/60 border-border text-muted-foreground"}`}
                >
                  <span>{emoji}</span>
                  <span>{count}</span>
                </span>
              );
            })
          ) : (
            <span className="text-[11px] text-muted-foreground/60">Nenhuma classificação ainda</span>
          )}
        </div>

        {/* Toggle button */}
        {isAuthenticated && (
          <button
            onClick={() => setCollapsed(v => !v)}
            className="shrink-0 text-[11px] font-semibold text-primary hover:opacity-75 transition-opacity"
            data-testid={`btn-toggle-classify-${replayId}`}
          >
            {collapsed ? "Classificar" : "Fechar"}
          </button>
        )}
        {!isAuthenticated && (
          <span className="shrink-0 text-[11px] text-muted-foreground/60">Entre para classificar</span>
        )}
      </div>

      {/* ── Collapsible panel — curtain animation ── */}
      <div
        className="overflow-hidden transition-all duration-300 ease-in-out"
        style={{ maxHeight: collapsed ? 0 : 200, opacity: collapsed ? 0 : 1 }}
      >
        <div className="px-4 pb-3 grid grid-cols-3 gap-1.5">
          {CLASSIFICATIONS.map(({ key, label, emoji }) => {
            const isSelected = userPick === key;
            const count = counts[key] ?? 0;
            return (
              <button
                key={key}
                data-testid={`btn-classify-${key}-${replayId}`}
                onClick={() => { if (!isAuthenticated) return; mutation.mutate(key); }}
                disabled={!isAuthenticated || mutation.isPending}
                className={`flex flex-col items-center gap-0.5 rounded-xl py-2 px-1 border transition-all duration-150 select-none
                  ${isSelected
                    ? "border-primary bg-primary/10 shadow-sm scale-[1.03]"
                    : "border-border bg-muted/40 hover:border-primary/50 hover:bg-muted/70"}
                  ${!isAuthenticated ? "opacity-50 cursor-not-allowed" : "cursor-pointer active:scale-95"}
                `}
              >
                <span className="text-2xl leading-none">{emoji}</span>
                <span className={`text-[10px] font-semibold leading-tight text-center ${isSelected ? "text-primary" : "text-muted-foreground"}`}>
                  {label}
                </span>
                {count > 0 && (
                  <span className={`text-[10px] font-bold ${isSelected ? "text-primary" : "text-muted-foreground/70"}`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── Save button ─────────────────────────────────────────────────────────────
function SaveReplayButton({ replayId }: { replayId: string }) {
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();

  const { data: savedReplays } = useQuery<SavedReplay[]>({
    queryKey: ["/api/saved-replays"],
    enabled: isAuthenticated,
  });

  const isSaved = savedReplays?.some((sr) => sr.replayId === replayId) ?? false;

  const saveMutation = useMutation({
    mutationFn: async () => {
      const token = getAuthToken();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      if (isSaved) {
        await fetch(`/api/saved-replays/${replayId}`, { method: "DELETE", credentials: "include", headers });
      } else {
        await fetch("/api/saved-replays", { method: "POST", credentials: "include", headers, body: JSON.stringify({ replayId }) });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/saved-replays"] });
    },
  });

  if (!isAuthenticated) return null;

  return (
    <button
      data-testid={`btn-save-replay-${replayId}`}
      onClick={(e) => { e.stopPropagation(); saveMutation.mutate(); }}
      disabled={saveMutation.isPending}
      title={isSaved ? "Remover dos salvos" : "Salvar vídeo"}
      className={`flex items-center justify-center w-8 h-8 rounded-full border transition-all duration-150
        ${isSaved
          ? "bg-primary/10 border-primary text-primary"
          : "bg-muted/50 border-border text-muted-foreground hover:border-primary/50 hover:text-primary hover:bg-primary/5"}
        ${saveMutation.isPending ? "opacity-50 cursor-wait" : "cursor-pointer active:scale-90"}
      `}
    >
      {isSaved
        ? <BookmarkCheck className="w-4 h-4" />
        : <Bookmark className="w-4 h-4" />}
    </button>
  );
}

// ── Download gold (Mérito de Ouro) button ────────────────────────────────────
function DownloadGoldButton({ replayId, startTime }: { replayId: string; startTime: Date }) {
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`/api/replays/${replayId}/download-gold`, { credentials: "include", headers });
      if (!res.ok) throw new Error("Falha ao baixar");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const dateStr = format(startTime, "dd-MM-yyyy_HH-mm", { locale: ptBR });
      a.download = `merito-de-ouro-${dateStr}.mp4`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      console.error("Erro ao baixar vídeo Mérito de Ouro:", err);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <button
      data-testid={`btn-download-gold-${replayId}`}
      onClick={handleDownload}
      disabled={isDownloading}
      title="Baixar Mérito de Ouro — vídeo com selo dourado MeuApito"
      className={`flex items-center justify-center gap-1 h-8 px-2.5 rounded-full border transition-all duration-150
        bg-amber-400/15 border-amber-400 text-amber-500 hover:bg-amber-400/30 hover:text-amber-400 hover:shadow-[0_0_8px_rgba(251,191,36,0.4)]
        ${isDownloading ? "opacity-60 cursor-wait" : "cursor-pointer active:scale-90"}
      `}
    >
      {isDownloading
        ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
        : <Trophy className="w-3.5 h-3.5" />}
      <span className="text-[11px] font-bold leading-none tracking-wide">Ouro</span>
    </button>
  );
}

// ── Download button ──────────────────────────────────────────────────────────
function DownloadReplayButton({ replayId, startTime }: { replayId: string; startTime: Date }) {
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const token = getAuthToken();
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const res = await fetch(`/api/video/${replayId}`, { credentials: "include", headers });
      if (!res.ok) throw new Error("Falha ao baixar");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const dateStr = format(startTime, "dd-MM-yyyy_HH-mm", { locale: ptBR });
      a.download = `replay-${dateStr}.mp4`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      console.error("Erro ao baixar vídeo:", err);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <button
      data-testid={`btn-download-replay-${replayId}`}
      onClick={handleDownload}
      disabled={isDownloading}
      title="Baixar vídeo"
      className={`flex items-center justify-center w-8 h-8 rounded-full border transition-all duration-150
        bg-muted/50 border-border text-muted-foreground hover:border-primary/50 hover:text-primary hover:bg-primary/5
        ${isDownloading ? "opacity-50 cursor-wait" : "cursor-pointer active:scale-90"}
      `}
    >
      {isDownloading
        ? <Loader2 className="w-4 h-4 animate-spin" />
        : <Download className="w-4 h-4" />}
    </button>
  );
}

// ── InlineMiniPlayer ────────────────────────────────────────────────────────
interface GroupedReplayCardProps {
  replays: ReplayWithDetails[];
  activeReplayId?: string | null;
  onPlay: (replay: ReplayWithDetails) => void;
  onExpand: (replay: ReplayWithDetails) => void;
  onWatchSequence?: (replays: ReplayWithDetails[]) => void;
  locked?: boolean;
  onLocked?: () => void;
  isMostClassified?: boolean;
}

function GoldenArc() {
  return (
    <div className="pointer-events-none absolute -top-3.5 left-0 right-0 flex justify-center z-10 overflow-visible">
      <svg width="88%" height="22" viewBox="0 0 260 22" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="arcGold" x1="0" y1="0" x2="260" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#f59e0b" stopOpacity="0"/>
            <stop offset="0.25" stopColor="#fbbf24"/>
            <stop offset="0.5" stopColor="#fde68a"/>
            <stop offset="0.75" stopColor="#fbbf24"/>
            <stop offset="1" stopColor="#f59e0b" stopOpacity="0"/>
          </linearGradient>
          <filter id="arcGlow">
            <feGaussianBlur stdDeviation="2.5" result="blur"/>
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>
        <path d="M4 20 Q130 -2 256 20" stroke="url(#arcGold)" strokeWidth="2.5" fill="none" strokeLinecap="round" filter="url(#arcGlow)"/>
      </svg>
    </div>
  );
}

function InlineMiniPlayer({
  replay,
  onClose,
  onExpand,
}: {
  replay: ReplayWithDetails;
  onClose: () => void;
  onExpand: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showControls, setShowControls] = useState(true);
  const hideTimeout = useRef<NodeJS.Timeout>();

  const resetHide = useCallback(() => {
    if (hideTimeout.current) clearTimeout(hideTimeout.current);
    setShowControls(true);
    hideTimeout.current = setTimeout(() => setShowControls(false), 3000);
  }, []);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.play().then(() => setIsPlaying(true)).catch(() => {});
    resetHide();
    return () => {
      if (hideTimeout.current) clearTimeout(hideTimeout.current);
    };
  }, [resetHide]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onTime = () => setCurrentTime(v.currentTime);
    const onMeta = () => { if (isFinite(v.duration)) setDuration(v.duration); };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("loadedmetadata", onMeta);
    v.addEventListener("durationchange", onMeta);
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    return () => {
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("durationchange", onMeta);
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
    };
  }, []);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) { v.play(); } else { v.pause(); }
    resetHide();
  };

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setIsMuted(v.muted);
    resetHide();
  };

  const handleSeek = (vals: number[]) => {
    const v = videoRef.current;
    if (!v || !vals[0] === undefined) return;
    v.currentTime = vals[0]!;
    setCurrentTime(vals[0]!);
    resetHide();
  };

  const fmt = (s: number) => {
    if (!isFinite(s) || s < 0) return "0:00";
    return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  };

  return (
    <div
      className="relative aspect-video bg-black select-none"
      onMouseMove={resetHide}
      onTouchStart={resetHide}
      onClick={resetHide}
    >
      <video
        ref={videoRef}
        src={`/api/video/${replay.id}`}
        className="w-full h-full object-contain"
        playsInline
      />

      <div
        className={`absolute inset-0 transition-opacity duration-300 ${showControls ? "opacity-100" : "opacity-0 pointer-events-none"}`}
      >
        {/* Top bar */}
        <div className="absolute top-0 left-0 right-0 flex items-center justify-between p-2 bg-gradient-to-b from-black/70 to-transparent">
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-white hover:bg-white/20 rounded-full"
            onClick={(e) => { e.stopPropagation(); onClose(); }}
          >
            <X className="w-4 h-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8 text-white hover:bg-white/20 rounded-full"
            onClick={(e) => { e.stopPropagation(); onExpand(); }}
            title="Expandir para tela cheia"
          >
            <Maximize2 className="w-4 h-4" />
          </Button>
        </div>

        {/* Center play/pause */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <button
            className="w-12 h-12 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center pointer-events-auto"
            onClick={togglePlay}
          >
            {isPlaying
              ? <Pause className="w-5 h-5 text-white fill-white" />
              : <Play className="w-5 h-5 text-white fill-white ml-0.5" />
            }
          </button>
        </div>

        {/* Bottom controls */}
        <div className="absolute bottom-0 left-0 right-0 px-3 pb-2 pt-6 bg-gradient-to-t from-black/70 to-transparent space-y-1">
          <Slider
            min={0}
            max={duration || 1}
            step={0.1}
            value={[currentTime]}
            onValueChange={handleSeek}
            className="h-1 cursor-pointer [&>span:first-child]:h-1 [&>span:first-child]:bg-white/30 [&_[role=slider]]:h-3 [&_[role=slider]]:w-3 [&_[role=slider]]:border-0 [&_[role=slider]]:bg-white [&>span:first-child>span]:bg-white"
          />
          <div className="flex items-center justify-between">
            <span className="text-white/80 text-xs">{fmt(currentTime)} / {fmt(duration)}</span>
            <button onClick={toggleMute} className="text-white/80 hover:text-white">
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function GroupedReplayCard({
  replays,
  activeReplayId,
  onPlay,
  onExpand,
  onWatchSequence,
  locked = false,
  onLocked,
  isMostClassified = false,
}: GroupedReplayCardProps) {
  if (replays.length === 0) return null;

  const firstReplay = replays[0];
  const startTime = new Date(firstReplay.startTime);
  const cameraCount = replays.length;

  const activeReplay = replays.find((r) => r.id === activeReplayId) ?? null;

  const handleWatchSequence = (e: React.MouseEvent) => {
    e.stopPropagation();
    console.log('[DEBUG] handleWatchSequence called');
    if (locked) { onLocked?.(); return; }
    if (onWatchSequence) onWatchSequence(replays);
    else onExpand(firstReplay);
  };

  const Thumbnail = ({ replay, className }: { replay: ReplayWithDetails; className?: string }) => (
    <div className={`relative overflow-hidden bg-gradient-to-br from-primary/20 to-primary/5 ${className}`}>
      {replay.thumbnailUrl ? (
        <img src={replay.thumbnailUrl} alt="Replay thumbnail" className="w-full h-full object-cover" />
      ) : (
        <div className="w-full h-full flex items-center justify-center">
          <Video className="w-8 h-8 text-primary/40" />
        </div>
      )}
    </div>
  );

  const LockOverlay = ({ small = false }: { small?: boolean }) => (
    <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px] flex flex-col items-center justify-center gap-1.5">
      <div className={`rounded-full bg-white/15 ring-2 ring-white/30 flex items-center justify-center ${small ? "w-9 h-9" : "w-14 h-14"}`}>
        <Lock className={`text-white ${small ? "w-4 h-4" : "w-6 h-6"}`} />
      </div>
      {!small && (
        <span className="text-white/80 text-xs font-medium bg-black/40 px-2 py-0.5 rounded-full">
          Toque para liberar
        </span>
      )}
    </div>
  );

  if (cameraCount === 1) {
    return (
      <div className="relative">
        {isMostClassified && <GoldenArc />}
        <div
          data-testid={`card-replay-${firstReplay.id}`}
          className={`rounded-2xl bg-card overflow-hidden transition-shadow ${
            isMostClassified
              ? "border-2 border-yellow-400 shadow-[0_0_22px_rgba(250,204,21,0.35)] hover:shadow-[0_0_30px_rgba(250,204,21,0.5)]"
              : "border border-border shadow-sm hover:shadow-md"
          }`}
        >
        {isMostClassified && (
          <div className="flex items-center justify-center gap-2 bg-gradient-to-r from-yellow-600 via-amber-400 to-yellow-600 py-1.5 px-3">
            <Trophy className="w-3.5 h-3.5 text-yellow-900" />
            <span className="text-xs font-bold text-yellow-900 tracking-wide">Mais votado pela comunidade</span>
            <Trophy className="w-3.5 h-3.5 text-yellow-900" />
          </div>
        )}
        {!locked && activeReplay?.id === firstReplay.id ? (
          <InlineMiniPlayer
            replay={firstReplay}
            onClose={() => onPlay(firstReplay)}
            onExpand={() => onExpand(firstReplay)}
          />
        ) : (
          <div
            className="relative aspect-video cursor-pointer group"
            onClick={() => locked ? onLocked?.() : onPlay(firstReplay)}
          >
            <Thumbnail replay={firstReplay} className="w-full h-full" />
            {locked ? (
              <LockOverlay />
            ) : (
              <div className="absolute inset-0 bg-black/20 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                <div className="w-14 h-14 rounded-full bg-white/90 group-hover:bg-white flex items-center justify-center shadow-lg transition-all group-hover:scale-105">
                  <Play className="w-6 h-6 text-primary fill-primary ml-1" />
                </div>
              </div>
            )}
            <div className="absolute top-3 left-3 flex items-center gap-2">
              <Badge className="bg-black/60 text-white border-0 backdrop-blur-sm text-xs font-medium">
                {format(startTime, "dd/MM", { locale: ptBR })}
              </Badge>
            </div>
            {firstReplay.aiIsGoal === "true" && (
              <div className="absolute top-3 right-3">
                <span className="text-2xl drop-shadow-lg" title="GOL!">⚽</span>
              </div>
            )}
          </div>
        )}

        <div className="px-4 py-3 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-muted-foreground" />
                <span className="text-base font-semibold text-foreground">{formatUTCTime(startTime)}</span>
              </div>
              <span className="text-sm text-muted-foreground capitalize">
                {format(startTime, "EEEE", { locale: ptBR })}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {activeReplay?.id === firstReplay.id && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 gap-1 text-xs text-primary"
                  onClick={() => onExpand(firstReplay)}
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  Expandir
                </Button>
              )}
              <span className="text-xs text-muted-foreground">1 câmera</span>
              {!locked && <SaveReplayButton replayId={firstReplay.id} />}
              {!locked && <DownloadReplayButton replayId={firstReplay.id} startTime={startTime} />}
              {!locked && isMostClassified && <DownloadGoldButton replayId={firstReplay.id} startTime={startTime} />}
            </div>
          </div>

          {firstReplay.aiSummary && (
            <div className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs ${
              firstReplay.aiIsGoal === "true"
                ? "bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800"
                : "bg-muted/60 border border-border"
            }`}>
              {firstReplay.aiIsGoal === "true" ? (
                <span className="text-base leading-none flex-shrink-0">⚽</span>
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-primary/60 flex-shrink-0 mt-0.5" />
              )}
              <p className={`leading-snug ${
                firstReplay.aiIsGoal === "true"
                  ? "text-green-800 dark:text-green-300 font-medium"
                  : "text-muted-foreground"
              }`}>
                {firstReplay.aiSummary}
              </p>
            </div>
          )}
        </div>

        {!locked && <ReplayClassification replayId={firstReplay.id} />}
      </div>
    </div>
    );
  }

  return (
    <div className="relative">
      {isMostClassified && <GoldenArc />}
      <div
        data-testid={`card-replay-group-${firstReplay.id}`}
        className={`rounded-2xl bg-card overflow-hidden transition-shadow ${
          isMostClassified
            ? "border-2 border-yellow-400 shadow-[0_0_22px_rgba(250,204,21,0.35)] hover:shadow-[0_0_30px_rgba(250,204,21,0.5)]"
            : "border border-border shadow-sm hover:shadow-md"
        }`}
      >
      {isMostClassified && (
        <div className="flex items-center justify-center gap-2 bg-gradient-to-r from-yellow-600 via-amber-400 to-yellow-600 py-1.5 px-3">
          <Trophy className="w-3.5 h-3.5 text-yellow-900" />
          <span className="text-xs font-bold text-yellow-900 tracking-wide">Mais votado pela comunidade</span>
          <Trophy className="w-3.5 h-3.5 text-yellow-900" />
        </div>
      )}
      {!locked && activeReplay && activeReplay.id !== firstReplay.id ? (
        <InlineMiniPlayer
          replay={activeReplay}
          onClose={() => onPlay(activeReplay)}
          onExpand={() => onExpand(activeReplay)}
        />
      ) : !locked && activeReplay?.id === firstReplay.id ? (
        <InlineMiniPlayer
          replay={firstReplay}
          onClose={() => onPlay(firstReplay)}
          onExpand={() => onExpand(firstReplay)}
        />
      ) : (
        <div
          className="relative aspect-video cursor-pointer group"
          onClick={(e) => { e.stopPropagation(); locked ? onLocked?.() : onPlay(firstReplay); }}
        >
          <Thumbnail replay={firstReplay} className="w-full h-full" />
          {locked ? (
            <LockOverlay />
          ) : (
            <>
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-14 h-14 rounded-full bg-white/90 group-hover:bg-white flex items-center justify-center shadow-lg transition-all group-hover:scale-105">
                  <Play className="w-6 h-6 text-primary fill-primary ml-1" />
                </div>
              </div>
            </>
          )}
          <div className="absolute top-3 left-3 flex items-center gap-2">
            <Badge className="bg-black/60 text-white border-0 backdrop-blur-sm text-xs font-medium">
              {format(startTime, "dd/MM", { locale: ptBR })}
            </Badge>
            <Badge className="bg-primary/90 text-white border-0 backdrop-blur-sm text-xs font-medium flex items-center gap-1">
              <Layers className="w-3 h-3" />
              {cameraCount} ângulos
            </Badge>
          </div>
          {firstReplay.aiIsGoal === "true" && (
            <div className="absolute top-3 right-3">
              <span className="text-2xl drop-shadow-lg" title="GOL!">⚽</span>
            </div>
          )}
          {!locked && (
            <div className="absolute bottom-3 left-4 right-4">
              <div className="flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-white/80" />
                <span className="text-white font-semibold text-base drop-shadow">{formatUTCTime(startTime)}</span>
                <span className="text-white/70 text-sm capitalize drop-shadow">
                  · {format(startTime, "EEEE", { locale: ptBR })}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="px-4 py-3 space-y-3">
        {firstReplay.aiSummary && (
          <div className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs ${
            firstReplay.aiIsGoal === "true"
              ? "bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800"
              : "bg-muted/60 border border-border"
          }`}>
            {firstReplay.aiIsGoal === "true" ? (
              <span className="text-base leading-none flex-shrink-0">⚽</span>
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-primary/60 flex-shrink-0 mt-0.5" />
            )}
            <p className={`leading-snug ${
              firstReplay.aiIsGoal === "true"
                ? "text-green-800 dark:text-green-300 font-medium"
                : "text-muted-foreground"
            }`}>
              {firstReplay.aiSummary}
            </p>
          </div>
        )}

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-foreground">
              {locked ? (
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Lock className="w-3.5 h-3.5" />
                  {cameraCount} ângulo{cameraCount !== 1 ? "s" : ""} disponíve{cameraCount !== 1 ? "is" : "l"}
                </span>
              ) : "Escolha o ângulo da câmera"}
            </span>
            {!locked && activeReplay && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 gap-1 text-xs text-primary px-2"
                onClick={() => onExpand(activeReplay)}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                Expandir
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {!locked && <SaveReplayButton replayId={firstReplay.id} />}
            {!locked && <DownloadReplayButton replayId={firstReplay.id} startTime={startTime} />}
            {!locked && isMostClassified && <DownloadGoldButton replayId={firstReplay.id} startTime={startTime} />}
            <Button
              size="sm"
              variant={locked ? "outline" : "secondary"}
              className={`h-8 gap-1.5 text-xs font-semibold ${locked ? "border-orange-300 text-orange-600 dark:border-orange-700 dark:text-orange-400" : ""}`}
              onClick={handleWatchSequence}
            >
              {locked ? (
                <><Lock className="w-3.5 h-3.5" />Liberar acesso</>
              ) : (
                <><ListVideo className="w-3.5 h-3.5" />Ver em sequência</>
              )}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {replays.map((replay, index) => {
            const isActive = !locked && activeReplayId === replay.id;
            return (
              <div
                key={replay.id}
                className={`relative rounded-xl overflow-hidden cursor-pointer group/cam border transition-colors ${
                  isActive
                    ? "border-primary ring-1 ring-primary"
                    : "border-border hover:border-primary/60"
                }`}
                onClick={() => locked ? onLocked?.() : onPlay(replay)}
                data-testid={`card-camera-${replay.id}`}
              >
                <div className="aspect-video">
                  {replay.thumbnailUrl ? (
                    <img
                      src={replay.thumbnailUrl}
                      alt={`Câmera ${index + 1}`}
                      className="w-full h-full object-cover group-hover/cam:scale-105 transition-transform duration-200"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
                      <Video className="w-5 h-5 text-primary/40" />
                    </div>
                  )}
                </div>
                {locked ? (
                  <LockOverlay small />
                ) : (
                  <div className={`absolute inset-0 flex items-center justify-center transition-all ${
                    isActive ? "bg-primary/20 opacity-100" : "bg-black/20 group-hover/cam:bg-black/40 opacity-0 group-hover/cam:opacity-100"
                  }`}>
                    <div className="w-9 h-9 rounded-full bg-white/90 flex items-center justify-center shadow">
                      {isActive
                        ? <Pause className="w-4 h-4 text-primary fill-primary" />
                        : <Play className="w-4 h-4 text-primary fill-primary ml-0.5" />
                      }
                    </div>
                  </div>
                )}
                <div className="absolute bottom-0 left-0 right-0 px-2 py-1.5 bg-gradient-to-t from-black/70 to-transparent">
                  <p className="text-[11px] font-medium text-white truncate">
                    {replay.camera?.name || `Câmera ${index + 1}`}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {!locked && <ReplayClassification replayId={firstReplay.id} />}
      </div>
    </div>
  );
}
