import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { BarChart3, Calendar, CreditCard, User, DollarSign, Download, Building, MapPin, Trophy } from "lucide-react";
import { AdminLayout } from "@/components/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { SaleReport } from "@shared/schema";

const paymentMethodLabels: Record<string, string> = {
  card: "Cartão de Crédito",
  pix: "PIX",
  boleto: "Boleto",
};

function formatCurrency(value: string | number | null | undefined): string {
  if (!value) return "R$ 0,00";
  const numValue = typeof value === "string" ? parseFloat(value) : value;
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(numValue);
}

function SalesTableSkeleton() {
  return (
    <div className="space-y-3">
      {[...Array(5)].map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-10 w-full" />
        </div>
      ))}
    </div>
  );
}

export default function AdminSales() {
  const { data: sales, isLoading } = useQuery<SaleReport[]>({
    queryKey: ["/api/admin/sales"],
  });

  const totalRevenue = sales?.reduce((acc, sale) => {
    const amount = sale.amountPaid ? parseFloat(sale.amountPaid) : parseFloat(sale.plan.cost);
    return acc + amount;
  }, 0) || 0;

  const topCourts = useMemo(() => {
    if (!sales || sales.length === 0) return [];
    
    const courtStats: Record<string, { name: string; count: number; revenue: number }> = {};
    
    sales.forEach((sale) => {
      const courtName = sale.courtName || "Sem quadra";
      if (!courtStats[courtName]) {
        courtStats[courtName] = { name: courtName, count: 0, revenue: 0 };
      }
      courtStats[courtName].count += 1;
      const amount = sale.amountPaid ? parseFloat(sale.amountPaid) : parseFloat(sale.plan.cost);
      courtStats[courtName].revenue += amount;
    });
    
    return Object.values(courtStats)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [sales]);

  const exportToCSV = () => {
    if (!sales || sales.length === 0) return;

    const headers = ["Usuário", "Email", "Data/Hora", "Plano", "Valor", "Método de Pagamento", "Quadra", "Cancha"];
    const rows = sales.map((sale) => [
      `${sale.user.firstName} ${sale.user.lastName || ""}`.trim(),
      sale.user.email,
      sale.purchasedAt ? format(new Date(sale.purchasedAt), "dd/MM/yyyy HH:mm", { locale: ptBR }) : "-",
      sale.plan.name,
      formatCurrency(sale.amountPaid || sale.plan.cost),
      paymentMethodLabels[sale.paymentMethod || "card"] || sale.paymentMethod || "Cartão",
      sale.courtName || "-",
      sale.fieldName || "-",
    ]);

    const csvContent = [
      headers.join(";"),
      ...rows.map((row) => row.map((cell) => `"${cell}"`).join(";")),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `vendas_${format(new Date(), "yyyy-MM-dd")}.csv`;
    link.click();
  };

  return (
    <AdminLayout>
      <div className="container mx-auto p-6 max-w-6xl">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-foreground flex items-center gap-2">
              <BarChart3 className="w-8 h-8 text-primary" />
              Relatório de Vendas
            </h1>
            <p className="text-muted-foreground">
              Histórico de compras de planos
            </p>
          </div>
          <Button onClick={exportToCSV} disabled={!sales || sales.length === 0}>
            <Download className="w-4 h-4 mr-2" />
            Exportar CSV
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total de Vendas</CardTitle>
              <CreditCard className="w-4 h-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{sales?.length || 0}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Receita Total</CardTitle>
              <DollarSign className="w-4 h-4 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">
                {formatCurrency(totalRevenue)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Ticket Médio</CardTitle>
              <BarChart3 className="w-4 h-4 text-blue-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">
                {formatCurrency(sales && sales.length > 0 ? totalRevenue / sales.length : 0)}
              </div>
            </CardContent>
          </Card>
        </div>

        {topCourts.length > 0 && (
          <Card className="mb-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-yellow-500" />
                Top 10 Quadras por Vendas
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16">#</TableHead>
                      <TableHead>
                        <div className="flex items-center gap-2">
                          <Building className="w-4 h-4" />
                          Quadra
                        </div>
                      </TableHead>
                      <TableHead className="text-center">Vendas</TableHead>
                      <TableHead className="text-right">Receita</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {topCourts.map((court, index) => (
                      <TableRow key={court.name}>
                        <TableCell>
                          <span className={`inline-flex items-center justify-center w-8 h-8 rounded-full text-sm font-bold ${
                            index === 0 ? "bg-yellow-100 text-yellow-700" :
                            index === 1 ? "bg-gray-100 text-gray-700" :
                            index === 2 ? "bg-orange-100 text-orange-700" :
                            "bg-muted text-muted-foreground"
                          }`}>
                            {index + 1}
                          </span>
                        </TableCell>
                        <TableCell className="font-medium">{court.name}</TableCell>
                        <TableCell className="text-center">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary">
                            {court.count} {court.count === 1 ? "venda" : "vendas"}
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-medium text-green-600">
                          {formatCurrency(court.revenue)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Histórico de Vendas</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <SalesTableSkeleton />
            ) : sales && sales.length > 0 ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>
                        <div className="flex items-center gap-2">
                          <User className="w-4 h-4" />
                          Usuário
                        </div>
                      </TableHead>
                      <TableHead>
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4" />
                          Data/Hora
                        </div>
                      </TableHead>
                      <TableHead>Plano</TableHead>
                      <TableHead>
                        <div className="flex items-center gap-2">
                          <DollarSign className="w-4 h-4" />
                          Valor
                        </div>
                      </TableHead>
                      <TableHead>
                        <div className="flex items-center gap-2">
                          <CreditCard className="w-4 h-4" />
                          Método
                        </div>
                      </TableHead>
                      <TableHead>
                        <div className="flex items-center gap-2">
                          <Building className="w-4 h-4" />
                          Quadra
                        </div>
                      </TableHead>
                      <TableHead>
                        <div className="flex items-center gap-2">
                          <MapPin className="w-4 h-4" />
                          Cancha
                        </div>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sales.map((sale) => (
                      <TableRow key={sale.id}>
                        <TableCell>
                          <div>
                            <p className="font-medium">
                              {sale.user.firstName} {sale.user.lastName || ""}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {sale.user.email}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          {sale.purchasedAt
                            ? format(new Date(sale.purchasedAt), "dd/MM/yyyy 'às' HH:mm", {
                                locale: ptBR,
                              })
                            : "-"}
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary">
                            {sale.plan.name}
                          </span>
                        </TableCell>
                        <TableCell className="font-medium text-green-600">
                          {formatCurrency(sale.amountPaid || sale.plan.cost)}
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1 text-sm">
                            <CreditCard className="w-3 h-3" />
                            {paymentMethodLabels[sale.paymentMethod || "card"] || sale.paymentMethod || "Cartão"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm text-muted-foreground">
                            {sale.courtName || "-"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm text-muted-foreground">
                            {sale.fieldName || "-"}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="text-center py-12">
                <BarChart3 className="w-12 h-12 text-muted-foreground/50 mx-auto mb-3" />
                <p className="text-muted-foreground">Nenhuma venda registrada</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
