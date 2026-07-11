import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { Mail, ArrowLeft, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { ThemeToggle } from "@/components/ThemeToggle";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { z } from "zod";

const emailSchema = z.object({
  email: z.string().email("Email inválido"),
});

const codeSchema = z.object({
  code: z.string().length(4, "Código deve ter 4 dígitos").regex(/^\d+$/, "Código deve conter apenas números"),
});

const passwordSchema = z.object({
  password: z.string().min(6, "Senha deve ter pelo menos 6 caracteres"),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "As senhas não coincidem",
  path: ["confirmPassword"],
});

type EmailForm = z.infer<typeof emailSchema>;
type CodeForm = z.infer<typeof codeSchema>;
type PasswordForm = z.infer<typeof passwordSchema>;

export default function ForgotPassword() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [step, setStep] = useState<"email" | "code" | "password">("email");
  const [email, setEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const emailForm = useForm<EmailForm>({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: "" },
  });

  const codeForm = useForm<CodeForm>({
    resolver: zodResolver(codeSchema),
    defaultValues: { code: "" },
  });

  const passwordForm = useForm<PasswordForm>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const sendCodeMutation = useMutation({
    mutationFn: async (data: EmailForm) => {
      const response = await apiRequest("POST", "/api/auth/forgot-password", data);
      return response.json();
    },
    onSuccess: () => {
      setEmail(emailForm.getValues().email);
      setStep("code");
      toast({
        title: "Código enviado!",
        description: "Verifique seu email para o código de 4 dígitos",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro",
        description: error.message || "Email não encontrado",
        variant: "destructive",
      });
    },
  });

  const verifyCodeMutation = useMutation({
    mutationFn: async (data: CodeForm) => {
      const response = await apiRequest("POST", "/api/auth/verify-reset-code", {
        email,
        code: data.code,
      });
      return response.json();
    },
    onSuccess: () => {
      setStep("password");
      toast({
        title: "Código verificado!",
        description: "Agora você pode definir uma nova senha",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro",
        description: error.message || "Código inválido ou expirado",
        variant: "destructive",
      });
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: async (data: PasswordForm) => {
      const response = await apiRequest("POST", "/api/auth/reset-password", {
        email,
        code: codeForm.getValues().code,
        password: data.password,
      });
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Sucesso!",
        description: "Senha redefinida com sucesso. Você será redirecionado para o login...",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      setTimeout(() => setLocation("/"), 1500);
    },
    onError: (error: Error) => {
      toast({
        title: "Erro",
        description: error.message || "Erro ao redefinir senha",
        variant: "destructive",
      });
    },
  });

  return (
    <div className="h-screen bg-background flex flex-col overflow-hidden">
      <header className="bg-background/80 backdrop-blur-md border-b border-border">
        <div className="max-w-lg mx-auto px-4 py-2 flex items-center justify-between">
          <Link href="/login">
            <Button variant="ghost" size="icon" data-testid="button-back">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4">
        <div className="w-full max-w-sm space-y-4">
          <div className="text-center space-y-1">
            <div className="inline-flex items-center justify-center mb-2">
              <img src="/logo-up.png" alt="UP Sports" className="w-24 h-24 object-contain" />
            </div>
            <h1 className="text-2xl font-bold text-foreground">
              {step === "email" && "Recuperar Senha"}
              {step === "code" && "Verificar Código"}
              {step === "password" && "Nova Senha"}
            </h1>
            <p className="text-sm text-muted-foreground">
              {step === "email" && "Digite seu email para receber um código"}
              {step === "code" && "Digite o código de 4 dígitos enviado para seu email"}
              {step === "password" && "Defina uma nova senha para sua conta"}
            </p>
          </div>

          {/* Step 1: Email */}
          {step === "email" && (
            <Form {...emailForm}>
              <form onSubmit={emailForm.handleSubmit((data) => sendCodeMutation.mutate(data))} className="space-y-3">
                <FormField
                  control={emailForm.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-sm">Email</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <Input
                            {...field}
                            type="email"
                            placeholder="seu@email.com"
                            className="pl-9 h-9"
                            data-testid="input-forgot-email"
                          />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button
                  type="submit"
                  className="w-full rounded-xl"
                  disabled={sendCodeMutation.isPending}
                  data-testid="button-send-code"
                >
                  {sendCodeMutation.isPending ? (
                    <div className="flex items-center gap-2">
                      <div className="animate-spin w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full" />
                      <span>Enviando...</span>
                    </div>
                  ) : (
                    "Enviar Código"
                  )}
                </Button>
              </form>
            </Form>
          )}

          {/* Step 2: Code */}
          {step === "code" && (
            <Form {...codeForm}>
              <form onSubmit={codeForm.handleSubmit((data) => verifyCodeMutation.mutate(data))} className="space-y-3">
                <FormField
                  control={codeForm.control}
                  name="code"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-sm">Código de 4 Dígitos</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="text"
                          placeholder="0000"
                          className="text-center text-xl tracking-widest h-9"
                          maxLength={4}
                          data-testid="input-reset-code"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full rounded-xl"
                    onClick={() => setStep("email")}
                    data-testid="button-back-to-email"
                  >
                    Voltar
                  </Button>
                  <Button
                    type="submit"
                    className="w-full rounded-xl"
                    disabled={verifyCodeMutation.isPending}
                    data-testid="button-verify-code"
                  >
                    {verifyCodeMutation.isPending ? (
                      <div className="flex items-center gap-2">
                        <div className="animate-spin w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full" />
                        <span>Verificando...</span>
                      </div>
                    ) : (
                      "Verificar"
                    )}
                  </Button>
                </div>
              </form>
            </Form>
          )}

          {/* Step 3: Password */}
          {step === "password" && (
            <Form {...passwordForm}>
              <form onSubmit={passwordForm.handleSubmit((data) => resetPasswordMutation.mutate(data))} className="space-y-3">
                <FormField
                  control={passwordForm.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-sm">Nova Senha</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Input
                            {...field}
                            type={showPassword ? "text" : "password"}
                            placeholder="Sua nova senha"
                            className="pr-9 h-9"
                            data-testid="input-new-password"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                            data-testid="button-toggle-password"
                          >
                            {showPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={passwordForm.control}
                  name="confirmPassword"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-sm">Confirmar Senha</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type={showPassword ? "text" : "password"}
                          placeholder="Confirme sua nova senha"
                          className="h-9"
                          data-testid="input-confirm-password"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full rounded-xl"
                    onClick={() => setStep("code")}
                    data-testid="button-back-to-code"
                  >
                    Voltar
                  </Button>
                  <Button
                    type="submit"
                    className="w-full rounded-xl"
                    disabled={resetPasswordMutation.isPending}
                    data-testid="button-reset-password"
                  >
                    {resetPasswordMutation.isPending ? (
                      <div className="flex items-center gap-2">
                        <div className="animate-spin w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full" />
                        <span>Redefinindo...</span>
                      </div>
                    ) : (
                      "Redefinir Senha"
                    )}
                  </Button>
                </div>
              </form>
            </Form>
          )}
        </div>
      </main>
    </div>
  );
}
