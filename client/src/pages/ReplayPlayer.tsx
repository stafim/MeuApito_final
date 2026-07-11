import { useState, useMemo, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useRoute, Link, useLocation, useSearch } from "wouter";
import { ArrowLeft, Bookmark, BookmarkCheck, Share2, MapPin, Calendar, Clock, Lock, ShoppingCart, SkipForward, Video, Instagram, Link2, Copy, RefreshCw, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VideoPlayer } from "@/components/VideoPlayer";
import { VideoPlayerSkeleton } from "@/components/SkeletonLoaders";
import { ThemeToggle } from "@/components/ThemeToggle";
import { BottomNav } from "@/components/BottomNav";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { apiRequest, queryClient, getAuthToken } from "@/lib/queryClient";
import { isUnauthorizedError } from "@/lib/authUtils";
import type { ReplayWithDetails, SavedReplay, Plan } from "@shared/schema";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { formatUTCTime } from "@/lib/timeUtils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

export default function ReplayPlayer() {
  const [, params] = useRoute("/replay/:id");
  const replayId = params?.id;
  const searchString = useSearch();
  const { toast } = useToast();
  const { isAuthenticated, user } = useAuth();
  const [, setLocation] = useLocation();
  const [showPurchaseDialog, setShowPurchaseDialog] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [currentPlaylistIndex, setCurrentPlaylistIndex] = useState(0);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountCents: number; finalCents: number; discountType: string; discountValue: number } | null>(null);

  const isAdmin = user?.userType === "admin";

  const urlParams = useMemo(() => new URLSearchParams(searchString), [searchString]);
  
  const playlistIds = useMemo(() => {
    const playlist = urlParams.get("playlist");
    if (playlist) {
      return playlist.split(",");
    }
    return replayId ? [replayId] : [];
  }, [urlParams, replayId]);

  const currentReplayId = playlistIds[currentPlaylistIndex] || replayId;
  const isPlaylist = playlistIds.length > 1;

  const { data: replay, isLoading: isLoadingReplay } = useQuery<ReplayWithDetails>({
    queryKey: ["/api/replays", currentReplayId],
    enabled: !!currentReplayId,
  });

  const handleVideoEnded = useCallback(() => {
    if (isPlaylist && currentPlaylistIndex < playlistIds.length - 1) {
      setCurrentPlaylistIndex(currentPlaylistIndex + 1);
    }
  }, [isPlaylist, currentPlaylistIndex, playlistIds.length]);

  const handleNextVideo = () => {
    if (currentPlaylistIndex < playlistIds.length - 1) {
      setCurrentPlaylistIndex(currentPlaylistIndex + 1);
    }
  };

  const { data: accessCheck, isLoading: isLoadingAccess } = useQuery<{ hasAccess: boolean; date: string; freeMode?: boolean }>({
    queryKey: ["/api/check-access", replay?.startTime ? new Date(replay.startTime).toISOString().split('T')[0] : "", replay?.courtId],
    queryFn: async () => {
      if (!replay) return { hasAccess: false, date: "" };
      const dateStr = new Date(replay.startTime).toISOString().split('T')[0];
      const token = getAuthToken();
      const courtParam = replay.courtId ? `?courtId=${replay.courtId}` : "";
      const res = await fetch(`/api/check-access/${dateStr}${courtParam}`, {
        credentials: "include",
        headers: token ? { "Authorization": `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        if (res.status === 401) return { hasAccess: false, date: dateStr };
        throw new Error("Failed to check access");
      }
      return res.json();
    },
    enabled: !!replay && isAuthenticated && !isAdmin,
  });

  const { data: plans } = useQuery<Plan[]>({
    queryKey: ["/api/plans"],
  });

  const hasAccess = isAdmin || (accessCheck?.hasAccess ?? false);

  const backUrl = useMemo(() => {
    if (!replay) return "/";
    const filterDate = urlParams.get("date");
    const filterTime = urlParams.get("time");
    const filterFieldId = urlParams.get("fieldId");
    
    if (filterDate && filterTime) {
      const params = new URLSearchParams();
      params.set("date", filterDate);
      params.set("time", filterTime);
      if (filterFieldId) params.set("fieldId", filterFieldId);
      return `/courts/${replay.courtId}?${params.toString()}`;
    }
    return `/courts/${replay.courtId}`;
  }, [replay, urlParams]);

  const { data: savedReplays } = useQuery<SavedReplay[]>({
    queryKey: ["/api/saved-replays"],
    enabled: isAuthenticated,
  });

  const isSaved = savedReplays?.some((sr) => sr.replayId === currentReplayId);

  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  const validateCouponMutation = useMutation({
    mutationFn: async ({ code, planId }: { code: string; planId: string }) => {
      const selectedPlan = plans?.find(p => p.id === planId);
      const planCostCents = selectedPlan ? Math.round(Number(selectedPlan.cost) * 100) : 0;
      const token = getAuthToken();
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { "Authorization": `Bearer ${token}` } : {}) },
        credentials: "include",
        body: JSON.stringify({ code, courtId: replay?.courtId, planCostCents }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Cupom inválido");
      }
      return res.json();
    },
    onSuccess: (data) => {
      setAppliedCoupon({ code: couponInput.toUpperCase(), discountCents: data.discountCents, finalCents: data.finalCents, discountType: data.coupon.discountType, discountValue: data.coupon.discountValue });
      toast({ title: "Cupom aplicado!", description: `Desconto de ${data.coupon.discountType === "percentage" ? data.coupon.discountValue + "%" : "R$ " + (data.discountCents / 100).toFixed(2).replace(".", ",")} aplicado.` });
    },
    onError: (error: Error) => {
      setAppliedCoupon(null);
      toast({ title: "Cupom inválido", description: error.message, variant: "destructive" });
    },
  });

  const checkoutMutation = useMutation({
    mutationFn: async (data: { planId: string; selectedDate: string; replayId?: string; courtId?: string; fieldId?: string; gameTime?: string; couponCode?: string }) => {
      const token = getAuthToken();
      const res = await fetch("/api/create-checkout-session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {}),
        },
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || "Failed to create checkout session");
      }
      return res.json();
    },
    onSuccess: (data) => {
      if (data.url) {
        window.location.href = data.url;
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Erro",
        description: error.message || "Não foi possível criar a sessão de pagamento",
        variant: "destructive",
      });
    },
  });

  const subscriptionCheckoutMutation = useMutation({
    mutationFn: async (data: { planId: string; courtId?: string; fieldId?: string; couponCode?: string }) => {
      const token = getAuthToken();
      const res = await fetch("/api/create-subscription-checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {}),
        },
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.message || "Failed to create subscription checkout");
      }
      return res.json();
    },
    onSuccess: (data) => {
      if (data.url) {
        window.location.href = data.url;
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/saved-replays", { replayId: currentReplayId });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/saved-replays"] });
      toast({
        title: "Replay salvo",
        description: "O replay foi adicionado aos seus favoritos.",
      });
    },
    onError: (error) => {
      if (isUnauthorizedError(error as Error)) {
        toast({
          title: "Sessão expirada",
          description: "Fazendo login novamente...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      toast({
        title: "Erro",
        description: "Não foi possível salvar o replay.",
        variant: "destructive",
      });
    },
  });

  const unsaveMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("DELETE", `/api/saved-replays/${currentReplayId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/saved-replays"] });
      toast({
        title: "Replay removido",
        description: "O replay foi removido dos seus favoritos.",
      });
    },
    onError: (error) => {
      if (isUnauthorizedError(error as Error)) {
        toast({
          title: "Sessão expirada",
          description: "Fazendo login novamente...",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 500);
        return;
      }
      toast({
        title: "Erro",
        description: "Não foi possível remover o replay.",
        variant: "destructive",
      });
    },
  });

  const handleSaveToggle = () => {
    if (isSaved) {
      unsaveMutation.mutate();
    } else {
      saveMutation.mutate();
    }
  };

  const handleCopyLink = async () => {
    const url = window.location.href;
    await navigator.clipboard.writeText(url);
    toast({
      title: "Link copiado",
      description: "O link foi copiado para a área de transferência.",
    });
  };

  const handleShareInstagram = () => {
    const url = window.location.href;
    const text = encodeURIComponent(`Confira este replay! ${url}`);
    
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    
    if (isMobile) {
      window.location.href = `instagram://`;
      toast({
        title: "Instagram",
        description: "Copie o link e cole no seu Story ou Feed do Instagram.",
      });
      handleCopyLink();
    } else {
      window.open("https://www.instagram.com/", "_blank");
      toast({
        title: "Instagram",
        description: "O link foi copiado. Cole no seu Story ou Feed.",
      });
      handleCopyLink();
    }
  };

  const handleNativeShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Replay - ${replay?.court.name}`,
          text: "Confira este replay!",
          url,
        });
      } catch (err) {
        console.log("Share cancelled");
      }
    } else {
      handleCopyLink();
    }
  };

  const handleDownload = async () => {
    if (!replay || !hasAccess) return;
    
    try {
      toast({
        title: "Preparando download...",
        description: "Aguarde enquanto preparamos o arquivo.",
      });
      
      const downloadGameDate = urlParams.get("date") || "";
      const downloadToken = getAuthToken();
      const response = await fetch(`/api/video/${replay.id}${downloadGameDate ? `?gameDate=${downloadGameDate}` : ""}`, {
        credentials: "include",
        headers: downloadToken ? { "Authorization": `Bearer ${downloadToken}` } : {},
      });
      
      if (!response.ok) {
        throw new Error("Failed to download video");
      }
      
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      
      const courtName = replay.court.name.replace(/[^a-zA-Z0-9]/g, "_");
      const dateStr = format(new Date(replay.startTime), "yyyy-MM-dd_HH-mm");
      link.download = `replay_${courtName}_${dateStr}.mp4`;
      
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      
      toast({
        title: "Download iniciado",
        description: "O arquivo está sendo baixado.",
      });
    } catch (error) {
      console.error("Download error:", error);
      toast({
        title: "Erro no download",
        description: "Não foi possível baixar o vídeo. Tente novamente.",
        variant: "destructive",
      });
    }
  };

  const handlePurchasePlan = () => {
    if (!selectedPlanId || !replay) return;
    
    const selectedPlan = plans?.find(p => p.id === selectedPlanId);
    if (!selectedPlan) return;

    const couponCode = appliedCoupon?.code;
    
    if (selectedPlan.isRecurring === "true") {
      subscriptionCheckoutMutation.mutate({ 
        planId: selectedPlanId, 
        courtId: replay.courtId,
        fieldId: replay.fieldId || undefined,
        couponCode,
      });
    } else {
      const startDate = new Date(replay.startTime);
      const dateStr = startDate.toISOString().split('T')[0];
      const timeStr = `${startDate.getHours().toString().padStart(2, '0')}:${startDate.getMinutes().toString().padStart(2, '0')}`;
      checkoutMutation.mutate({ 
        planId: selectedPlanId, 
        selectedDate: dateStr,
        replayId: replay.id,
        courtId: replay.courtId,
        fieldId: replay.fieldId || undefined,
        gameTime: timeStr,
        couponCode,
      });
    }
  };

  if (isLoadingReplay || (isAuthenticated && !isAdmin && isLoadingAccess)) {
    return (
      <div className="min-h-screen bg-background pb-20">
        <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border">
          <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
            <Link href="/">
              <Button size="icon" variant="ghost">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <ThemeToggle />
          </div>
        </header>
        <main className="max-w-4xl mx-auto px-4 py-6">
          <VideoPlayerSkeleton />
        </main>
        <BottomNav />
      </div>
    );
  }

  if (!replay) {
    return (
      <div className="min-h-screen bg-background pb-20 flex items-center justify-center">
        <p className="text-muted-foreground">Replay não encontrado</p>
      </div>
    );
  }

  const startTime = new Date(replay.startTime);
  const endTime = new Date(replay.endTime);
  const gameDate = urlParams.get("date") || "";
  const authToken = getAuthToken();
  const videoParams = new URLSearchParams();
  if (gameDate) videoParams.set("gameDate", gameDate);
  if (authToken) videoParams.set("token", authToken);
  const videoSrc = hasAccess && currentReplayId 
    ? `/api/video/${currentReplayId}${videoParams.toString() ? `?${videoParams.toString()}` : ""}` 
    : "";

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href={backUrl}>
              <Button
                size="icon"
                variant="ghost"
                data-testid="button-back"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
            </Link>
            <h1 className="text-lg font-bold text-foreground">Replay</h1>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6">
        {!isAuthenticated ? (
          <div className="relative w-full aspect-video bg-black rounded-xl overflow-hidden flex items-center justify-center">
            <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-primary/5" />
            <div className="relative z-10 text-center p-6">
              <Lock className="w-16 h-16 text-primary/60 mx-auto mb-4" />
              <h3 className="text-xl font-bold text-white mb-2">
                Faça login para assistir
              </h3>
              <p className="text-white/70 mb-6">
                Você precisa estar logado para acessar os replays.
              </p>
              <Button onClick={() => setLocation("/login")}>
                Fazer Login
              </Button>
            </div>
          </div>
        ) : !hasAccess ? (
          <div className="relative w-full aspect-video bg-black rounded-xl overflow-hidden flex items-center justify-center">
            <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-primary/5" />
            <div className="relative z-10 text-center p-6">
              <Lock className="w-16 h-16 text-primary/60 mx-auto mb-4" />
              <h3 className="text-xl font-bold text-white mb-2">
                Acesso Restrito
              </h3>
              <p className="text-white/70 mb-6">
                Você precisa de um plano para assistir aos replays de {format(startTime, "d 'de' MMMM", { locale: ptBR })}.
              </p>
              <Button onClick={() => setShowPurchaseDialog(true)}>
                <ShoppingCart className="w-4 h-4 mr-2" />
                Adquirir Plano
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <VideoPlayer
              src={videoSrc}
              poster={replay.thumbnailUrl || undefined}
              onEnded={handleVideoEnded}
              currentIndex={currentPlaylistIndex}
              totalVideos={playlistIds.length}
              autoPlay={isPlaylist && currentPlaylistIndex > 0}
            />
            {isPlaylist && (
              <div className="flex items-center justify-between p-3 bg-card border border-card-border rounded-lg">
                <div className="flex items-center gap-2">
                  <Video className="w-4 h-4 text-primary" />
                  <span className="text-sm">
                    Câmera {currentPlaylistIndex + 1} de {playlistIds.length}
                  </span>
                </div>
                {currentPlaylistIndex < playlistIds.length - 1 && (
                  <Button size="sm" variant="outline" onClick={handleNextVideo}>
                    <SkipForward className="w-4 h-4 mr-1.5" />
                    Próxima Câmera
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        <div className="mt-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <Link href={backUrl}>
                <h2 className="text-xl font-bold text-foreground hover:text-primary transition-colors cursor-pointer">
                  {replay.court.name}
                </h2>
              </Link>
              {replay.court.location && (
                <div className="flex items-center gap-1 mt-1 text-muted-foreground">
                  <MapPin className="w-4 h-4" />
                  <span className="text-sm">{replay.court.location}</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isAuthenticated && (
                <Button
                  variant={isSaved ? "default" : "outline"}
                  size="sm"
                  onClick={handleSaveToggle}
                  disabled={saveMutation.isPending || unsaveMutation.isPending}
                  data-testid="button-save-replay"
                >
                  {isSaved ? (
                    <BookmarkCheck className="w-4 h-4 mr-1.5" />
                  ) : (
                    <Bookmark className="w-4 h-4 mr-1.5" />
                  )}
                  {isSaved ? "Salvo" : "Salvar"}
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    data-testid="button-share-replay"
                  >
                    <Share2 className="w-4 h-4 mr-1.5" />
                    Compartilhar
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem onClick={handleShareInstagram}>
                    <Instagram className="w-4 h-4 mr-2" />
                    Compartilhar no Instagram
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleNativeShare}>
                    <Share2 className="w-4 h-4 mr-2" />
                    Mais opções...
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleCopyLink}>
                    <Copy className="w-4 h-4 mr-2" />
                    Copiar link
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              {hasAccess && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownload}
                  data-testid="button-download-replay"
                >
                  <Download className="w-4 h-4 mr-1.5" />
                  Baixar
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-4 h-4" />
              <span>
                {format(startTime, "d 'de' MMMM 'de' yyyy", { locale: ptBR })}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock className="w-4 h-4" />
              <span>
                {formatUTCTime(startTime)} - {formatUTCTime(endTime)}
              </span>
            </div>
          </div>
        </div>
      </main>

      <Dialog open={showPurchaseDialog} onOpenChange={(open) => { setShowPurchaseDialog(open); if (!open) { setCouponInput(""); setAppliedCoupon(null); } }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Adquirir Plano</DialogTitle>
            <DialogDescription>
              Escolha um plano para ter acesso aos replays de {replay && format(new Date(replay.startTime), "d 'de' MMMM", { locale: ptBR })}.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-3 py-4">
            {plans && plans.length > 0 ? (
              plans.map((plan) => {
                const isSubscription = plan.isRecurring === "true";
                const intervalLabel = plan.recurringInterval === "month" ? "/mês" : 
                  plan.recurringInterval === "year" ? "/ano" : 
                  plan.recurringInterval === "week" ? "/semana" : 
                  plan.recurringInterval === "day" ? "/dia" : "";
                const originalCost = Number(plan.cost);
                const isSelected = selectedPlanId === plan.id;
                const finalCost = isSelected && appliedCoupon ? appliedCoupon.finalCents / 100 : originalCost;
                const hasDiscount = isSelected && appliedCoupon && appliedCoupon.discountCents > 0;
                
                return (
                  <div
                    key={plan.id}
                    className={`p-4 rounded-lg border-2 cursor-pointer transition-all ${
                      isSelected
                        ? "border-primary bg-primary/5"
                        : "border-border hover:border-primary/50"
                    }`}
                    onClick={() => { setSelectedPlanId(plan.id); setAppliedCoupon(null); setCouponInput(""); }}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold">{plan.name}</h4>
                          {isSubscription && (
                            <span className="inline-flex items-center gap-1 text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                              <RefreshCw className="w-3 h-3" />
                              Assinatura
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {isSubscription 
                            ? "Acesso ilimitado aos replays" 
                            : `${plan.usageDays} dia${Number(plan.usageDays) > 1 ? "s" : ""} de acesso`
                          }
                        </p>
                      </div>
                      <div className="text-right">
                        {hasDiscount && (
                          <p className="text-sm line-through text-muted-foreground">
                            R$ {originalCost.toFixed(2).replace(".", ",")}
                          </p>
                        )}
                        <p className={`text-xl font-bold ${hasDiscount ? "text-green-600 dark:text-green-400" : "text-primary"}`}>
                          R$ {finalCost.toFixed(2).replace(".", ",")}
                          {isSubscription && <span className="text-sm font-normal">{intervalLabel}</span>}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-center text-muted-foreground py-4">
                Nenhum plano disponível no momento.
              </p>
            )}

            {/* Coupon field — only shown when a plan is selected */}
            {selectedPlanId && (
              <div className="pt-2 border-t border-border">
                <p className="text-sm font-medium text-foreground mb-2">Cupom de desconto</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={e => { setCouponInput(e.target.value.toUpperCase()); setAppliedCoupon(null); }}
                    placeholder="Digite o código"
                    className="flex-1 px-3 py-2 rounded-md border border-input bg-background text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-ring"
                    data-testid="input-coupon-code"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!couponInput.trim() || validateCouponMutation.isPending}
                    onClick={() => { if (couponInput.trim() && selectedPlanId) validateCouponMutation.mutate({ code: couponInput.trim(), planId: selectedPlanId }); }}
                    data-testid="button-apply-coupon"
                  >
                    {validateCouponMutation.isPending ? "..." : "Aplicar"}
                  </Button>
                </div>
                {appliedCoupon && (
                  <p className="text-xs text-green-600 dark:text-green-400 mt-1">
                    ✓ Cupom <strong>{appliedCoupon.code}</strong> aplicado — desconto de R$ {(appliedCoupon.discountCents / 100).toFixed(2).replace(".", ",")}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => { setShowPurchaseDialog(false); setCouponInput(""); setAppliedCoupon(null); }}>
              Cancelar
            </Button>
            <Button
              onClick={handlePurchasePlan}
              disabled={!selectedPlanId || checkoutMutation.isPending || subscriptionCheckoutMutation.isPending}
            >
              {checkoutMutation.isPending || subscriptionCheckoutMutation.isPending ? "Processando..." : "Ir para Pagamento"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <BottomNav />
    </div>
  );
}
