import { Link } from "wouter";
import { XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function CheckoutCancel() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-card border border-card-border rounded-xl p-8 text-center">
        <XCircle className="w-16 h-16 text-orange-500 mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-foreground mb-2">
          Pagamento Cancelado
        </h1>
        <p className="text-muted-foreground mb-6">
          O pagamento foi cancelado. Você pode tentar novamente quando quiser.
        </p>
        <Link href="/">
          <Button variant="outline" className="w-full">
            Voltar para Início
          </Button>
        </Link>
      </div>
    </div>
  );
}
