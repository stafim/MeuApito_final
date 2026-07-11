import { useEffect, useState } from "react";
import { useLocation, Link } from "wouter";
import { CheckCircle, Loader2, XCircle, RefreshCw, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getAuthToken } from "@/lib/queryClient";

export default function SubscriptionSuccess() {
  const [, setLocation] = useLocation();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("");
  const [countdown, setCountdown] = useState(5);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const sessionId = urlParams.get("session_id");

    if (!sessionId) {
      setStatus("error");
      setMessage("Sessão de assinatura não encontrada.");
      return;
    }

    async function verifySubscription() {
      try {
        const token = getAuthToken();
        const res = await fetch(`/api/verify-subscription/${sessionId}`, {
          credentials: "include",
          headers: token ? { "Authorization": `Bearer ${token}` } : {},
        });

        if (!res.ok) {
          throw new Error("Failed to verify subscription");
        }

        const data = await res.json();

        if (data.success) {
          setStatus("success");
          setMessage(data.message);
        } else {
          setStatus("error");
          setMessage(data.message || "Assinatura não confirmada.");
        }
      } catch (error) {
        setStatus("error");
        setMessage("Erro ao verificar assinatura. Tente novamente.");
      }
    }

    verifySubscription();
  }, []);

  useEffect(() => {
    if (status === "success") {
      const timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            setLocation("/");
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

      return () => clearInterval(timer);
    }
  }, [status, setLocation]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-card border border-card-border rounded-xl p-8 text-center">
        {status === "loading" && (
          <>
            <Loader2 className="w-16 h-16 text-primary mx-auto mb-4 animate-spin" />
            <h1 className="text-2xl font-bold text-foreground mb-2">
              Verificando assinatura...
            </h1>
            <p className="text-muted-foreground">
              Aguarde enquanto confirmamos sua assinatura.
            </p>
          </>
        )}

        {status === "success" && (
          <>
            <div className="relative mx-auto mb-4 w-16 h-16">
              <CheckCircle className="w-16 h-16 text-green-500" />
              <RefreshCw className="w-6 h-6 text-primary absolute -bottom-1 -right-1 bg-background rounded-full p-1" />
            </div>
            <h1 className="text-2xl font-bold text-foreground mb-2">
              Assinatura Ativada!
            </h1>
            <p className="text-muted-foreground mb-6">{message}</p>
            
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Redirecionando para a página inicial em <span className="font-bold text-primary">{countdown}</span> segundos...
              </p>
              <Link href="/">
                <Button className="w-full">
                  <Home className="w-4 h-4 mr-2" />
                  Ir para Início
                </Button>
              </Link>
            </div>
          </>
        )}

        {status === "error" && (
          <>
            <XCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-foreground mb-2">
              Erro na Assinatura
            </h1>
            <p className="text-muted-foreground mb-6">{message}</p>
            <Link href="/">
              <Button variant="outline" className="w-full">
                Voltar para Início
              </Button>
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
