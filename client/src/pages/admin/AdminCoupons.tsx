import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, Tag, CheckCircle, XCircle } from "lucide-react";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  FormDescription,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { Coupon, Court } from "@shared/schema";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const couponSchema = z.object({
  code: z.string().min(2, "Código deve ter pelo menos 2 caracteres").transform(v => v.toUpperCase()),
  discountType: z.enum(["percentage", "fixed"]),
  discountValue: z.coerce.number().min(1, "Valor do desconto deve ser maior que 0"),
  courtId: z.string().optional(),
  expiresAt: z.string().optional(),
  maxUses: z.coerce.number().optional(),
  isActive: z.boolean().default(true),
});

type CouponFormData = z.infer<typeof couponSchema>;

export default function AdminCoupons() {
  const { toast } = useToast();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [deletingCoupon, setDeletingCoupon] = useState<Coupon | null>(null);

  const { data: coupons, isLoading } = useQuery<Coupon[]>({
    queryKey: ["/api/admin/coupons"],
  });

  const { data: courts } = useQuery<Court[]>({
    queryKey: ["/api/admin/courts"],
  });

  const form = useForm<CouponFormData>({
    resolver: zodResolver(couponSchema),
    defaultValues: {
      code: "",
      discountType: "percentage",
      discountValue: 10,
      courtId: undefined,
      expiresAt: "",
      maxUses: undefined,
      isActive: true,
    },
  });

  const discountType = form.watch("discountType");

  const createMutation = useMutation({
    mutationFn: async (data: CouponFormData) => {
      const res = await apiRequest("POST", "/api/admin/coupons", {
        ...data,
        courtId: (data.courtId && data.courtId !== "all") ? data.courtId : null,
        expiresAt: data.expiresAt || null,
        maxUses: data.maxUses || null,
        isActive: data.isActive ? "true" : "false",
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/coupons"] });
      toast({ title: "Cupom criado com sucesso!" });
      setIsDialogOpen(false);
      form.reset();
    },
    onError: (error: Error) => {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: CouponFormData) => {
      const res = await apiRequest("PATCH", `/api/admin/coupons/${editingCoupon!.id}`, {
        ...data,
        courtId: (data.courtId && data.courtId !== "all") ? data.courtId : null,
        expiresAt: data.expiresAt || null,
        maxUses: data.maxUses || null,
        isActive: data.isActive ? "true" : "false",
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/coupons"] });
      toast({ title: "Cupom atualizado com sucesso!" });
      setIsDialogOpen(false);
      setEditingCoupon(null);
      form.reset();
    },
    onError: (error: Error) => {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await apiRequest("DELETE", `/api/admin/coupons/${id}`, {});
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/coupons"] });
      toast({ title: "Cupom excluído com sucesso!" });
      setDeletingCoupon(null);
    },
    onError: () => {
      toast({ title: "Erro ao excluir cupom", variant: "destructive" });
    },
  });

  function openCreate() {
    setEditingCoupon(null);
    form.reset({
      code: "",
      discountType: "percentage",
      discountValue: 10,
      courtId: undefined,
      expiresAt: "",
      maxUses: undefined,
      isActive: true,
    });
    setIsDialogOpen(true);
  }

  function openEdit(coupon: Coupon) {
    setEditingCoupon(coupon);
    form.reset({
      code: coupon.code,
      discountType: (coupon.discountType as "percentage" | "fixed") || "percentage",
      discountValue: coupon.discountValue,
      courtId: coupon.courtId || undefined,
      expiresAt: coupon.expiresAt ? new Date(coupon.expiresAt).toISOString().slice(0, 10) : "",
      maxUses: coupon.maxUses ?? undefined,
      isActive: coupon.isActive === "true",
    });
    setIsDialogOpen(true);
  }

  function onSubmit(data: CouponFormData) {
    if (editingCoupon) {
      updateMutation.mutate(data);
    } else {
      createMutation.mutate(data);
    }
  }

  function formatDiscount(coupon: Coupon) {
    if (coupon.discountType === "percentage") return `${coupon.discountValue}%`;
    return `R$ ${(coupon.discountValue / 100).toFixed(2).replace(".", ",")}`;
  }

  function getCourtName(courtId: string | null) {
    if (!courtId) return "Todas as quadras";
    return courts?.find(c => c.id === courtId)?.name || courtId;
  }

  function isExpired(coupon: Coupon) {
    if (!coupon.expiresAt) return false;
    return new Date() > new Date(coupon.expiresAt);
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Cupons de Desconto</h1>
            <p className="text-muted-foreground">Gerencie os cupons disponíveis para os usuários</p>
          </div>
          <Button onClick={openCreate} data-testid="button-create-coupon">
            <Plus className="w-4 h-4 mr-2" />
            Novo Cupom
          </Button>
        </div>

        {isLoading ? (
          <div className="grid gap-4">
            {[1, 2, 3].map(i => (
              <Card key={i} className="animate-pulse">
                <CardContent className="h-20" />
              </Card>
            ))}
          </div>
        ) : coupons && coupons.length > 0 ? (
          <div className="grid gap-4">
            {coupons.map(coupon => {
              const expired = isExpired(coupon);
              const exhausted = coupon.maxUses != null && coupon.usedCount >= coupon.maxUses;
              const active = coupon.isActive === "true" && !expired && !exhausted;
              return (
                <Card key={coupon.id} className={active ? "" : "opacity-60"} data-testid={`card-coupon-${coupon.id}`}>
                  <CardContent className="py-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`p-2 rounded-lg ${active ? "bg-green-500/10" : "bg-muted"}`}>
                          <Tag className={`w-5 h-5 ${active ? "text-green-600 dark:text-green-400" : "text-muted-foreground"}`} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-lg tracking-widest text-foreground">{coupon.code}</span>
                            <span className="text-sm font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">{formatDiscount(coupon)}</span>
                            {expired && <span className="text-xs bg-red-500/10 text-red-600 dark:text-red-400 px-2 py-0.5 rounded-full">Expirado</span>}
                            {exhausted && !expired && <span className="text-xs bg-orange-500/10 text-orange-600 dark:text-orange-400 px-2 py-0.5 rounded-full">Esgotado</span>}
                            {!active && !expired && !exhausted && <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-full">Inativo</span>}
                          </div>
                          <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground flex-wrap">
                            <span>{getCourtName(coupon.courtId)}</span>
                            {coupon.expiresAt && (
                              <span>Válido até {format(new Date(coupon.expiresAt), "dd/MM/yyyy", { locale: ptBR })}</span>
                            )}
                            <span>{coupon.usedCount} uso{coupon.usedCount !== 1 ? "s" : ""}{coupon.maxUses != null ? ` / ${coupon.maxUses}` : ""}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button variant="ghost" size="icon" onClick={() => openEdit(coupon)} data-testid={`button-edit-coupon-${coupon.id}`}>
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => setDeletingCoupon(coupon)} data-testid={`button-delete-coupon-${coupon.id}`}>
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <Tag className="w-12 h-12 text-muted-foreground mb-3" />
              <h3 className="font-semibold text-foreground mb-1">Nenhum cupom cadastrado</h3>
              <p className="text-muted-foreground text-sm">Crie o primeiro cupom para oferecer descontos aos usuários.</p>
            </CardContent>
          </Card>
        )}
      </div>

      <Dialog open={isDialogOpen} onOpenChange={(open) => { setIsDialogOpen(open); if (!open) setEditingCoupon(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingCoupon ? "Editar Cupom" : "Novo Cupom"}</DialogTitle>
            <DialogDescription>
              {editingCoupon ? "Atualize os dados do cupom." : "Preencha os dados para criar um novo cupom de desconto."}
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="code"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Código do Cupom</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="EX: PROMO20" className="uppercase font-mono" onChange={e => field.onChange(e.target.value.toUpperCase())} data-testid="input-coupon-code" />
                    </FormControl>
                    <FormDescription>O código será convertido para maiúsculas automaticamente.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="discountType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tipo de Desconto</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-discount-type">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="percentage">Percentual (%)</SelectItem>
                          <SelectItem value="fixed">Valor Fixo (R$)</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="discountValue"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{discountType === "percentage" ? "Desconto (%)" : "Valor (centavos)"}</FormLabel>
                      <FormControl>
                        <Input {...field} type="number" min={1} max={discountType === "percentage" ? 100 : undefined} data-testid="input-discount-value" />
                      </FormControl>
                      <FormDescription>
                        {discountType === "percentage" ? "Ex: 20 = 20% de desconto" : "Ex: 1000 = R$ 10,00"}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="courtId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Quadra (opcional)</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value || ""}>
                      <FormControl>
                        <SelectTrigger data-testid="select-coupon-court">
                          <SelectValue placeholder="Todas as quadras" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="all">Todas as quadras</SelectItem>
                        {courts?.map(c => (
                          <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>Deixe em branco para valer em qualquer quadra.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-3">
                <FormField
                  control={form.control}
                  name="expiresAt"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Validade (opcional)</FormLabel>
                      <FormControl>
                        <Input {...field} type="date" data-testid="input-expires-at" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="maxUses"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Usos máximos (opcional)</FormLabel>
                      <FormControl>
                        <Input {...field} type="number" min={1} placeholder="Ilimitado" data-testid="input-max-uses" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="isActive"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between rounded-lg border p-3">
                    <div>
                      <FormLabel className="text-base">Cupom Ativo</FormLabel>
                      <FormDescription>Cupons inativos não podem ser utilizados.</FormDescription>
                    </div>
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-coupon-active" />
                    </FormControl>
                  </FormItem>
                )}
              />

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending} data-testid="button-save-coupon">
                  {createMutation.isPending || updateMutation.isPending ? "Salvando..." : editingCoupon ? "Salvar" : "Criar Cupom"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deletingCoupon} onOpenChange={(open) => { if (!open) setDeletingCoupon(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir Cupom</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja excluir o cupom <strong>{deletingCoupon?.code}</strong>? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deletingCoupon && deleteMutation.mutate(deletingCoupon.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
