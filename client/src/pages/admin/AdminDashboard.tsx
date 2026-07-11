import { useQuery } from "@tanstack/react-query";
import { Building2, Users, BarChart3 } from "lucide-react";
import { AdminLayout } from "@/components/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Court, SafeUser } from "@shared/schema";

export default function AdminDashboard() {
  const { data: courts } = useQuery<Court[]>({
    queryKey: ["/api/courts"],
  });

  const { data: users } = useQuery<SafeUser[]>({
    queryKey: ["/api/admin/users"],
  });

  const stats = [
    {
      title: "Total de Quadras",
      value: courts?.length || 0,
      icon: Building2,
      color: "text-blue-600",
    },
    {
      title: "Total de Usuários",
      value: users?.length || 0,
      icon: Users,
      color: "text-green-600",
    },
    {
      title: "Jogadores",
      value: users?.filter((u) => u.userType === "jogador").length || 0,
      icon: Users,
      color: "text-purple-600",
    },
  ];

  return (
    <AdminLayout>
      <div className="container mx-auto p-6 max-w-6xl">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground">Visão geral do sistema</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {stats.map((stat) => (
            <Card key={stat.title}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  {stat.title}
                </CardTitle>
                <stat.icon className={`w-4 h-4 ${stat.color}`} />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stat.value}</div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="mt-8">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5" />
                Bem-vindo ao Painel Admin
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">
                Use o menu lateral para gerenciar quadras e usuários do sistema.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
}
