import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { User, Lock, Eye, EyeOff } from "lucide-react";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient, setAuthToken } from "@/lib/queryClient";
import { loginUserSchema, type LoginUser } from "@shared/schema";

export default function Login() {
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);
  const [, setLocation] = useLocation();

  const form = useForm<LoginUser>({
    resolver: zodResolver(loginUserSchema),
    defaultValues: { email: "", password: "" },
  });

  const loginMutation = useMutation({
    mutationFn: async (data: LoginUser) => {
      const response = await apiRequest("POST", "/api/auth/login", data);
      return response.json();
    },
    onSuccess: (data: { token?: string }) => {
      if (data.token) setAuthToken(data.token);
      toast({ title: "Bem-vindo!", description: "Login realizado com sucesso!" });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      setTimeout(() => setLocation("/"), 100);
    },
    onError: (error: Error) => {
      toast({
        title: "Erro no login",
        description: error.message || "Email ou senha incorretos",
        variant: "destructive",
      });
    },
  });

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-between relative overflow-hidden"
      style={{
        backgroundImage: "url('/login-bg.jpg')",
        backgroundSize: "cover",
        backgroundPosition: "center top",
      }}
    >
      <div className="absolute inset-0 bg-black/60" />

      <div className="relative z-10 flex-1 flex items-center justify-center w-full px-5">
        <div
          className="w-full max-w-sm rounded-2xl p-7 space-y-5"
          style={{
            background: "rgba(18, 6, 38, 0.92)",
            boxShadow: "0 0 32px 6px rgba(147, 51, 234, 0.55), 0 0 0 1.5px rgba(147, 51, 234, 0.45)",
          }}
        >
          <div className="flex flex-col items-center gap-3 mb-1">
            <img
              src="/logo-meuapito-oficial.png"
              alt="MeuApito"
              className="w-32 h-32 object-contain"
              style={{ filter: "drop-shadow(0 0 14px rgba(168,85,247,0.7))" }}
            />
            <h1 className="text-2xl font-bold text-white">Faça seu Login</h1>
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit((d) => loginMutation.mutate(d))} className="space-y-4">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem className="space-y-1">
                    <FormLabel className="text-white/80 text-sm font-normal">Email/CPF</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                        <input
                          {...field}
                          type="email"
                          placeholder="seu email ou cpf"
                          data-testid="input-email"
                          className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-3 text-white placeholder:text-white/30 text-sm focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition"
                        />
                      </div>
                    </FormControl>
                    <FormMessage className="text-red-400 text-xs" />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem className="space-y-1">
                    <FormLabel className="text-white/80 text-sm font-normal">Senha</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/40" />
                        <input
                          {...field}
                          type={showPassword ? "text" : "password"}
                          placeholder="sua senha"
                          data-testid="input-password"
                          className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-11 py-3 text-white placeholder:text-white/30 text-sm focus:outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500 transition"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/70 transition"
                          data-testid="button-toggle-password"
                        >
                          {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                        </button>
                      </div>
                    </FormControl>
                    <FormMessage className="text-red-400 text-xs" />
                  </FormItem>
                )}
              />

              <button
                type="submit"
                disabled={loginMutation.isPending}
                data-testid="button-submit-login"
                className="w-full py-3 rounded-full font-bold text-sm uppercase tracking-widest text-white transition-all active:scale-95 disabled:opacity-60"
                style={{
                  background: "linear-gradient(90deg, #a855f7, #7c3aed)",
                  boxShadow: "0 4px 20px rgba(139, 92, 246, 0.45)",
                }}
              >
                {loginMutation.isPending ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Entrando...
                  </span>
                ) : (
                  "ENVIAR"
                )}
              </button>
            </form>
          </Form>

          <div className="text-center space-y-1 pt-1">
            <p className="text-white/60 text-sm">Ainda não tem conta?</p>
            <Link href="/register">
              <span
                data-testid="link-register"
                className="text-sm font-bold tracking-wider cursor-pointer"
                style={{ color: "#a855f7" }}
              >
                CRIAR CONTA
              </span>
            </Link>
          </div>
        </div>
      </div>

      <div className="relative z-10 pb-4">
        <p className="text-white/50 text-xs tracking-wide">www.meuapito.com.br</p>
      </div>
    </div>
  );
}
