import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Users, Mail, Calendar, Pencil, Trash2, Eye, Gift, ShoppingCart, Activity, CreditCard } from "lucide-react";
import { AdminLayout } from "@/components/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiRequest, queryClient, getAuthToken } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { SafeUser, Plan, UserPlanWithDetails, UserActivityLog } from "@shared/schema";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const userTypeLabels: Record<string, string> = {
  jogador: "Jogador",
  moderador: "Moderador",
  empresa: "Empresa",
  admin: "Administrador",
};

const userTypeColors: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  jogador: "default",
  moderador: "secondary",
  empresa: "outline",
  admin: "destructive",
};

const userTypes = ["jogador", "moderador", "empresa", "admin"] as const;

const userSchema = z.object({
  firstName: z.string().min(2, "Nome deve ter pelo menos 2 caracteres"),
  lastName: z.string().optional(),
  userType: z.enum(userTypes, {
    errorMap: () => ({ message: "Tipo de usuário inválido" }),
  }),
});

const grantPlanSchema = z.object({
  planId: z.string().min(1, "Selecione um plano"),
  selectedDate: z.string().min(1, "Selecione uma data"),
});

type UserFormData = z.infer<typeof userSchema>;
type GrantPlanFormData = z.infer<typeof grantPlanSchema>;

const activityTypeLabels: Record<string, string> = {
  login: "Login",
  logout: "Logout",
  replay_view: "Visualizou replay",
  replay_save: "Salvou replay",
  replay_unsave: "Removeu replay salvo",
  video_edit: "Editou vídeo",
  highlight_create: "Criou highlight",
  plan_purchase: "Comprou plano",
  plan_grant: "Plano concedido",
  subscription_create: "Criou assinatura",
  subscription_cancel: "Cancelou assinatura",
  password_change: "Alterou senha",
  profile_update: "Atualizou perfil",
};

