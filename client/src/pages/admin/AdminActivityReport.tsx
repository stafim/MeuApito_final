import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Activity, Filter, RefreshCw, User, LogIn, LogOut, Play, Bookmark, Scissors, Sparkles, CreditCard, Key, UserCircle } from "lucide-react";
import { AdminLayout } from "@/components/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { queryClient, getAuthToken } from "@/lib/queryClient";

interface ActivityLog {
  id: string;
  userId: string;
  activityType: string;
  entityType?: string;
  entityId?: string;
  description?: string;
  occurredAt: string;
  user?: {
    firstName: string | null;
    lastName: string | null;
    email: string;
  };
}

const ACTIVITY_TYPES = [
  { value: "all", label: "Todas as atividades" },
  { value: "login", label: "Login" },
  { value: "logout", label: "Logout" },
  { value: "replay_view", label: "Visualização de replay" },
  { value: "replay_save", label: "Salvar replay" },
  { value: "replay_unsave", label: "Remover replay" },
  { value: "video_edit", label: "Edição de vídeo" },
  { value: "highlight_create", label: "Criação de highlight" },
  { value: "plan_purchase", label: "Compra de plano" },
  { value: "plan_grant", label: "Plano concedido" },
  { value: "subscription_create", label: "Criação de assinatura" },
  { value: "subscription_cancel", label: "Cancelamento de assinatura" },
  { value: "password_change", label: "Alteração de senha" },
  { value: "profile_update", label: "Atualização de perfil" },
];

const activityTypeLabels: Record<string, string> = {
  login: "Login",
  logout: "Logout",
  replay_view: "Visualizou replay",
  replay_save: "Salvou replay",
  replay_unsave: "Removeu replay",
  video_edit: "Editou vídeo",
  highlight_create: "Criou highlight",
  plan_purchase: "Comprou plano",
  plan_grant: "Plano concedido",
  subscription_create: "Criou assinatura",
  subscription_cancel: "Cancelou assinatura",
  password_change: "Alterou senha",
  profile_update: "Atualizou perfil",
};

const activityIcons: Record<string, typeof Activity> = {
  login: LogIn,
  logout: LogOut,
  replay_view: Play,
  replay_save: Bookmark,
  replay_unsave: Bookmark,
  video_edit: Scissors,
  highlight_create: Sparkles,
  plan_purchase: CreditCard,
  plan_grant: CreditCard,
  subscription_create: CreditCard,
  subscription_cancel: CreditCard,
  password_change: Key,
  profile_update: UserCircle,
};

const activityColors: Record<string, string> = {
  login: "bg-green-500/10 text-green-600 dark:text-green-400",
  logout: "bg-gray-500/10 text-gray-600 dark:text-gray-400",
  replay_view: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  replay_save: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
  replay_unsave: "bg-orange-500/10 text-orange-600 dark:text-orange-400",
  video_edit: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
  highlight_create: "bg-yellow-500/10 text-yellow-600 dark:text-yellow-400",
  plan_purchase: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  plan_grant: "bg-teal-500/10 text-teal-600 dark:text-teal-400",
  subscription_create: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
  subscription_cancel: "bg-red-500/10 text-red-600 dark:text-red-400",
  password_change: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  profile_update: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
};

export default function AdminActivityReport() {
  const [selectedType, setSelectedType] = useState("all");
  const [limit, setLimit] = useState(50);

  const { data: activities = [], isLoading, refetch } = useQuery<ActivityLog[]>({
    queryKey: ["/api/admin/activity-report", selectedType, limit],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: limit.toString() });
      if (selectedType !== "all") {
        params.set("type", selectedType);
      }
      const token = getAuthToken();
      const res = await fetch(`/api/admin/activity-report?${params}`, {
        credentials: "include",
        headers: token ? { "Authorization": `Bearer ${token}` } : {},
      });
      const data = await res.json();
      // Ensure we always return an array
      return Array.isArray(data) ? data : (data?.activities || []);
    },
  });

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/admin/activity-report"] });
    refetch();
  };

  const getActivityIcon = (type: string) => {
    const Icon = activityIcons[type] || Activity;
    return Icon;
  };

  return (
    <AdminLayout>
      <div className="p-4 md:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold" data-testid="text-page-title">Relatório de Atividades</h1>
            <p className="text-muted-foreground">
              Acompanhe todas as ações dos usuários na plataforma
            </p>
          </div>
          <Button
            variant="outline"
            onClick={handleRefresh}
            disabled={isLoading}
            data-testid="button-refresh"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <CardTitle className="flex items-center gap-2">
                <Filter className="w-5 h-5" />
                Filtros
              </CardTitle>
              <div className="flex flex-wrap gap-2">
                <Select value={selectedType} onValueChange={setSelectedType}>
                  <SelectTrigger className="w-[200px]" data-testid="select-activity-type">
                    <SelectValue placeholder="Tipo de atividade" />
                  </SelectTrigger>
                  <SelectContent>
                    {ACTIVITY_TYPES.map((type) => (
                      <SelectItem key={type.value} value={type.value}>
                        {type.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={limit.toString()} onValueChange={(v) => setLimit(parseInt(v))}>
                  <SelectTrigger className="w-[120px]" data-testid="select-limit">
                    <SelectValue placeholder="Limite" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="25">25 itens</SelectItem>
                    <SelectItem value="50">50 itens</SelectItem>
                    <SelectItem value="100">100 itens</SelectItem>
                    <SelectItem value="200">200 itens</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="w-5 h-5" />
              Atividades Recentes ({activities.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="text-center py-12 text-muted-foreground">
                <RefreshCw className="w-8 h-8 mx-auto mb-4 animate-spin" />
                <p>Carregando atividades...</p>
              </div>
            ) : activities.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Activity className="w-12 h-12 mx-auto mb-4 opacity-50" />
                <p>Nenhuma atividade encontrada</p>
                <p className="text-sm mt-1">
                  As atividades dos usuários aparecerão aqui
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {activities.map((activity) => {
                  const Icon = getActivityIcon(activity.activityType);
                  const colorClass = activityColors[activity.activityType] || "bg-muted text-muted-foreground";
                  
                  return (
                    <div
                      key={activity.id}
                      className="flex items-start gap-4 p-4 rounded-lg border bg-card hover:bg-muted/50 transition-colors"
                      data-testid={`activity-item-${activity.id}`}
                    >
                      <div className={`p-2 rounded-lg ${colorClass}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <Badge variant="outline" className="font-medium">
                            {activityTypeLabels[activity.activityType] || activity.activityType}
                          </Badge>
                          {activity.user && (
                            <span className="text-sm text-muted-foreground flex items-center gap-1">
                              <User className="w-3 h-3" />
                              {activity.user.firstName} {activity.user.lastName}
                              <span className="text-xs">({activity.user.email})</span>
                            </span>
                          )}
                        </div>
                        {activity.description && (
                          <p className="text-sm text-muted-foreground mb-1">
                            {activity.description}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          {format(new Date(activity.occurredAt), "dd 'de' MMMM 'de' yyyy 'às' HH:mm:ss", { locale: ptBR })}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
