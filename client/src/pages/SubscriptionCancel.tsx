import { Link } from "wouter";
import { XCircle, Home } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function SubscriptionCancel() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-card border border-card-border rounded-xl p-8 text-center">
        <XCircle className="w-16 h-16 text-orange-500 mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-foreground mb-2">
          Assinatura Cancelada
        </h1>
        <p className="text-muted-foreground mb-6">
          O processo de assinatura foi cancelado. Nenhuma cobrança foi realizada.
        </p>
        <Link href="/">
          <Button className="w-full">
            <Home className="w-4 h-4 mr-2" />
            Voltar para Início
          </Button>
        </Link>
      </div>
    </div>
  );
}
