import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Save, Mail, Eye, EyeOff, Send, Loader2, CreditCard, Users, Zap, Brain } from "lucide-react";
import { cn } from "@/lib/utils";

interface SmtpSettings {
  smtpHost: string | null;
  smtpPort: string | null;
  smtpUser: string | null;
  smtpPassword: string | null;
  smtpFrom: string | null;
  smtpSecure: string | null;
}

interface StripeSettings {
  stripePublicKey: string | null;
  stripeSecretKey: string | null;
}

interface MercadoPagoSettings {
  mpAccessToken: string | null;
  mpPublicKey: string | null;
}

interface GatewaySettings {
  paymentGateway: "stripe" | "mercadopago";
}

interface LimitsSettings {
  maxSavedReplays: string;
  maxHighlights: string;
  maxEditedVideos: string;
}

export default function AdminSettings() {
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [showStripeSecret, setShowStripeSecret] = useState(false);
  const [showMpToken, setShowMpToken] = useState(false);

  const [formData, setFormData] = useState({
    smtpHost: "",
    smtpPort: "587",
    smtpUser: "",
    smtpPassword: "",
    smtpFrom: "",
    smtpSecure: true,
  });

  const [stripeFormData, setStripeFormData] = useState({
    stripePublicKey: "",
    stripeSecretKey: "",
  });

  const [mpFormData, setMpFormData] = useState({
    mpAccessToken: "",
    mpPublicKey: "",
  });

  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [geminiInitialized, setGeminiInitialized] = useState(false);

  const [limitsFormData, setLimitsFormData] = useState({
    maxSavedReplays: "10",
    maxHighlights: "5",
    maxEditedVideos: "10",
  });

  const [initialized, setInitialized] = useState(false);
  const [stripeInitialized, setStripeInitialized] = useState(false);
  const [mpInitialized, setMpInitialized] = useState(false);
  const [limitsInitialized, setLimitsInitialized] = useState(false);
  const [testEmail, setTestEmail] = useState("");

  const { data: smtpData, isLoading } = useQuery<SmtpSettings>({
    queryKey: ["/api/admin/settings/smtp"],
  });

  const { data: stripeData, isLoading: stripeLoading } = useQuery<StripeSettings>({
    queryKey: ["/api/admin/settings/stripe"],
  });

  const { data: mpData, isLoading: mpLoading } = useQuery<MercadoPagoSettings>({
    queryKey: ["/api/admin/settings/mercadopago"],
  });

  const { data: gatewayData, isLoading: gatewayLoading } = useQuery<GatewaySettings>({
    queryKey: ["/api/admin/settings/gateway"],
  });

  const { data: limitsData, isLoading: limitsLoading } = useQuery<LimitsSettings>({
    queryKey: ["/api/admin/settings/limits"],
  });

  const { data: geminiData, isLoading: geminiLoading } = useQuery<{ geminiApiKey: string | null }>({
    queryKey: ["/api/admin/settings/gemini"],
  });

  const activeGateway = gatewayData?.paymentGateway ?? "stripe";

  useEffect(() => {
    if (smtpData && !initialized) {
      setFormData({
        smtpHost: smtpData.smtpHost || "",
        smtpPort: smtpData.smtpPort || "587",
        smtpUser: smtpData.smtpUser || "",
        smtpPassword: smtpData.smtpPassword || "",
        smtpFrom: smtpData.smtpFrom || "",
        smtpSecure: smtpData.smtpSecure === "true" || smtpData.smtpSecure === null,
      });
      setInitialized(true);
    }
  }, [smtpData, initialized]);

  useEffect(() => {
    if (stripeData && !stripeInitialized) {
      setStripeFormData({
        stripePublicKey: stripeData.stripePublicKey || "",
        stripeSecretKey: stripeData.stripeSecretKey || "",
      });
      setStripeInitialized(true);
    }
  }, [stripeData, stripeInitialized]);

  useEffect(() => {
    if (mpData && !mpInitialized) {
      setMpFormData({
        mpAccessToken: mpData.mpAccessToken || "",
        mpPublicKey: mpData.mpPublicKey || "",
      });
      setMpInitialized(true);
    }
  }, [mpData, mpInitialized]);

  useEffect(() => {
    if (geminiData && !geminiInitialized) {
      setGeminiApiKey(geminiData.geminiApiKey || "");
      setGeminiInitialized(true);
    }
  }, [geminiData, geminiInitialized]);

  useEffect(() => {
    if (limitsData && !limitsInitialized) {
      setLimitsFormData({
        maxSavedReplays: limitsData.maxSavedReplays || "10",
        maxHighlights: limitsData.maxHighlights || "5",
        maxEditedVideos: limitsData.maxEditedVideos || "10",
      });
      setLimitsInitialized(true);
    }
  }, [limitsData, limitsInitialized]);

  // ── SMTP ─────────────────────────────────────────────────────────────────
  const saveMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const res = await apiRequest("POST", "/api/admin/settings/smtp", { ...data, smtpSecure: data.smtpSecure });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/settings/smtp"] });
      toast({ title: "Sucesso", description: "Configurações SMTP salvas com sucesso" });
    },
    onError: (e: Error) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const testMutation = useMutation({
    mutationFn: async (email: string) => {
      const res = await apiRequest("POST", "/api/admin/settings/smtp/test", { testEmail: email });
      return res.json();
    },
    onSuccess: (data) => toast({ title: "Sucesso", description: data.message }),
    onError: (e: Error) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  // ── GATEWAY ───────────────────────────────────────────────────────────────
  const gatewayMutation = useMutation({
    mutationFn: async (paymentGateway: string) => {
      const res = await apiRequest("POST", "/api/admin/settings/gateway", { paymentGateway });
      return res.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/settings/gateway"] });
      toast({ title: "Sucesso", description: data.message });
    },
    onError: (e: Error) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  // ── STRIPE ────────────────────────────────────────────────────────────────
  const stripeSaveMutation = useMutation({
    mutationFn: async (data: typeof stripeFormData) => {
      const res = await apiRequest("POST", "/api/admin/settings/stripe", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/settings/stripe"] });
      toast({ title: "Sucesso", description: "Configurações Stripe salvas com sucesso" });
    },
    onError: (e: Error) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const stripeTestMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/settings/stripe/test", {});
      return res.json();
    },
    onSuccess: (data) => toast({ title: "Sucesso", description: data.message }),
    onError: (e: Error) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  // ── MERCADO PAGO ──────────────────────────────────────────────────────────
  const mpSaveMutation = useMutation({
    mutationFn: async (data: typeof mpFormData) => {
      const res = await apiRequest("POST", "/api/admin/settings/mercadopago", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/settings/mercadopago"] });
      toast({ title: "Sucesso", description: "Configurações Mercado Pago salvas com sucesso" });
    },
    onError: (e: Error) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const mpTestMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/settings/mercadopago/test", {});
      return res.json();
    },
    onSuccess: (data) => toast({ title: "Sucesso", description: data.message }),
    onError: (e: Error) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  // ── GEMINI ────────────────────────────────────────────────────────────────
  const geminiSaveMutation = useMutation({
    mutationFn: async (key: string) => {
      const res = await apiRequest("POST", "/api/admin/settings/gemini", { geminiApiKey: key });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/settings/gemini"] });
      toast({ title: "Sucesso", description: "Chave Gemini salva com sucesso" });
    },
    onError: (e: Error) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const geminiTestMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/settings/gemini/test", {});
      return res.json();
    },
    onSuccess: (data) => toast({ title: "Sucesso", description: data.message }),
    onError: (e: Error) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const geminiAnalyzeMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/replays/analyze", {});
      return res.json();
    },
    onSuccess: (data) => toast({ title: "Análise iniciada", description: data.message }),
    onError: (e: Error) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  // ── LIMITS ────────────────────────────────────────────────────────────────
  const limitsSaveMutation = useMutation({
    mutationFn: async (data: typeof limitsFormData) => {
      const res = await apiRequest("POST", "/api/admin/settings/limits", data);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/settings/limits"] });
      toast({ title: "Sucesso", description: "Limites salvos com sucesso" });
    },
    onError: (e: Error) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const handleChange = (field: keyof typeof formData, value: string | boolean) =>
    setFormData((prev) => ({ ...prev, [field]: value }));
  const handleStripeChange = (field: keyof typeof stripeFormData, value: string) =>
    setStripeFormData((prev) => ({ ...prev, [field]: value }));
  const handleMpChange = (field: keyof typeof mpFormData, value: string) =>
    setMpFormData((prev) => ({ ...prev, [field]: value }));
  const handleLimitsChange = (field: keyof typeof limitsFormData, value: string) =>
    setLimitsFormData((prev) => ({ ...prev, [field]: value }));

  if (isLoading || stripeLoading || mpLoading || gatewayLoading || limitsLoading || geminiLoading) {
    return (
      <AdminLayout>
        <div className="p-6 flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="p-6 max-w-4xl mx-auto space-y-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold">Configurações</h1>
          <p className="text-muted-foreground">Gerencie as configurações do sistema</p>
        </div>

        {/* ── SMTP ─────────────────────────────────────────────────────── */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mail className="w-5 h-5" />
              Configurações SMTP
            </CardTitle>
            <CardDescription>Configure o servidor de email para envio de notificações</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => { e.preventDefault(); saveMutation.mutate(formData); }} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="smtpHost">Servidor SMTP</Label>
                  <Input id="smtpHost" placeholder="smtp.exemplo.com" value={formData.smtpHost}
                    onChange={(e) => handleChange("smtpHost", e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="smtpPort">Porta</Label>
                  <Input id="smtpPort" placeholder="587" value={formData.smtpPort}
                    onChange={(e) => handleChange("smtpPort", e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="smtpUser">Usuário</Label>
                  <Input id="smtpUser" placeholder="usuario@exemplo.com" value={formData.smtpUser}
                    onChange={(e) => handleChange("smtpUser", e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="smtpPassword">Senha</Label>
                  <div className="relative">
                    <Input id="smtpPassword" type={showPassword ? "text" : "password"} placeholder="••••••••"
                      value={formData.smtpPassword} onChange={(e) => handleChange("smtpPassword", e.target.value)} />
                    <Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0 h-full px-3"
                      onClick={() => setShowPassword(!showPassword)}>
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </Button>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="smtpFrom">Email de Envio</Label>
                <Input id="smtpFrom" type="email" placeholder="noreply@exemplo.com" value={formData.smtpFrom}
                  onChange={(e) => handleChange("smtpFrom", e.target.value)} />
                <p className="text-xs text-muted-foreground">Este email será usado como remetente das notificações</p>
              </div>

              <div className="flex items-center space-x-2">
                <Switch id="smtpSecure" checked={formData.smtpSecure}
                  onCheckedChange={(checked) => handleChange("smtpSecure", checked)} />
                <Label htmlFor="smtpSecure">Usar conexão segura (TLS/SSL)</Label>
              </div>

              <div className="space-y-4 pt-4 border-t">
                <div className="space-y-2">
                  <Label htmlFor="testEmail">Email para Teste</Label>
                  <Input id="testEmail" type="email" placeholder="email@destino.com" value={testEmail}
                    onChange={(e) => setTestEmail(e.target.value)} data-testid="input-test-email" />
                </div>
                <div className="flex gap-3">
                  <Button type="submit" disabled={saveMutation.isPending}>
                    {saveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                    Salvar Configurações
                  </Button>
                  <Button type="button" variant="outline" onClick={() => testMutation.mutate(testEmail)}
                    disabled={testMutation.isPending || !formData.smtpHost || !testEmail}>
                    {testMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                    Enviar Email de Teste
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* ── GATEWAY SELECTOR ─────────────────────────────────────────── */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Zap className="w-5 h-5" />
              Gateway de Pagamento
            </CardTitle>
            <CardDescription>
              Escolha qual plataforma de pagamento será usada para processar as compras
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Stripe option */}
              <button
                type="button"
                onClick={() => gatewayMutation.mutate("stripe")}
                disabled={gatewayMutation.isPending}
                data-testid="gateway-option-stripe"
                className={cn(
                  "relative flex flex-col items-center gap-3 rounded-xl border-2 p-6 transition-all text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  activeGateway === "stripe"
                    ? "border-primary bg-primary/5 shadow-md"
                    : "border-border hover:border-primary/40 hover:bg-muted/50"
                )}
              >
                {activeGateway === "stripe" && (
                  <span className="absolute top-3 right-3 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground text-[10px] font-bold">✓</span>
                )}
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[#635bff]/10">
                  <CreditCard className="w-6 h-6 text-[#635bff]" />
                </div>
                <div className="text-center">
                  <p className="font-semibold text-foreground">Stripe</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Cartão de crédito internacional</p>
                </div>
              </button>

              {/* Mercado Pago option */}
              <button
                type="button"
                onClick={() => gatewayMutation.mutate("mercadopago")}
                disabled={gatewayMutation.isPending}
                data-testid="gateway-option-mercadopago"
                className={cn(
                  "relative flex flex-col items-center gap-3 rounded-xl border-2 p-6 transition-all text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  activeGateway === "mercadopago"
                    ? "border-primary bg-primary/5 shadow-md"
                    : "border-border hover:border-primary/40 hover:bg-muted/50"
                )}
              >
                {activeGateway === "mercadopago" && (
                  <span className="absolute top-3 right-3 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground text-[10px] font-bold">✓</span>
                )}
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[#009ee3]/10">
                  <CreditCard className="w-6 h-6 text-[#009ee3]" />
                </div>
                <div className="text-center">
                  <p className="font-semibold text-foreground">Mercado Pago</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Pix, boleto e cartão nacional</p>
                </div>
              </button>
            </div>

            {gatewayMutation.isPending && (
              <div className="flex items-center gap-2 mt-3 text-sm text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                Atualizando gateway...
              </div>
            )}

            <div className={cn(
              "mt-4 rounded-lg border px-4 py-3 text-sm",
              activeGateway === "mercadopago"
                ? "border-[#009ee3]/30 bg-[#009ee3]/5 text-foreground"
                : "border-[#635bff]/30 bg-[#635bff]/5 text-foreground"
            )}>
              {activeGateway === "mercadopago"
                ? "✅ Mercado Pago ativo — configure o Access Token e a Chave Pública abaixo"
                : "✅ Stripe ativo — configure as chaves abaixo"}
            </div>
          </CardContent>
        </Card>

        {/* ── STRIPE SETTINGS ──────────────────────────────────────────── */}
        <Card className={cn(activeGateway !== "stripe" && "opacity-60")}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-[#635bff]" />
              Configurações Stripe
            </CardTitle>
            <CardDescription>
              Configure suas chaves do Stripe para processamento de pagamentos
              {activeGateway !== "stripe" && " (gateway inativo)"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => { e.preventDefault(); stripeSaveMutation.mutate(stripeFormData); }} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="stripePublicKey">Chave Pública (Publishable Key)</Label>
                <Input id="stripePublicKey" placeholder="pk_test_..." value={stripeFormData.stripePublicKey}
                  onChange={(e) => handleStripeChange("stripePublicKey", e.target.value)}
                  data-testid="input-stripe-public-key" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="stripeSecretKey">Chave Secreta (Secret Key)</Label>
                <div className="relative">
                  <Input id="stripeSecretKey" type={showStripeSecret ? "text" : "password"} placeholder="sk_test_..."
                    value={stripeFormData.stripeSecretKey}
                    onChange={(e) => handleStripeChange("stripeSecretKey", e.target.value)}
                    data-testid="input-stripe-secret-key" />
                  <Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0 h-full px-3"
                    onClick={() => setShowStripeSecret(!showStripeSecret)} data-testid="button-toggle-stripe-secret">
                    {showStripeSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">Mantenha esta chave segura. Use apenas em ambiente de servidor.</p>
              </div>
              <div className="flex gap-3 pt-4">
                <Button type="submit" disabled={stripeSaveMutation.isPending} data-testid="button-save-stripe-settings">
                  {stripeSaveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                  Salvar Configurações Stripe
                </Button>
                <Button type="button" variant="outline" onClick={() => stripeTestMutation.mutate()}
                  disabled={stripeTestMutation.isPending || !stripeFormData.stripeSecretKey}
                  data-testid="button-test-stripe-connection">
                  {stripeTestMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                  Testar Conexão
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* ── MERCADO PAGO SETTINGS ─────────────────────────────────────── */}
        <Card className={cn(activeGateway !== "mercadopago" && "opacity-60")}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-[#009ee3]" />
              Configurações Mercado Pago
            </CardTitle>
            <CardDescription>
              Configure suas credenciais do Mercado Pago para pagamentos com Pix, boleto e cartão
              {activeGateway !== "mercadopago" && " (gateway inativo)"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => { e.preventDefault(); mpSaveMutation.mutate(mpFormData); }} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="mpAccessToken">Access Token</Label>
                <div className="relative">
                  <Input id="mpAccessToken" type={showMpToken ? "text" : "password"}
                    placeholder="APP_USR-..." value={mpFormData.mpAccessToken}
                    onChange={(e) => handleMpChange("mpAccessToken", e.target.value)}
                    data-testid="input-mp-access-token" />
                  <Button type="button" variant="ghost" size="icon" className="absolute right-0 top-0 h-full px-3"
                    onClick={() => setShowMpToken(!showMpToken)}>
                    {showMpToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Token de produção encontrado em{" "}
                  <a href="https://www.mercadopago.com.br/developers/panel/app" target="_blank" rel="noopener noreferrer"
                    className="text-primary underline">
                    Mercado Pago Developers
                  </a>
                  {" "}→ Credenciais de produção
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="mpPublicKey">Chave Pública (Public Key)</Label>
                <Input id="mpPublicKey" placeholder="APP_USR-..." value={mpFormData.mpPublicKey}
                  onChange={(e) => handleMpChange("mpPublicKey", e.target.value)}
                  data-testid="input-mp-public-key" />
                <p className="text-xs text-muted-foreground">Usada no frontend para inicializar o checkout do Mercado Pago</p>
              </div>

              <div className="flex gap-3 pt-4">
                <Button type="submit" disabled={mpSaveMutation.isPending} data-testid="button-save-mp-settings">
                  {mpSaveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                  Salvar Configurações MP
                </Button>
                <Button type="button" variant="outline" onClick={() => mpTestMutation.mutate()}
                  disabled={mpTestMutation.isPending || !mpFormData.mpAccessToken}
                  data-testid="button-test-mp-connection">
                  {mpTestMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                  Testar Conexão
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* ── GEMINI AI ─────────────────────────────────────────────────── */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Brain className="w-5 h-5 text-[#4285f4]" />
              Google Gemini AI
            </CardTitle>
            <CardDescription>
              Configure sua chave API do Gemini para análise de vídeos com inteligência artificial
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => { e.preventDefault(); geminiSaveMutation.mutate(geminiApiKey); }} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="geminiApiKey">Chave API (API Key)</Label>
                <div className="relative">
                  <Input
                    id="geminiApiKey"
                    type={showGeminiKey ? "text" : "password"}
                    placeholder="AIzaSy..."
                    value={geminiApiKey}
                    onChange={(e) => setGeminiApiKey(e.target.value)}
                    data-testid="input-gemini-api-key"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-full px-3"
                    onClick={() => setShowGeminiKey(!showGeminiKey)}
                  >
                    {showGeminiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Obtenha sua chave em{" "}
                  <a
                    href="https://aistudio.google.com/app/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline"
                  >
                    Google AI Studio
                  </a>
                  . Usada com o modelo <code className="bg-muted px-1 rounded text-xs">gemini-1.5-pro</code> para análise de vídeos.
                </p>
              </div>

              {geminiApiKey && (
                <div className="rounded-lg border border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-950/30 px-4 py-3 text-sm text-green-800 dark:text-green-300">
                  ✅ Chave configurada
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-2">
                <Button type="submit" disabled={geminiSaveMutation.isPending || !geminiApiKey} data-testid="button-save-gemini">
                  {geminiSaveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                  Salvar Chave Gemini
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => geminiTestMutation.mutate()}
                  disabled={geminiTestMutation.isPending || !geminiApiKey}
                  data-testid="button-test-gemini"
                >
                  {geminiTestMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                  Testar Conexão
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => geminiAnalyzeMutation.mutate()}
                  disabled={geminiAnalyzeMutation.isPending || !geminiApiKey}
                  data-testid="button-analyze-replays"
                >
                  {geminiAnalyzeMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <span className="mr-2">⚽</span>}
                  Analisar Replays Pendentes
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* ── USER LIMITS ───────────────────────────────────────────────── */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="w-5 h-5" />
              Limites por Usuário
            </CardTitle>
            <CardDescription>Configure os limites máximos de vídeos salvos, highlights e vídeos editados por usuário</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => { e.preventDefault(); limitsSaveMutation.mutate(limitsFormData); }} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="maxSavedReplays">Vídeos Salvos</Label>
                  <Input id="maxSavedReplays" type="number" min="1" max="100" placeholder="10"
                    value={limitsFormData.maxSavedReplays}
                    onChange={(e) => handleLimitsChange("maxSavedReplays", e.target.value)}
                    data-testid="input-max-saved-replays" />
                  <p className="text-xs text-muted-foreground">Máximo de replays salvos</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="maxHighlights">Highlights</Label>
                  <Input id="maxHighlights" type="number" min="1" max="50" placeholder="5"
                    value={limitsFormData.maxHighlights}
                    onChange={(e) => handleLimitsChange("maxHighlights", e.target.value)}
                    data-testid="input-max-highlights" />
                  <p className="text-xs text-muted-foreground">Máximo de highlights</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="maxEditedVideos">Vídeos Editados</Label>
                  <Input id="maxEditedVideos" type="number" min="1" max="100" placeholder="10"
                    value={limitsFormData.maxEditedVideos}
                    onChange={(e) => handleLimitsChange("maxEditedVideos", e.target.value)}
                    data-testid="input-max-edited-videos" />
                  <p className="text-xs text-muted-foreground">Máximo de vídeos editados</p>
                </div>
              </div>
              <div className="flex gap-3 pt-4">
                <Button type="submit" disabled={limitsSaveMutation.isPending} data-testid="button-save-limits">
                  {limitsSaveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                  Salvar Limites
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
