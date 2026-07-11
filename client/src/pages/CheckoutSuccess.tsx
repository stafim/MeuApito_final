import { useEffect, useState } from "react";
import { useLocation, Link } from "wouter";
import { CheckCircle, Loader2, XCircle, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getAuthToken } from "@/lib/queryClient";

interface RedirectInfo {
  replayId: string | null;
  courtId: string | null;
  gameTime: string | null;
  selectedDate: string | null;
}

export default function CheckoutSuccess() {
  const [, setLocation] = useLocation();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("");
  const [redirectInfo, setRedirectInfo] = useState<RedirectInfo | null>(null);
  const [countdown, setCountdown] = useState(5);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);

    // --- Mercado Pago return params ---
    const paymentId = urlParams.get("payment_id");
    const collectionStatus = urlParams.get("collection_status") || urlParams.get("status");
    const preferenceId = urlParams.get("preference_id");

    if (paymentId) {
      // MP flow
      if (collectionStatus && collectionStatus !== "approved") {
        setStatus("error");
        setMessage(`Pagamento não aprovado (status: ${collectionStatus}). Tente novamente.`);
        return;
      }

      async function verifyMpPayment() {
        try {
          const token = getAuthToken();
          const params = new URLSearchParams({ payment_id: paymentId! });
          if (preferenceId) params.set("preference_id", preferenceId);

          const res = await fetch(`/api/verify-payment-mp?${params}`, {
            credentials: "include",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });

          if (!res.ok) throw new Error("Falha ao verificar pagamento");
          const data = await res.json();

          if (data.success) {
            setStatus("success");
            setMessage(data.message);
            if (data.redirectInfo) setRedirectInfo(data.redirectInfo);
          } else {
            setStatus("error");
            setMessage(data.message || "Pagamento não confirmado.");
          }
        } catch {
          setStatus("error");
          setMessage("Erro ao verificar pagamento. Tente novamente.");
        }
      }

      verifyMpPayment();
      return;
    }

    // --- Stripe return params ---
    const sessionId = urlParams.get("session_id");

    if (!sessionId) {
      setStatus("error");
      setMessage("Sessão de pagamento não encontrada.");
      return;
    }

    async function verifyStripePayment() {
      try {
        const token = getAuthToken();
        const res = await fetch(`/api/verify-payment/${sessionId}`, {
          credentials: "include",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });

        if (!res.ok) throw new Error("Failed to verify payment");
        const data = await res.json();

        if (data.success) {
          setStatus("success");
          setMessage(data.message);
          if (data.redirectInfo) setRedirectInfo(data.redirectInfo);
        } else {
          setStatus("error");
          setMessage(data.message || "Pagamento não confirmado.");
        }
      } catch {
        setStatus("error");
        setMessage("Erro ao verificar pagamento. Tente novamente.");
      }
    }

    verifyStripePayment();
  }, []);

  useEffect(() => {
    if (status === "success" && redirectInfo?.replayId) {
      const timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            setLocation(`/replay/${redirectInfo.replayId}`);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [status, redirectInfo, setLocation]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-card border border-border rounded-xl p-8 text-center">
        {status === "loading" && (
          <>
            <Loader2 className="w-16 h-16 text-primary mx-auto mb-4 animate-spin" />
            <h1 className="text-2xl font-bold text-foreground mb-2">Verificando pagamento...</h1>
            <p className="text-muted-foreground">Aguarde enquanto confirmamos seu pagamento.</p>
          </>
        )}

        {status === "success" && (
          <>
            <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-foreground mb-2">Pagamento Confirmado!</h1>
            <p className="text-muted-foreground mb-6">{message}</p>

            {redirectInfo?.replayId ? (
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Redirecionando em{" "}
                  <span className="font-bold text-primary">{countdown}</span> segundos...
                </p>
                <Button onClick={() => setLocation(`/replay/${redirectInfo.replayId}`)} className="w-full">
                  <Play className="w-4 h-4 mr-2" />
                  Assistir Replay Agora
                </Button>
              </div>
            ) : (
              <Link href="/">
                <Button className="w-full">Ver Replays</Button>
              </Link>
            )}
          </>
        )}

        {status === "error" && (
          <>
            <XCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-foreground mb-2">Erro no Pagamento</h1>
            <p className="text-muted-foreground mb-6">{message}</p>
            <Link href="/">
              <Button variant="outline" className="w-full">Voltar para Início</Button>
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
