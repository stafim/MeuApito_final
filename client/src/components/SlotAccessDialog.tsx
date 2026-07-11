import { useState, useRef } from "react";
import { Lock, Key, Copy, Check, Loader2, ShieldCheck, Tag } from "lucide-react";
import { SiMercadopago } from "react-icons/si";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { getAuthToken } from "@/lib/queryClient";

interface SlotAccessDialogProps {
  open: boolean;
  onClose: () => void;
  onGranted: () => void;
  courtId: string;
  fieldId: string | null;
  date: string;
  hour: number;
  /** Full HH:MM time (e.g. "19:30"). When provided, shown in the dialog instead of "HH:00". */
  gameTime?: string;
  courtName: string;
  slotPriceCents: number;
}

function formatPrice(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

type AppliedCoupon = {
  code: string;
  discountType: string;
  discountValue: number;
  discountCents: number;
  finalCents: number;
  slotPriceCents: number;
};

export function SlotAccessDialog({
  open,
  onClose,
  onGranted,
  courtId,
  fieldId,
  date,
  hour,
  gameTime,
  courtName,
  slotPriceCents,
}: SlotAccessDialogProps) {
  const { toast } = useToast();
  const [code, setCode] = useState("");
  const [isValidating, setIsValidating] = useState(false);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [codeSuccess, setCodeSuccess] = useState(false);
  const [activeTab, setActiveTab] = useState<"buy" | "code">("buy");
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);

  // Show full HH:MM if custom minutes, otherwise HH:00
  const formattedHour = gameTime && !gameTime.endsWith(":00") ? gameTime : `${String(hour).padStart(2, "0")}:00`;
  const formattedDate = (() => {
    const [yyyy, mm, dd] = date.split("-");
    return `${dd}/${mm}/${yyyy}`;
  })();

  const handleValidateCode = async () => {
    if (!code.trim()) return;
    setIsValidating(true);
    try {
      const token = getAuthToken();
      const res = await fetch("/api/slot-access/validate-code", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ code: code.toUpperCase().replace(/\s/g, ""), courtId, fieldId, date, hour }),
      });
      const data = await res.json();

      if (!res.ok) {
        toast({ title: "Código inválido", description: data.message, variant: "destructive" });
        return;
      }

      // It's a coupon code
      if (data.type === "coupon") {
        if (data.finalCents === 0) {
          // 100% discount — purchase directly for free
          toast({ title: "Cupom aplicado!", description: `Desconto de 100% — liberando acesso...` });
          await handlePurchase(code.toUpperCase().replace(/\s/g, ""));
        } else {
          // Partial discount — switch to buy tab with coupon info
          setAppliedCoupon({
            code: data.coupon.code,
            discountType: data.coupon.discountType,
            discountValue: data.coupon.discountValue,
            discountCents: data.discountCents,
            finalCents: data.finalCents,
            slotPriceCents: data.slotPriceCents,
          });
          setActiveTab("buy");
          toast({
            title: "Cupom válido!",
            description: `Desconto de ${formatPrice(data.discountCents)} aplicado. Confirme a compra.`,
          });
        }
        return;
      }

      // It's a slot access code
      setCodeSuccess(true);
      toast({ title: "Acesso liberado!", description: "Você agora pode assistir os replays deste horário." });
      setTimeout(() => {
        onGranted();
        onClose();
      }, 1200);
    } catch {
      toast({ title: "Erro", description: "Não foi possível validar o código.", variant: "destructive" });
    } finally {
      setIsValidating(false);
    }
  };

  const handlePurchase = async (couponCode?: string) => {
    setIsPurchasing(true);
    try {
      const token = getAuthToken();
      const body: Record<string, any> = { courtId, fieldId, date, hour };
      // Send full time string so the server can build the correct return URL
      if (gameTime) body.gameTime = gameTime;
      const effectiveCoupon = couponCode ?? (appliedCoupon?.code);
      if (effectiveCoupon) body.couponCode = effectiveCoupon;

      const res = await fetch("/api/slot-access/purchase", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Erro no pagamento", description: data.message, variant: "destructive" });
        return;
      }

      // Free access granted directly (100% coupon)
      if (data.granted) {
        toast({ title: "Acesso liberado!", description: "Cupom aplicado com sucesso. Aproveite os replays!" });
        setTimeout(() => {
          onGranted();
          onClose();
        }, 1200);
        return;
      }

      window.location.href = data.url;
    } catch {
      toast({ title: "Erro", description: "Não foi possível iniciar o pagamento.", variant: "destructive" });
    } finally {
      setIsPurchasing(false);
    }
  };

  const effectivePrice = appliedCoupon ? appliedCoupon.finalCents : slotPriceCents;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-1">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
              <Lock className="h-5 w-5 text-primary" />
            </div>
            <div>
              <DialogTitle className="text-lg">Acesso ao Horário</DialogTitle>
              <DialogDescription className="text-xs mt-0.5">
                {courtName} · {formattedDate} às {formattedHour}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "buy" | "code")} className="mt-2">
          <TabsList className="w-full">
            <TabsTrigger value="buy" className="flex-1 gap-2">
              <SiMercadopago className="h-4 w-4" />
              Comprar acesso
            </TabsTrigger>
            <TabsTrigger value="code" className="flex-1 gap-2">
              <Key className="h-4 w-4" />
              Tenho um código
            </TabsTrigger>
          </TabsList>

          {/* ---- TAB: código ---- */}
          <TabsContent value="code" className="mt-4 space-y-4">
            <p className="text-sm text-muted-foreground">
              Recebeu um código de acesso de um colega, ou tem um cupom de desconto? Insira abaixo.
            </p>
            <div className="space-y-2">
              <Label htmlFor="access-code">Código ou cupom</Label>
              <Input
                id="access-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, ""))}
                placeholder="Ex: ABCD1234 ou STAFIM"
                maxLength={24}
                className="font-mono text-lg tracking-widest uppercase text-center"
                onKeyDown={(e) => e.key === "Enter" && handleValidateCode()}
                disabled={codeSuccess || isPurchasing}
                data-testid="input-access-code"
              />
            </div>
            <Button
              className="w-full"
              onClick={handleValidateCode}
              disabled={!code.trim() || isValidating || codeSuccess || isPurchasing}
              data-testid="button-validate-code"
            >
              {codeSuccess ? (
                <>
                  <Check className="h-4 w-4 mr-2 text-green-400" />
                  Acesso liberado!
                </>
              ) : isValidating || isPurchasing ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {isPurchasing ? "Liberando acesso..." : "Validando..."}
                </>
              ) : (
                <>
                  <Key className="h-4 w-4 mr-2" />
                  Validar código
                </>
              )}
            </Button>
          </TabsContent>

          {/* ---- TAB: comprar ---- */}
          <TabsContent value="buy" className="mt-4 space-y-4">
            {slotPriceCents > 0 ? (
              <>
                <div className="rounded-xl border bg-muted/40 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Horário</span>
                    <span className="font-medium">{formattedHour}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Data</span>
                    <span className="font-medium">{formattedDate}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Quadra</span>
                    <span className="font-medium">{courtName}</span>
                  </div>

                  {appliedCoupon && (
                    <div className="flex items-center justify-between text-green-600 dark:text-green-400">
                      <span className="text-sm flex items-center gap-1">
                        <Tag className="h-3.5 w-3.5" />
                        Cupom <strong>{appliedCoupon.code}</strong>
                      </span>
                      <span className="font-medium">-{formatPrice(appliedCoupon.discountCents)}</span>
                    </div>
                  )}

                  <div className="border-t pt-3 flex items-center justify-between">
                    <span className="font-semibold">Total</span>
                    <div className="text-right">
                      {appliedCoupon && (
                        <p className="text-xs text-muted-foreground line-through">{formatPrice(slotPriceCents)}</p>
                      )}
                      <span className="text-xl font-bold text-primary">{formatPrice(effectivePrice)}</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 p-3 text-xs text-blue-700 dark:text-blue-300 flex gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Após o pagamento, você receberá um <strong>código</strong> para compartilhar com seus colegas. Todos que usarem o código poderão assistir os replays deste horário.
                  </span>
                </div>

                {appliedCoupon && (
                  <button
                    type="button"
                    className="text-xs text-muted-foreground underline w-full text-center"
                    onClick={() => setAppliedCoupon(null)}
                  >
                    Remover cupom {appliedCoupon.code}
                  </button>
                )}

                <Button
                  className="w-full gap-2 bg-[#009ee3] hover:bg-[#0088cc] text-white"
                  onClick={() => handlePurchase()}
                  disabled={isPurchasing}
                  data-testid="button-purchase-slot"
                >
                  {isPurchasing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Redirecionando...
                    </>
                  ) : (
                    <>
                      <SiMercadopago className="h-5 w-5" />
                      Pagar {formatPrice(effectivePrice)} via Mercado Pago
                    </>
                  )}
                </Button>
              </>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <SiMercadopago className="h-10 w-10 mx-auto mb-3 opacity-40" />
                <p className="text-sm">Preço não configurado para esta quadra.</p>
                <p className="text-xs mt-1">Entre em contato com o administrador.</p>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

// ---- Code reveal dialog (shown after purchase) ----
interface CodeRevealDialogProps {
  open: boolean;
  onClose: () => void;
  code: string;
  courtName: string;
  date: string;
  hour: number;
}

export function CodeRevealDialog({ open, onClose, code, courtName, date, hour }: CodeRevealDialogProps) {
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast({ title: "Copiado!", description: "Código copiado para a área de transferência." });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: "Erro", description: "Não foi possível copiar.", variant: "destructive" });
    }
  };

  const formattedDate = (() => {
    const [yyyy, mm, dd] = date.split("-");
    return `${dd}/${mm}/${yyyy}`;
  })();

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm text-center">
        <DialogHeader>
          <div className="flex justify-center mb-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-green-100 dark:bg-green-900/40">
              <ShieldCheck className="h-7 w-7 text-green-600 dark:text-green-400" />
            </div>
          </div>
          <DialogTitle className="text-xl">Acesso liberado!</DialogTitle>
          <DialogDescription>
            Compartilhe este código com seus colegas para que eles também possam assistir os replays de {courtName} · {formattedDate} às {String(hour).padStart(2, "0")}:00
          </DialogDescription>
        </DialogHeader>

        <div className="my-4">
          <div className="rounded-xl border-2 border-primary/30 bg-primary/5 px-6 py-4">
            <p className="text-xs text-muted-foreground mb-1 uppercase tracking-wider font-medium">Seu código de acesso</p>
            <p className="text-3xl font-bold font-mono tracking-[0.2em] text-primary" data-testid="text-access-code">
              {code}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <Button className="w-full" onClick={handleCopy} data-testid="button-copy-code">
            {copied ? (
              <>
                <Check className="h-4 w-4 mr-2" />
                Copiado!
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 mr-2" />
                Copiar código
              </>
            )}
          </Button>
          <Button variant="outline" className="w-full" onClick={onClose}>
            Fechar e assistir replays
          </Button>
        </div>

        <p className="text-xs text-muted-foreground mt-2">
          Guarde este código — você precisará dele se quiser compartilhar com outros jogadores.
        </p>
      </DialogContent>
    </Dialog>
  );
}
