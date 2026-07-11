import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CourtCard } from "@/components/CourtCard";
import { CourtsGridSkeleton } from "@/components/SkeletonLoaders";
import { ThemeToggle } from "@/components/ThemeToggle";
import { BottomNav } from "@/components/BottomNav";
import { useAuth } from "@/hooks/useAuth";
import type { Court } from "@shared/schema";
import { LogOut, Settings, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Link } from "wouter";
import { apiRequest, getAuthToken } from "@/lib/queryClient";

export default function Home() {
  const { user, isAdmin } = useAuth();
  const queryClient = useQueryClient();

  const handleLogout = async () => {
    try {
      await apiRequest("POST", "/api/auth/logout", {});
      queryClient.clear();
      window.location.href = "/";
    } catch (error) {
      console.error("Logout error:", error);
      window.location.href = "/";
    }
  };

  const { data: favoriteCourts, isLoading } = useQuery<Court[]>({
    queryKey: ["saved-courts-details"],
    queryFn: async () => {
      const token = getAuthToken();
      const res = await fetch("/api/saved-courts/details", {
        credentials: "include",
        headers: token ? { "Authorization": `Bearer ${token}` } : {},
      });
      if (!res.ok) return [];
      return res.json();
    },
  });

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/logo-meuapito-oficial.png" alt="MeuApito" className="h-9 w-auto" />
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {isAdmin && (
              <Link href="/admin">
                <Button
                  variant="ghost"
                  size="icon"
                  data-testid="button-admin-panel"
                >
                  <Settings className="w-5 h-5" />
                </Button>
              </Link>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="rounded-full"
                  data-testid="button-user-menu"
                >
                  <Avatar className="w-8 h-8">
                    <AvatarImage
                      src={user?.profileImageUrl || undefined}
                      alt={user?.firstName || "User"}
                    />
                    <AvatarFallback className="bg-primary/10 text-primary text-sm">
                      {user?.firstName?.[0] || user?.email?.[0] || "U"}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={handleLogout}
                  data-testid="button-logout"
                >
                  <LogOut className="w-4 h-4 mr-2" />
                  Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="mb-6">
          <h2 className="text-2xl font-bold text-foreground mb-1">
            Olá, {user?.firstName || "Atleta"}!
          </h2>
          <p className="text-muted-foreground">
            Veja suas quadras favoritas e acesse os replays.
          </p>
        </div>

        <section>
          <div className="flex items-center gap-2 mb-4">
            <Star className="w-5 h-5 text-yellow-500 fill-yellow-500" />
            <h3 className="text-lg font-semibold text-foreground">
              Minhas Quadras Favoritas
            </h3>
          </div>

          {isLoading ? (
            <CourtsGridSkeleton count={6} />
          ) : favoriteCourts && favoriteCourts.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {favoriteCourts.map((court) => (
                <CourtCard key={court.id} court={court} />
              ))}
            </div>
          ) : (
            <div className="text-center py-12 px-4">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-yellow-500/10 flex items-center justify-center">
                <Star className="w-8 h-8 text-yellow-500" />
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-2">
                Nenhuma quadra favorita
              </h3>
              <p className="text-muted-foreground mb-4 max-w-sm mx-auto">
                Vá para a aba "Quadras" e clique na estrela para adicionar quadras aos seus favoritos.
              </p>
              <Link href="/courts">
                <Button variant="default">
                  Ver Quadras Disponíveis
                </Button>
              </Link>
            </div>
          )}
        </section>
      </main>

      <BottomNav />
    </div>
  );
}
