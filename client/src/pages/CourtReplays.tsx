import { useState, useMemo, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRoute, Link, useSearch } from "wouter";

const CLASSIFICATION_FILTERS = [
  { key: "all",          label: "Todos",        emoji: "🎬" },
  { key: "gol",          label: "GOL",          emoji: "⚽" },
  { key: "golaco",       label: "Golaço",       emoji: "🌟" },
  { key: "defesaca",     label: "Defesaça !",   emoji: "🧤" },
  { key: "boa_jogada",   label: "Boa jogada",   emoji: "⭐" },
  { key: "bizarro",      label: "Bizarro",      emoji: "😂" },
  { key: "jogada_forte", label: "Jogada forte", emoji: "💪" },
] as const;
type ClassificationFilter = typeof CLASSIFICATION_FILTERS[number]["key"];
import {
  ArrowLeft,
  MapPin,
  Clock,
  Play,
  Search,
  LayoutGrid,
  Download,
  Loader2,
  Calendar as CalendarIcon,
  Lock,
  Zap,
  Trophy,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { GroupedReplayCard } from "@/components/GroupedReplayCard";
import { VideoTimeline } from "@/components/VideoTimeline";
import { ReplaysListSkeleton } from "@/components/SkeletonLoaders";
import { TimePickerModal } from "@/components/TimePickerModal";
import { ThemeToggle } from "@/components/ThemeToggle";
import { BottomNav } from "@/components/BottomNav";
import { useAuth } from "@/hooks/useAuth";
import { SlotAccessDialog, CodeRevealDialog } from "@/components/SlotAccessDialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { CourtWithFields, Replay, ReplayWithDetails } from "@shared/schema";
import { getAuthToken } from "@/lib/queryClient";

const fieldTypeLabels: Record<string, string> = {
  futebol: "Futebol",
  volei: "Vôlei",
  basquete: "Basquete",
  squash: "Squash",
  padel: "Padel",
  beach_tennis: "Beach Tennis",
  tenis: "Tênis",
  futsal: "Futsal",
  outro: "Outro",
};

const fieldTypeEmojis: Record<string, string> = {
  futebol: "⚽",
  volei: "🏐",
  basquete: "🏀",
  squash: "🎾",
  padel: "🎾",
  beach_tennis: "🏖️",
  tenis: "🎾",
  futsal: "⚽",
  outro: "🏟️",
};

export default function CourtReplays() {
  const [, params] = useRoute("/courts/:id");
  const courtId = params?.id;
  const searchString = useSearch();
  const urlParams = new URLSearchParams(searchString);
  const { user, isAuthenticated } = useAuth();

  const isAdmin = user?.userType === "admin";

  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(() => {
    return urlParams.get("fieldId") || null;
  });
  const [gameDate, setGameDate] = useState<string>(() => {
    return urlParams.get("date") || new Date().toISOString().split('T')[0];
  });
  const [gameTime, setGameTime] = useState<string>(() => {
    return urlParams.get("time") || "";
  });
  const [hasSearched, setHasSearched] = useState(() => {
    return !!(urlParams.get("date") && urlParams.get("time"));
  });
  const [showTimeline, setShowTimeline] = useState(false);
  const [timelineStartIndex, setTimelineStartIndex] = useState(0);
  const [isCompiling, setIsCompiling] = useState(false);
  const [inlineReplayId, setInlineReplayId] = useState<string | null>(null);
  const [classificationFilter, setClassificationFilter] = useState<ClassificationFilter>("all");

  // Slot access state
  const [slotGranted, setSlotGranted] = useState(false);
  const [showAccessDialog, setShowAccessDialog] = useState(false);
  const [showCodeReveal, setShowCodeReveal] = useState(false);
  const [revealCode, setRevealCode] = useState("");
  const verifiedRef = useRef(false);

  const filterParams = useMemo(() => {
    if (!gameDate || !gameTime || !selectedFieldId) return "";
    return `date=${gameDate}&time=${gameTime}&fieldId=${selectedFieldId}`;
  }, [gameDate, gameTime, selectedFieldId]);

  const { data: court, isLoading: isLoadingCourt } = useQuery<CourtWithFields>({
    queryKey: ["/api/courts", courtId],
    enabled: !!courtId,
  });

  useEffect(() => {
    if (court && court.fields && court.fields.length > 0 && !selectedFieldId) {
      const urlFieldId = urlParams.get("fieldId");
      if (urlFieldId && court.fields.some(f => f.id === urlFieldId)) {
        setSelectedFieldId(urlFieldId);
      } else {
        setSelectedFieldId(court.fields[0].id);
      }
    }
  }, [court, selectedFieldId]);

  // Verify slot purchase after redirect (Stripe or MP)
  useEffect(() => {
    if (!isAuthenticated || verifiedRef.current) return;
    const slotSession = urlParams.get("slot_session");
    const slotPaymentId = urlParams.get("slot_payment_id");
    if (!slotSession && !slotPaymentId) return;
    verifiedRef.current = true;

    const verify = async () => {
      const token = getAuthToken();
      const qp = slotSession
        ? `session_id=${slotSession}`
        : `payment_id=${slotPaymentId}&gateway=mp`;
      const res = await fetch(`/api/slot-access/verify-purchase?${qp}`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setRevealCode(data.code);
        setSlotGranted(true);
        setShowCodeReveal(true);
      }
    };
    verify();
  }, [isAuthenticated]);

  const searchEnabled = !!courtId && !!gameDate && !!gameTime && hasSearched;

  const { data: availableHoursData } = useQuery<{ hours: number[] }>({
    queryKey: ["/api/courts", courtId, "available-hours", gameDate, selectedFieldId],
    queryFn: async () => {
      const params = new URLSearchParams({
        date: gameDate,
        fieldId: selectedFieldId!,
      });
      const token = getAuthToken();
      const res = await fetch(`/api/courts/${courtId}/available-hours?${params}`, {
        credentials: "include",
        headers: token ? { "Authorization": `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Failed to fetch available hours");
      return res.json();
    },
    enabled: !!courtId && !!gameDate && !!selectedFieldId,
  });

  const { data: allReplays, isLoading: isLoadingReplays } = useQuery<Replay[]>({
    queryKey: ["/api/courts", courtId, "replays", gameDate, gameTime, selectedFieldId],
    queryFn: async () => {
      const startISO = `${gameDate}T${gameTime}:00.000Z`;
      const startDateTime = new Date(startISO);
      const endDateTime = new Date(startDateTime.getTime() + 70 * 60 * 1000);

      const params = new URLSearchParams({
        start: startISO,
        end: endDateTime.toISOString(),
      });
      const token = getAuthToken();
      const res = await fetch(`/api/courts/${courtId}/replays?${params}`, {
        credentials: "include",
        headers: token ? { "Authorization": `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Failed to fetch replays");
      return res.json();
    },
    enabled: searchEnabled,
  });

  const filteredReplays = useMemo(() => {
    if (!allReplays || !selectedFieldId) return [];
    return allReplays.filter((replay) => replay.fieldId === selectedFieldId);
  }, [allReplays, selectedFieldId]);

  const groupedReplays = useMemo(() => {
    if (!filteredReplays || filteredReplays.length === 0) return [];

    const groups: Record<string, typeof filteredReplays> = {};

    filteredReplays.forEach((replay) => {
      const date = new Date(replay.startTime);
      const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}-${date.getHours()}-${date.getMinutes()}`;
      if (!groups[key]) {
        groups[key] = [];
      }
      groups[key].push(replay);
    });

    return Object.entries(groups)
      .sort(([, a], [, b]) => new Date(b[0].startTime).getTime() - new Date(a[0].startTime).getTime())
      .map(([, replays]) => replays);
  }, [filteredReplays]);

  // Fetch classification counts for all replays in the current list
  const allReplayIds = useMemo(
    () => filteredReplays.map((r) => r.id),
    [filteredReplays]
  );

  const { data: batchClassifications } = useQuery<{
    counts: Record<string, Record<string, number>>;
    userClassifications: Record<string, string>;
  }>({
    queryKey: ["/api/replays/classifications/batch", allReplayIds],
    queryFn: async () => {
      if (allReplayIds.length === 0) return { counts: {}, userClassifications: {} };
      const token = getAuthToken();
      const res = await fetch("/api/replays/classifications/batch", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ replayIds: allReplayIds }),
      });
      if (!res.ok) return { counts: {}, userClassifications: {} };
      return res.json();
    },
    enabled: allReplayIds.length > 0,
  });

  // Apply classification filter to grouped replays (based on community votes)
  const filteredGroupedReplays = useMemo(() => {
    const counts = batchClassifications?.counts ?? {};

    let list = groupedReplays;
    if (classificationFilter !== "all" && batchClassifications) {
      list = groupedReplays.filter((group) =>
        group.some((r) => (counts[r.id]?.[classificationFilter] ?? 0) > 0)
      );
    }

    // When a specific classification is active, rank by that type's votes;
    // otherwise rank by total votes across all types — always within the
    // filtered period (batchClassifications only covers filteredReplays).
    const groupVotesForRanking = (group: typeof list[0]) =>
      group.reduce((sum, r) => {
        const c = counts[r.id] ?? {};
        if (classificationFilter !== "all") {
          return sum + (Number(c[classificationFilter]) || 0);
        }
        return sum + Object.values(c).reduce((s, v) => s + (Number(v) || 0), 0);
      }, 0);

    // Group by hour, sort each hour's groups by relevant votes desc, merge hours most-recent first
    const byHour = new Map<number, typeof list>();
    list.forEach(group => {
      const hour = new Date(group[0].startTime).getUTCHours();
      if (!byHour.has(hour)) byHour.set(hour, []);
      byHour.get(hour)!.push(group);
    });
    const sortedHourKeys = [...byHour.keys()].sort((a, b) => b - a);
    return sortedHourKeys.flatMap(hour =>
      [...byHour.get(hour)!].sort((a, b) => groupVotesForRanking(b) - groupVotesForRanking(a))
    );
  }, [groupedReplays, classificationFilter, batchClassifications]);

  // Per-hour top group: first entry of each hour in filteredGroupedReplays (already sorted by votes).
  // Uses the same classification-aware vote count so the badge always reflects
  // the active filter and only votes from the current filtered period.
  const topByHour = useMemo(() => {
    const counts = batchClassifications?.counts ?? {};
    const gVotes = (group: typeof filteredGroupedReplays[0]) =>
      group.reduce((sum, r) => {
        const c = counts[r.id] ?? {};
        if (classificationFilter !== "all") {
          return sum + (Number(c[classificationFilter]) || 0);
        }
        return sum + Object.values(c).reduce((s, v) => s + (Number(v) || 0), 0);
      }, 0);
    const map = new Map<number, string>();
    filteredGroupedReplays.forEach(group => {
      const hour = new Date(group[0].startTime).getUTCHours();
      if (!map.has(hour) && gVotes(group) > 0) {
        map.set(hour, group[0].id);
      }
    });
    return map;
  }, [filteredGroupedReplays, batchClassifications, classificationFilter]);

  const { data: accessCheck } = useQuery<{ hasAccess: boolean; freeMode?: boolean }>({
    queryKey: ["/api/check-access", gameDate, courtId],
    queryFn: async () => {
      const token = getAuthToken();
      const params = courtId ? `?courtId=${courtId}` : "";
      const res = await fetch(`/api/check-access/${gameDate}${params}`, {
        credentials: "include",
        headers: token ? { "Authorization": `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        if (res.status === 401) return { hasAccess: false };
        throw new Error("Failed to check access");
      }
      return res.json();
    },
    enabled: !!gameDate && isAuthenticated && !isAdmin && hasSearched,
  });

  const isFree = court?.isFreeMode === "true";
  const hasAccess = isAdmin || (accessCheck?.hasAccess ?? false);

  // Slot-level access check
  const slotHour = gameTime ? parseInt(gameTime.split(":")[0], 10) : -1;
  const { data: slotCheck } = useQuery<{ hasAccess: boolean; code: string | null }>({
    queryKey: ["/api/slot-access/check", courtId, selectedFieldId, gameDate, slotHour],
    queryFn: async () => {
      const token = getAuthToken();
      const qp = new URLSearchParams({
        courtId: courtId!,
        fieldId: selectedFieldId || "",
        date: gameDate,
        hour: String(slotHour),
      });
      const res = await fetch(`/api/slot-access/check?${qp}`, {
        credentials: "include",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) return { hasAccess: false, code: null };
      return res.json();
    },
    enabled: !isFree && !isAdmin && isAuthenticated && hasSearched && slotHour >= 0 && !!courtId,
  });

  // Sync slot check result into state
  useEffect(() => {
    if (slotCheck?.hasAccess && !slotGranted) {
      setSlotGranted(true);
    }
  }, [slotCheck]);

  const canWatch = isAdmin || isFree || hasAccess || slotGranted;

  const selectedField = court?.fields?.find(f => f.id === selectedFieldId);

  const replaysWithDetails = useMemo((): ReplayWithDetails[] => {
    if (!filteredReplays || !court) return [];
    return filteredReplays.map((replay) => ({
      ...replay,
      court: {
        id: court.id,
        name: court.name,
        location: court.location ?? null,
        address: (court as any).address ?? null,
        phone: (court as any).phone ?? null,
        responsible: (court as any).responsible ?? null,
        cameraId: null,
        thumbnailUrl: court.thumbnailUrl ?? null,
        isFreeMode: court.isFreeMode ?? null,
        slotPriceCents: (court as any).slotPriceCents ?? null,
        createdAt: court.createdAt ?? null,
      },
      field: selectedField ? {
        id: selectedField.id,
        courtId: selectedField.courtId,
        name: selectedField.name,
        type: selectedField.type,
        createdAt: selectedField.createdAt ?? null,
      } : undefined,
    }));
  }, [filteredReplays, court, selectedField]);

  const openTimeline = (index: number) => {
    console.log('[DEBUG] openTimeline called, index:', index, new Error().stack?.split('\n')[2]);
    setTimelineStartIndex(index);
    setShowTimeline(true);
  };

  const handleSearch = () => {
    if (gameDate && gameTime) {
      setHasSearched(true);
    }
  };

  // Access gate: intercepts play/expand/sequence when court is not accessible
  const guardedPlay = (action: () => void) => {
    if (!canWatch) {
      setShowAccessDialog(true);
    } else {
      action();
    }
  };

  const formatTimeRange = () => {
    if (!gameTime) return "";
    const startDateTime = new Date(`${gameDate}T${gameTime}:00`);
    const endDateTime = new Date(startDateTime.getTime() + 70 * 60 * 1000);

    const startHour = startDateTime.getHours().toString().padStart(2, '0');
    const startMin = startDateTime.getMinutes().toString().padStart(2, '0');
    const endHour = endDateTime.getHours().toString().padStart(2, '0');
    const endMin = endDateTime.getMinutes().toString().padStart(2, '0');

    return `${startHour}:${startMin} às ${endHour}:${endMin}`;
  };

  const handleDownloadCompile = async () => {
    if (!filteredReplays || filteredReplays.length === 0) return;

    setIsCompiling(true);
    try {
      const replayIds = filteredReplays.map(r => r.id).join(',');
      const fileName = `replays-${gameDate}-${gameTime.replace(':', '')}.mp4`;

      const token = getAuthToken();
      const res = await fetch(`/api/compile-replays?replayIds=${replayIds}`, {
        credentials: "include",
        headers: token ? { "Authorization": `Bearer ${token}` } : {},
      });

      if (!res.ok) {
        throw new Error("Erro ao compilar vídeos");
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error("Erro ao compilar vídeos:", error);
    } finally {
      setIsCompiling(false);
    }
  };

  const useFieldChips = (court?.fields?.length ?? 0) > 0 && (court?.fields?.length ?? 0) <= 6;
  const formattedDate = gameDate
    ? format(new Date(`${gameDate}T00:00:00`), "EEE, dd 'de' MMM", { locale: ptBR })
    : "Selecionar data";

  const slotPriceCents = (court as any)?.slotPriceCents ?? 0;

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Link href="/">
                <Button size="icon" variant="ghost" data-testid="button-back">
                  <ArrowLeft className="w-5 h-5" />
                </Button>
              </Link>
              <div className="min-w-0">
                <h1 className="text-lg font-bold text-foreground truncate">
                  {isLoadingCourt ? "Carregando..." : court?.name}
                </h1>
                {court?.location && (
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span className="text-xs truncate">{court.location}</span>
                  </div>
                )}
              </div>
            </div>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        {/* Hero Banner */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary via-primary to-primary/70 p-6 text-primary-foreground shadow-xl">
          <div className="absolute -right-8 -top-8 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="absolute -bottom-12 -left-6 h-48 w-48 rounded-full bg-white/5 blur-3xl" />
          <div className="relative flex items-start gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm ring-1 ring-white/20">
              <Trophy className="h-7 w-7" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium uppercase tracking-wider opacity-80">
                Reviva o seu jogo
              </p>
              <h2 className="mt-1 text-xl font-bold leading-tight sm:text-2xl">
                Encontre seus replays
              </h2>
              <p className="mt-1.5 text-sm opacity-90">
                Selecione campo, data e horário para ver os 70 minutos de gravação do seu jogo.
              </p>
            </div>
          </div>
          <div className="relative mt-4 flex flex-wrap gap-2">
            {isFree && (
              <Badge
                variant="secondary"
                className="bg-emerald-500/90 text-white border-0 hover:bg-emerald-500"
                data-testid="badge-free-mode"
              >
                <Zap className="mr-1 h-3 w-3" />
                Acesso gratuito nesta quadra
              </Badge>
            )}
            {!isFree && !isAdmin && (
              <Badge
                variant="secondary"
                className="bg-orange-500/90 text-white border-0"
                data-testid="badge-paid-mode"
              >
                <Lock className="mr-1 h-3 w-3" />
                {slotPriceCents > 0
                  ? `Acesso pago · ${(slotPriceCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} por horário`
                  : "Acesso pago"}
              </Badge>
            )}
          </div>
        </div>

        {/* Search Card */}
        <Card className="overflow-hidden border-border/60 shadow-md">
          <CardContent className="space-y-6 p-5 sm:p-6">
            {/* Step 1 — Field */}
            {court && court.fields && court.fields.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    1
                  </span>
                  <Label className="text-sm font-semibold">Escolha o campo</Label>
                </div>

                {useFieldChips ? (
                  <div className="flex flex-wrap gap-2">
                    {court.fields.map((field) => {
                      const active = selectedFieldId === field.id;
                      const emoji = fieldTypeEmojis[field.type] || "🏟️";
                      return (
                        <button
                          key={field.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          aria-label={`Selecionar ${field.name}, ${fieldTypeLabels[field.type] || field.type}`}
                          onClick={() => {
                            setSelectedFieldId(field.id);
                            setHasSearched(false);
                            setSlotGranted(false);
                          }}
                          data-testid={`chip-field-${field.id}`}
                          className={cn(
                            "group flex items-center gap-2 rounded-xl border-2 px-3 py-2.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                            active
                              ? "border-primary bg-primary/5 shadow-sm"
                              : "border-border bg-card hover:border-primary/40 hover:bg-accent/50"
                          )}
                        >
                          <span aria-hidden="true" className="text-xl leading-none">{emoji}</span>
                          <div className="flex flex-col">
                            <span
                              className={cn(
                                "text-sm font-semibold leading-tight",
                                active ? "text-primary" : "text-foreground"
                              )}
                            >
                              {field.name}
                            </span>
                            <span className="text-[11px] leading-tight text-muted-foreground">
                              {fieldTypeLabels[field.type] || field.type}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <Select
                    value={selectedFieldId || ""}
                    onValueChange={(value) => {
                      setSelectedFieldId(value);
                      setHasSearched(false);
                      setSlotGranted(false);
                    }}
                  >
                    <SelectTrigger className="h-12" data-testid="select-field">
                      <SelectValue placeholder="Selecione um campo" />
                    </SelectTrigger>
                    <SelectContent>
                      {court.fields.map((field) => (
                        <SelectItem key={field.id} value={field.id}>
                          <div className="flex items-center gap-2">
                            <span>{fieldTypeEmojis[field.type] || "🏟️"}</span>
                            <span>{field.name}</span>
                            <span className="text-xs text-muted-foreground">
                              · {fieldTypeLabels[field.type] || field.type}
                            </span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}

            {/* Step 2 — Date & Time */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                  2
                </span>
                <Label className="text-sm font-semibold">Data e horário do jogo</Label>
              </div>

              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "h-12 w-full justify-start text-left font-normal",
                      !gameDate && "text-muted-foreground"
                    )}
                    data-testid="button-date"
                  >
                    <CalendarIcon className="mr-2 h-4 w-4 text-primary" />
                    <span className="capitalize">{formattedDate}</span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={gameDate ? new Date(`${gameDate}T00:00:00`) : undefined}
                    onSelect={(date) => {
                      if (date) {
                        const yyyy = date.getFullYear();
                        const mm = String(date.getMonth() + 1).padStart(2, "0");
                        const dd = String(date.getDate()).padStart(2, "0");
                        setGameDate(`${yyyy}-${mm}-${dd}`);
                        setHasSearched(false);
                        setGameTime("");
                        setSlotGranted(false);
                      }
                    }}
                    locale={ptBR}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>

              {availableHoursData?.hours && availableHoursData.hours.length > 0 && (
                <div className="space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-3">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-primary" />
                    <span className="text-sm font-semibold text-foreground">
                      Horários com replay disponível
                    </span>
                    <span className="ml-auto rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
                      {availableHoursData.hours.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {availableHoursData.hours.map((h) => {
                      const hh = String(h).padStart(2, "0");
                      const isPicked = gameTime.startsWith(hh + ":");
                      return (
                        <button
                          key={h}
                          type="button"
                          aria-pressed={isPicked}
                          aria-label={`Definir início para ${hh}:00`}
                          onClick={() => {
                            setGameTime(`${hh}:00`);
                            setHasSearched(true);
                            setSlotGranted(false);
                          }}
                          data-testid={`chip-hour-${h}`}
                          className={cn(
                            "flex flex-col items-center justify-center rounded-lg border py-2.5 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1",
                            isPicked
                              ? "border-primary bg-primary text-primary-foreground shadow-md scale-105"
                              : "border-border bg-card text-foreground hover:border-primary hover:bg-primary/10 hover:text-primary"
                          )}
                        >
                          <span>{hh}:00</span>
                          {!isFree && !isAdmin && (
                            <Lock className="h-2.5 w-2.5 mt-0.5 opacity-50" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Custom time — shown when a non-:00 time is active */}
                  {gameTime && !gameTime.endsWith(":00") && (
                    <div className="flex items-center gap-2 pt-1">
                      <span className="text-xs text-muted-foreground">Horário personalizado:</span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-primary bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                        <Clock className="h-3 w-3" />
                        {gameTime}
                        <button
                          type="button"
                          aria-label="Remover horário personalizado"
                          onClick={() => { setGameTime(""); setHasSearched(false); }}
                          className="ml-0.5 opacity-60 hover:opacity-100"
                        >
                          ×
                        </button>
                      </span>
                    </div>
                  )}

                  {/* Link to pick a custom time */}
                  <div className="flex justify-end pt-1">
                    <TimePickerModal
                      value={gameTime && !gameTime.endsWith(":00") ? gameTime : ""}
                      onChange={(t) => {
                        setGameTime(t);
                        setHasSearched(true);
                        setSlotGranted(false);
                      }}
                      placeholder="Outro horário"
                      availableHours={availableHoursData.hours}
                      compact
                    />
                  </div>
                </div>
              )}

              {availableHoursData?.hours && availableHoursData.hours.length === 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
                  <Search className="h-4 w-4 shrink-0" />
                  <span>Nenhum replay disponível para esta data.</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Replays list */}
        {hasSearched && (
          <>
            {isLoadingReplays ? (
              <ReplaysListSkeleton count={3} />
            ) : groupedReplays && groupedReplays.length > 0 ? (
              <div className="space-y-4">
                {/* Classification filter bar */}
                <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-hide">
                  {CLASSIFICATION_FILTERS.map((f) => {
                    const active = classificationFilter === f.key;
                    return (
                      <button
                        key={f.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setClassificationFilter(f.key)}
                        data-testid={`filter-classification-${f.key}`}
                        className={cn(
                          "flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                          active
                            ? "border-primary bg-primary text-primary-foreground shadow-md"
                            : "border-border bg-card text-foreground hover:border-primary/50 hover:bg-primary/5"
                        )}
                      >
                        <span aria-hidden="true">{f.emoji}</span>
                        <span>{f.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Play className="w-4 h-4 text-primary" />
                    <span>
                      Replays de <strong className="text-foreground">{formatTimeRange()}</strong>
                    </span>
                    <span className="text-xs">
                      ({filteredGroupedReplays.length} lance{filteredGroupedReplays.length !== 1 ? "s" : ""}, {filteredReplays.length} vídeo{filteredReplays.length !== 1 ? "s" : ""})
                    </span>
                  </div>

                  {/* Access indicator */}
                  {!isFree && !isAdmin && (
                    <Badge
                      variant={canWatch ? "default" : "secondary"}
                      className={cn(
                        "text-xs",
                        canWatch
                          ? "bg-green-500 text-white"
                          : "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 cursor-pointer"
                      )}
                      onClick={() => !canWatch && setShowAccessDialog(true)}
                      data-testid="badge-slot-access"
                    >
                      {canWatch ? (
                        "✓ Acesso liberado"
                      ) : (
                        <>
                          <Lock className="h-3 w-3 mr-1" />
                          Inserir código ou pagar
                        </>
                      )}
                    </Badge>
                  )}
                </div>

                {/* Action buttons */}
                {filteredReplays.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <Button
                      size="default"
                      onClick={() => guardedPlay(() => openTimeline(0))}
                      className="flex items-center gap-2 bg-gradient-to-r from-primary to-primary/80 hover:from-primary/90 hover:to-primary/70 text-primary-foreground shadow-lg"
                    >
                      <LayoutGrid className="w-5 h-5" />
                      <span className="font-semibold">Ver em sequência</span>
                    </Button>
                    <Button
                      size="default"
                      onClick={() => guardedPlay(handleDownloadCompile)}
                      disabled={isCompiling}
                      variant="secondary"
                      className="flex items-center gap-2"
                      data-testid="button-compile-download"
                    >
                      {isCompiling ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                      {isCompiling ? "Compilando..." : "Baixar compilado"}
                    </Button>
                  </div>
                )}

                {/* Replay cards — always visible; locked state shows thumbnail + cadeado */}
                {filteredGroupedReplays.length > 0 ? (
                  <div className="space-y-6">
                    {filteredGroupedReplays.map((replays) => {
                      const hour = new Date(replays[0].startTime).getUTCHours();
                      const isMostClassified = topByHour.get(hour) === replays[0].id;
                      return (
                        <GroupedReplayCard
                          key={replays[0]?.id}
                          replays={replays as ReplayWithDetails[]}
                          activeReplayId={inlineReplayId}
                          locked={!canWatch}
                          isMostClassified={isMostClassified}
                          onLocked={() => setShowAccessDialog(true)}
                          onPlay={(replay) => {
                            console.log('[DEBUG] onPlay called, id:', replay.id);
                            setInlineReplayId((prev) => (prev === replay.id ? null : replay.id));
                          }}
                          onExpand={(replay) => {
                            setInlineReplayId(null);
                            const startIdx = replaysWithDetails.findIndex(r => r.id === replay.id);
                            openTimeline(startIdx >= 0 ? startIdx : 0);
                          }}
                          onWatchSequence={(groupReplays) => {
                            setInlineReplayId(null);
                            const startIdx = replaysWithDetails.findIndex(r => r.id === groupReplays[0]?.id);
                            openTimeline(startIdx >= 0 ? startIdx : 0);
                          }}
                        />
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-10 text-center">
                    <span className="text-4xl mb-3">
                      {CLASSIFICATION_FILTERS.find(f => f.key === classificationFilter)?.emoji ?? "🎬"}
                    </span>
                    <p className="text-muted-foreground font-medium">Nenhum lance com essa classificação</p>
                    <p className="text-sm text-muted-foreground/70 mt-1">
                      Nenhum vídeo foi marcado como{" "}
                      <strong>{CLASSIFICATION_FILTERS.find(f => f.key === classificationFilter)?.label}</strong> ainda.
                    </p>
                    <button
                      onClick={() => setClassificationFilter("all")}
                      className="mt-4 text-sm text-primary underline underline-offset-2 hover:opacity-80"
                    >
                      Ver todos os lances
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Card className="border-dashed">
                <CardContent className="py-12 text-center">
                  <Clock className="w-12 h-12 text-muted-foreground/50 mx-auto mb-3" />
                  <p className="text-muted-foreground font-medium">
                    Nenhum replay encontrado
                  </p>
                  <p className="text-sm text-muted-foreground/70 mt-1">
                    Não há replays disponíveis para o horário selecionado ({formatTimeRange()})
                  </p>
                </CardContent>
              </Card>
            )}
          </>
        )}

        {!hasSearched && (
          <Card className="border-dashed">
            <CardContent className="py-12 text-center">
              <Clock className="w-12 h-12 text-muted-foreground/50 mx-auto mb-3" />
              <p className="text-muted-foreground font-medium">
                Informe o horário do seu jogo
              </p>
              <p className="text-sm text-muted-foreground/70 mt-1">
                Selecione a data e o horário de início para buscar os replays
              </p>
            </CardContent>
          </Card>
        )}
      </main>

      <BottomNav />

      {showTimeline && replaysWithDetails.length > 0 && (
        <VideoTimeline
          replays={replaysWithDetails}
          initialIndex={timelineStartIndex}
          onClose={() => setShowTimeline(false)}
          hasAccess={canWatch}
          gameDate={gameDate}
        />
      )}

      {/* Slot access dialog */}
      {courtId && slotHour >= 0 && (
        <SlotAccessDialog
          open={showAccessDialog}
          onClose={() => setShowAccessDialog(false)}
          onGranted={() => {
            setSlotGranted(true);
            setShowAccessDialog(false);
          }}
          courtId={courtId}
          fieldId={selectedFieldId}
          date={gameDate}
          hour={slotHour}
          gameTime={gameTime}
          courtName={court?.name || ""}
          slotPriceCents={slotPriceCents}
        />
      )}

      {/* Code reveal after purchase */}
      {revealCode && (
        <CodeRevealDialog
          open={showCodeReveal}
          onClose={() => setShowCodeReveal(false)}
          code={revealCode}
          courtName={court?.name || ""}
          date={gameDate}
          hour={slotHour >= 0 ? slotHour : 0}
        />
      )}
    </div>
  );
}