function UserDetailsContent({ 
  user, 
  onClose, 
  onEdit 
}: { 
  user: SafeUser; 
  onClose: () => void; 
  onEdit: () => void;
}) {
  const { data: purchases = [], isLoading: isLoadingPurchases } = useQuery<UserPlanWithDetails[]>({
    queryKey: ["/api/admin/users", user.id, "purchases"],
  });

  const { data: activities = [], isLoading: isLoadingActivities } = useQuery<UserActivityLog[]>({
    queryKey: ["/api/admin/users", user.id, "activity"],
  });

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      <div className="flex items-center gap-4 pb-4 border-b">
        <Avatar className="w-12 h-12">
          <AvatarImage src={user.profileImageUrl || undefined} />
          <AvatarFallback className="text-lg">
            {user.firstName?.charAt(0).toUpperCase() || "U"}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <h3 className="text-lg font-semibold truncate">
            {user.firstName} {user.lastName}
          </h3>
          <p className="text-sm text-muted-foreground truncate">{user.email}</p>
        </div>
        <Badge variant={userTypeColors[user.userType || "jogador"]}>
          {userTypeLabels[user.userType || "jogador"]}
        </Badge>
      </div>

      <Tabs defaultValue="info" className="flex-1 flex flex-col overflow-hidden mt-4">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="info" className="gap-2">
            <Users className="w-4 h-4" />
            <span className="hidden sm:inline">Info</span>
          </TabsTrigger>
          <TabsTrigger value="purchases" className="gap-2">
            <ShoppingCart className="w-4 h-4" />
            <span className="hidden sm:inline">Compras</span>
          </TabsTrigger>
          <TabsTrigger value="activity" className="gap-2">
            <Activity className="w-4 h-4" />
            <span className="hidden sm:inline">Atividades</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="info" className="flex-1 overflow-auto mt-4 space-y-3">
          <div className="flex items-center gap-3">
            <Mail className="w-4 h-4 text-muted-foreground" />
            <span>{user.email}</span>
          </div>
          {user.createdAt && (
            <div className="flex items-center gap-3">
              <Calendar className="w-4 h-4 text-muted-foreground" />
              <span>
                Criado em{" "}
                {format(new Date(user.createdAt), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
              </span>
            </div>
          )}
          {user.updatedAt && (
            <div className="flex items-center gap-3">
              <Calendar className="w-4 h-4 text-muted-foreground" />
              <span>
                Atualizado em{" "}
                {format(new Date(user.updatedAt), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
              </span>
            </div>
          )}
        </TabsContent>

        <TabsContent value="purchases" className="flex-1 overflow-auto mt-4">
          {isLoadingPurchases ? (
            <div className="text-center py-8 text-muted-foreground">Carregando...</div>
          ) : purchases.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <CreditCard className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p>Nenhuma compra encontrada</p>
            </div>
          ) : (
            <div className="space-y-2">
              {purchases.map((purchase) => (
                <div 
                  key={purchase.id} 
                  className="flex items-center justify-between p-3 rounded-lg bg-muted/50"
                >
                  <div>
                    <p className="font-medium">{purchase.plan?.name || "Plano"}</p>
                    <p className="text-sm text-muted-foreground">
                      {purchase.purchasedAt && format(new Date(purchase.purchasedAt), "dd/MM/yyyy", { locale: ptBR })}
                      {purchase.selectedDate && (
                        <span> - Data: {format(new Date(purchase.selectedDate), "dd/MM/yyyy", { locale: ptBR })}</span>
                      )}
                    </p>
                  </div>
                  <Badge variant="outline">
                    {purchase.amountPaid ? `R$ ${purchase.amountPaid}` : "Grátis"}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="activity" className="flex-1 overflow-auto mt-4">
          {isLoadingActivities ? (
            <div className="text-center py-8 text-muted-foreground">Carregando...</div>
          ) : activities.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Activity className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p>Nenhuma atividade registrada</p>
            </div>
          ) : (
            <div className="space-y-2">
              {activities.map((activity) => (
                <div 
                  key={activity.id} 
                  className="flex items-center justify-between p-3 rounded-lg bg-muted/50"
                >
                  <div>
                    <p className="font-medium">
                      {activityTypeLabels[activity.activityType] || activity.activityType}
                    </p>
                    {activity.description && (
                      <p className="text-sm text-muted-foreground">{activity.description}</p>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {activity.occurredAt && format(new Date(activity.occurredAt), "dd/MM HH:mm", { locale: ptBR })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <div className="flex justify-end gap-2 pt-4 border-t mt-4">
        <Button variant="outline" onClick={onClose}>
          Fechar
        </Button>
        <Button onClick={onEdit}>
          Editar
        </Button>
      </div>
    </div>
  );
}

export default function AdminUsers() {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
  const [isGrantPlanDialogOpen, setIsGrantPlanDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<SafeUser | null>(null);
  const [viewingUser, setViewingUser] = useState<SafeUser | null>(null);
  const [grantingPlanUser, setGrantingPlanUser] = useState<SafeUser | null>(null);
  const { toast } = useToast();

  const form = useForm<UserFormData>({
    resolver: zodResolver(userSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      userType: "jogador",
    },
  });

  const grantPlanForm = useForm<GrantPlanFormData>({
    resolver: zodResolver(grantPlanSchema),
    defaultValues: {
      planId: "",
      selectedDate: format(new Date(), "yyyy-MM-dd"),
    },
  });

  const { data: users, isLoading } = useQuery<SafeUser[]>({
    queryKey: ["/api/admin/users"],
  });

  const { data: plans = [] } = useQuery<Plan[]>({
    queryKey: ["/api/admin/plans"],
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: UserFormData }) => {
      const response = await apiRequest("PUT", `/api/admin/users/${id}`, data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({ title: "Usuário atualizado com sucesso!" });
      setIsDialogOpen(false);
      setEditingUser(null);
      form.reset();
    },
    onError: () => {
      toast({ title: "Erro ao atualizar usuário", variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/admin/users/${id}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({ title: "Usuário deletado com sucesso!" });
    },
    onError: (error: any) => {
      toast({ 
        title: "Erro ao deletar usuário", 
        description: error.message || "Tente novamente",
        variant: "destructive" 
      });
    },
  });

  const grantPlanMutation = useMutation({
    mutationFn: async (data: GrantPlanFormData) => {
      const response = await apiRequest("POST", "/api/admin/grant-plan", {
        userId: grantingPlanUser?.id,
        planId: data.planId,
        selectedDate: new Date(data.selectedDate),
      });
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({ title: data.message || "Plano concedido com sucesso!" });
      setIsGrantPlanDialogOpen(false);
      setGrantingPlanUser(null);
      grantPlanForm.reset();
    },
    onError: (error: any) => {
      toast({ 
        title: "Erro ao conceder plano", 
        description: error.message || "Tente novamente",
        variant: "destructive" 
      });
    },
  });

  const handleView = (user: SafeUser) => {
    setViewingUser(user);
    setIsViewDialogOpen(true);
  };

  const handleEdit = (user: SafeUser) => {
    setEditingUser(user);
    form.reset({
      firstName: user.firstName || "",
      lastName: user.lastName || "",
      userType: user.userType as any,
    });
    setIsDialogOpen(true);
  };

  const handleDelete = (id: string) => {
    if (confirm("Tem certeza que deseja deletar este usuário?")) {
      deleteMutation.mutate(id);
    }
  };

  const handleGrantPlan = (user: SafeUser) => {
    setGrantingPlanUser(user);
    grantPlanForm.reset({
      planId: "",
      selectedDate: format(new Date(), "yyyy-MM-dd"),
    });
    setIsGrantPlanDialogOpen(true);
  };

  const onSubmit = (data: UserFormData) => {
    if (editingUser) {
      updateMutation.mutate({ id: editingUser.id, data });
    }
  };

  const onGrantPlanSubmit = (data: GrantPlanFormData) => {
    grantPlanMutation.mutate(data);
  };

  return (
    <AdminLayout>
      <div className="container mx-auto p-6 max-w-6xl">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-foreground">Usuários</h1>
          <p className="text-muted-foreground">Gerencie os usuários do sistema</p>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
          </div>
        ) : users && users.length > 0 ? (
          <Card data-testid="card-users-list">
            <div className="divide-y">
              <div className="px-4 py-3 bg-muted/30 flex items-center gap-4 text-sm font-medium text-muted-foreground">
                <div className="flex-1 min-w-0">Usuário</div>
                <div className="w-32">Email</div>
                <div className="w-24">Tipo</div>
                <div className="w-32">Data de Criação</div>
                <div className="w-28 text-right">Ações</div>
              </div>
              {users.map((user) => (
                <div
                  key={user.id}
                  data-testid={`row-user-${user.id}`}
                  className="px-4 py-3 flex items-center gap-4 hover-elevate transition-colors"
                >
                  <div className="flex-1 min-w-0 flex items-center gap-3">
                    <Avatar className="h-8 w-8 flex-shrink-0">
                      <AvatarImage src={user.profileImageUrl || undefined} />
                      <AvatarFallback>
                        {user.firstName?.charAt(0).toUpperCase() || "U"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {user.firstName} {user.lastName}
                      </p>
                    </div>
                  </div>
                  <div className="w-32 text-sm text-muted-foreground truncate" data-testid={`text-email-${user.id}`}>
                    {user.email}
                  </div>
                  <div className="w-24">
                    <Badge variant={userTypeColors[user.userType || "jogador"]}>
                      {userTypeLabels[user.userType || "jogador"]}
                    </Badge>
                  </div>
                  <div className="w-32 text-sm text-muted-foreground">
                    {user.createdAt
                      ? format(new Date(user.createdAt), "dd/MM/yyyy", { locale: ptBR })
                      : "-"}
                  </div>
                  <div className="w-28 flex gap-1 justify-end">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleView(user)}
                      data-testid={`button-view-user-${user.id}`}
                      className="h-8 w-8"
                    >
                      <Eye className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleGrantPlan(user)}
                      data-testid={`button-grant-plan-${user.id}`}
                      className="h-8 w-8"
                      title="Conceder plano diário"
                    >
                      <Gift className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleEdit(user)}
                      data-testid={`button-edit-user-${user.id}`}
                      className="h-8 w-8"
                    >
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(user.id)}
                      disabled={deleteMutation.isPending}
                      data-testid={`button-delete-user-${user.id}`}
                      className="h-8 w-8 hover:text-destructive"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        ) : (
          <Card>
            <CardContent className="py-12 text-center">
              <Users className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <p className="text-muted-foreground">Nenhum usuário encontrado</p>
            </CardContent>
          </Card>
        )}

        <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
          <DialogContent className="max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
            <DialogHeader>
              <DialogTitle>Detalhes do Usuário</DialogTitle>
            </DialogHeader>
            {viewingUser && (
              <UserDetailsContent 
                user={viewingUser} 
                onClose={() => setIsViewDialogOpen(false)}
                onEdit={() => {
                  setIsViewDialogOpen(false);
                  handleEdit(viewingUser);
                }}
              />
            )}
          </DialogContent>
        </Dialog>

        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Editar Usuário</DialogTitle>
              <DialogDescription>
                Altere as informações do usuário abaixo
              </DialogDescription>
            </DialogHeader>

            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="firstName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Nome*</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Nome" data-testid="input-user-firstname" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="lastName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Sobrenome</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Sobrenome" data-testid="input-user-lastname" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="userType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tipo de Usuário*</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger data-testid="select-user-type">
                            <SelectValue placeholder="Selecione o tipo" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {userTypes.map((type) => (
                            <SelectItem key={type} value={type}>
                              {userTypeLabels[type]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsDialogOpen(false)}
                    data-testid="button-cancel-user"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    disabled={updateMutation.isPending}
                    data-testid="button-save-user"
                  >
                    Atualizar
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>

        <Dialog open={isGrantPlanDialogOpen} onOpenChange={setIsGrantPlanDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Conceder Plano Diário</DialogTitle>
              <DialogDescription>
                Conceda um plano diário para {grantingPlanUser?.firstName} {grantingPlanUser?.lastName}
              </DialogDescription>
            </DialogHeader>

            <Form {...grantPlanForm}>
              <form onSubmit={grantPlanForm.handleSubmit(onGrantPlanSubmit)} className="space-y-4">
                <FormField
                  control={grantPlanForm.control}
                  name="planId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Plano*</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger data-testid="select-grant-plan">
                            <SelectValue placeholder="Selecione um plano" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {plans.map((plan) => (
                            <SelectItem key={plan.id} value={plan.id}>
                              {plan.name} ({plan.usageDays} dias)
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={grantPlanForm.control}
                  name="selectedDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Data de Início*</FormLabel>
                      <FormControl>
                        <Input 
                          type="date" 
                          {...field} 
                          data-testid="input-grant-plan-date"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsGrantPlanDialogOpen(false)}
                    data-testid="button-cancel-grant-plan"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    disabled={grantPlanMutation.isPending}
                    data-testid="button-submit-grant-plan"
                  >
                    Conceder Plano
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>
    </AdminLayout>
  );
}
