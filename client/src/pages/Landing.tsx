import { Play, Video, Bookmark, MapPin, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import logoImage from "@assets/f4ece420-8371-4197-89c8-20e8201a856d_1768552927415.jpg";

export default function Landing() {
  return (
    <div className="min-h-screen bg-white">
      <div className="relative overflow-hidden">
        <div className="relative max-w-lg mx-auto px-6 py-16 md:py-24">
          <div className="text-center space-y-6">
            <div className="mb-4">
              <img 
                src={logoImage} 
                alt="MeuApito Logo" 
                className="w-40 h-40 mx-auto object-contain"
              />
            </div>

            <p className="text-lg text-muted-foreground max-w-md mx-auto">
              Reviva seus melhores momentos. Assista replays de jogos gravados
              nas quadras esportivas.
            </p>

            <div className="pt-4 space-y-3">
              <Link href="/login">
                <Button
                  size="lg"
                  className="w-full sm:w-auto px-8 rounded-xl"
                  data-testid="button-login"
                >
                  <Play className="w-5 h-5 mr-2" />
                  Entrar
                </Button>
              </Link>

              <div className="flex items-center gap-4 justify-center">
                <div className="h-px bg-border flex-1 max-w-16" />
                <span className="text-xs text-muted-foreground">ou</span>
                <div className="h-px bg-border flex-1 max-w-16" />
              </div>

              <Link href="/register">
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full sm:w-auto px-8 rounded-xl"
                  data-testid="button-register"
                >
                  <UserPlus className="w-5 h-5 mr-2" />
                  Criar Conta
                </Button>
              </Link>
            </div>
          </div>

          <div className="mt-16 grid gap-6">
            <FeatureCard
              icon={MapPin}
              title="Quadras com Câmeras"
              description="Acesse replays de diversas quadras esportivas equipadas com câmeras de alta qualidade."
            />
            <FeatureCard
              icon={Video}
              title="Replays Organizados"
              description="Encontre facilmente seus jogos filtrando por data e horário."
            />
            <FeatureCard
              icon={Bookmark}
              title="Salve seus Favoritos"
              description="Guarde os melhores momentos no seu perfil para assistir quando quiser."
            />
          </div>

          <div className="mt-16 text-center">
            <p className="text-sm text-muted-foreground">
              Ao entrar, você concorda com nossos termos de uso.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

interface FeatureCardProps {
  icon: React.ElementType;
  title: string;
  description: string;
}

function FeatureCard({ icon: Icon, title, description }: FeatureCardProps) {
  return (
    <div className="flex items-start gap-4 p-4 rounded-xl bg-card border border-card-border">
      <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
        <Icon className="w-5 h-5 text-primary" />
      </div>
      <div>
        <h3 className="font-medium text-foreground mb-1">{title}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}
