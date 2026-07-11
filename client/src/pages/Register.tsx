import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { 
  User, 
  Shield, 
  Building2, 
  Lock, 
  Mail, 
  Eye, 
  EyeOff,
  ArrowLeft,
  Check
} from "lucide-react";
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { ThemeToggle } from "@/components/ThemeToggle";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { registerUserSchema, type RegisterUser, type UserType } from "@shared/schema";

const userTypeOptions: {
  value: UserType;
  label: string;
  description: string;
  icon: typeof User;
  enabled: boolean;
}[] = [
  {
    value: "jogador",
    label: "Jogador",
    description: "Assista e salve seus replays favoritos",
    icon: User,
    enabled: true,
  },
  {
    value: "moderador",
    label: "Gestor do Time",
    description: "Gerencie replays e usuários",
    icon: Shield,
    enabled: false,
  },
  {
    value: "empresa",
    label: "Dono de Quadra",
    description: "Gerencie quadras e câmeras",
    icon: Building2,
    enabled: false,
  },
];

export default function Register() {
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [, setLocation] = useLocation();

  const form = useForm<RegisterUser>({
    resolver: zodResolver(registerUserSchema),
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  const registerMutation = useMutation({
    mutationFn: async (data: RegisterUser) => {
      const response = await apiRequest("POST", "/api/auth/register", data);
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Conta criada!",
        description: "Bem-vindo ao Up!",
      });
      // Invalidate auth query to trigger re-check and redirect
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      // Redirect to home page after successful registration
      setTimeout(() => setLocation("/"), 100);
    },
    onError: async (error: any) => {
      let message = "Ocorreu um erro ao criar sua conta";
      try {
        if (error.message) {
          const parsed = JSON.parse(error.message.split(": ").slice(1).join(": "));
          message = parsed.message || message;
        }
      } catch {
        message = error.message || message;
      }
      toast({
        title: "Erro ao criar conta",
        description: message,
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: RegisterUser) => {
    registerMutation.mutate(data);
  };

  // Always show "jogador" as selected (it's the only enabled option)
  const selectedUserType: UserType = "jogador";

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="flex items-center justify-between p-4 border-b border-border">
        <Link href="/">
          <Button size="icon" variant="ghost" data-testid="button-back-register">
            <ArrowLeft className="w-5 h-5" />
          </Button>
        </Link>
        <h1 className="text-lg font-bold text-foreground">Criar Conta</h1>
        <ThemeToggle />
      </header>

      <main className="flex-1 flex flex-col justify-center px-6 py-8 max-w-md mx-auto w-full">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold text-foreground mb-2">
            Bem-vindo ao Up
          </h2>
          <p className="text-muted-foreground">
            Crie sua conta para acessar todos os replays
          </p>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="space-y-4">
              <FormLabel className="text-sm font-medium">
                Tipo de Conta
              </FormLabel>
              <div className="grid grid-cols-3 gap-3">
                {userTypeOptions.map((option) => {
                  const Icon = option.icon;
                  const isSelected = selectedUserType === option.value;

                  if (!option.enabled) {
                    return (
                      <Tooltip key={option.value}>
                        <TooltipTrigger asChild>
                          <div
                            className="relative p-4 rounded-xl border border-border bg-muted/30 opacity-50 cursor-not-allowed flex flex-col items-center gap-2"
                            data-testid={`card-usertype-${option.value}`}
                          >
                            <Lock className="absolute top-2 right-2 w-3 h-3 text-muted-foreground" />
                            <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center">
                              <Icon className="w-5 h-5 text-muted-foreground" />
                            </div>
                            <span className="text-xs font-medium text-muted-foreground text-center">
                              {option.label}
                            </span>
                          </div>
                        </TooltipTrigger>
                        <TooltipContent side="bottom">
                          <p>Este tipo de conta ainda não está disponível.</p>
                        </TooltipContent>
                      </Tooltip>
                    );
                  }

                  return (
                    <div
                      key={option.value}
                      className="relative p-4 rounded-xl border-2 border-primary bg-primary/10 flex flex-col items-center gap-2"
                      data-testid={`button-usertype-${option.value}`}
                    >
                      <div className="absolute top-2 right-2 w-4 h-4 rounded-full bg-primary flex items-center justify-center">
                        <Check className="w-3 h-3 text-primary-foreground" />
                      </div>
                      <div className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-medium text-primary text-center">
                        {option.label}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground text-center">
                {userTypeOptions.find((o) => o.value === selectedUserType)?.description}
              </p>
            </div>

            <FormField
              control={form.control}
              name="fullName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nome Completo</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        {...field}
                        placeholder="Seu nome completo"
                        className="pl-10"
                        data-testid="input-fullname"
                      />
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        {...field}
                        type="email"
                        placeholder="seu@email.com"
                        className="pl-10"
                        data-testid="input-email"
                      />
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Senha</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        {...field}
                        type={showPassword ? "text" : "password"}
                        placeholder="Mínimo 6 caracteres"
                        className="pl-10 pr-10"
                        data-testid="input-password"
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
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Confirmar Senha</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        {...field}
                        type={showConfirmPassword ? "text" : "password"}
                        placeholder="Confirme sua senha"
                        className="pl-10 pr-10"
                        data-testid="input-confirm-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        data-testid="button-toggle-confirm-password"
                      >
                        {showConfirmPassword ? (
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

            <Button
              type="submit"
              className="w-full"
              size="lg"
              disabled={registerMutation.isPending}
              data-testid="button-register-submit"
            >
              {registerMutation.isPending ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" />
                  Criando conta...
                </div>
              ) : (
                "Criar Conta"
              )}
            </Button>
          </form>
        </Form>

        <div className="mt-8 text-center">
          <p className="text-sm text-muted-foreground">
            Já tem uma conta?{" "}
            <Link href="/">
              <span className="text-primary font-medium hover:underline cursor-pointer" data-testid="link-login">
                Fazer login
              </span>
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
