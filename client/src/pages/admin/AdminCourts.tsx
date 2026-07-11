import { useState, useEffect, useRef } from "react";
import { getAuthToken } from "@/lib/queryClient";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, Camera as CameraIcon, X, ChevronDown, ChevronUp, Upload, ImageIcon, MapPin, Gift, DollarSign, Check } from "lucide-react";
import { FieldDiagram } from "@/components/FieldDiagram";
import { AdminLayout } from "@/components/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { Court, Camera, Field, FieldType } from "@shared/schema";
import { fieldTypes } from "@shared/schema";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

const courtSchema = z.object({
  name: z.string().min(3, "Nome deve ter pelo menos 3 caracteres"),
  address: z.string().optional(),
  phone: z.string().optional(),
  responsible: z.string().optional(),
  thumbnailUrl: z.string().optional(),
});

const fieldSchema = z.object({
  name: z.string().min(2, "Nome deve ter pelo menos 2 caracteres"),
  type: z.enum(fieldTypes, {
    errorMap: () => ({ message: "Tipo de campo inválido" }),
  }),
});

const cameraSchema = z.object({
  cameraId: z.string().min(1, "ID da câmera é obrigatório"),
  name: z.string().min(2, "Nome deve ter pelo menos 2 caracteres"),
  ipAddress: z.string().regex(
    /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/,
    "IP inválido. Use formato: 192.168.1.1"
  ),
  isActive: z.string().optional(),
});

type CourtFormData = z.infer<typeof courtSchema>;
type FieldFormData = z.infer<typeof fieldSchema>;
type CameraFormData = z.infer<typeof cameraSchema>;

interface CameraWithTempId extends Partial<Camera> {
  tempId?: string;
  cameraId: string;
  name: string;
  ipAddress: string;
  isActive?: string;
  positionX?: string;
  positionY?: string;
}

interface FieldWithTempId extends Partial<Field> {
  tempId?: string;
  name: string;
  type: FieldType;
  cameras: CameraWithTempId[];
}

const fieldTypeLabels: Record<FieldType, string> = {
  futebol: "Futebol",
  volei: "Vôlei",
  basquete: "Basquete",
  squash: "Squash",
  padel: "Padel",
  beach_tennis: "Beach Tennis",
  tenis: "Tênis",
  futsal: "Futsal",
  outro: "Outro"
};

export default function AdminCourts() {
  const { toast } = useToast();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCourt, setEditingCourt] = useState<Court | null>(null);
  const [fields, setFields] = useState<FieldWithTempId[]>([]);
  const [expandedFields, setExpandedFields] = useState<Set<number>>(new Set([0]));
  const [newCamera, setNewCamera] = useState<Record<number, CameraFormData>>({});
  const [newCameraPosition, setNewCameraPosition] = useState<Record<number, { x: string; y: string }>>({});
  const [positioningCameraId, setPositioningCameraId] = useState<string | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: courts, isLoading } = useQuery<Court[]>({
    queryKey: ["/api/admin/courts"],
  });

  const form = useForm<CourtFormData>({
    resolver: zodResolver(courtSchema),
    defaultValues: {
      name: "",
      address: "",
      phone: "",
      responsible: "",
      thumbnailUrl: "",
    },
  });

  // Fetch fields and cameras when editing a court
  useEffect(() => {
    if (editingCourt) {
      const token = getAuthToken();
      fetch(`/api/admin/courts/${editingCourt.id}/fields`, {
        credentials: "include",
        headers: token ? { "Authorization": `Bearer ${token}` } : {},
      })
        .then((res) => res.json())
        .then((data) => {
          setFields(data);
          setExpandedFields(new Set(data.map((_: any, i: number) => i)));
        })
        .catch(() => setFields([]));
    }
  }, [editingCourt]);

  const createMutation = useMutation({
    mutationFn: async (data: CourtFormData) => {
      const response = await apiRequest("POST", "/api/admin/courts-with-fields", {
        court: data,
        fields: fields.map(({ id, tempId, cameras, ...field }) => ({
          field,
          cameras: cameras.map(({ id, tempId, ...camera }) => camera),
        })),
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/courts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/courts"] });
      toast({ title: "Quadra criada com sucesso!" });
      setIsDialogOpen(false);
      form.reset();
      setFields([]);
      setNewCamera({});
    },
    onError: () => {
      toast({ title: "Erro ao criar quadra", variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: CourtFormData }) => {
      const response = await apiRequest("PUT", `/api/admin/courts-with-fields/${id}`, {
        court: data,
        fields: fields.map(({ tempId, cameras, ...field }) => ({
          field,
          cameras: cameras.map(({ tempId, ...camera }) => camera),
        })),
      });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/courts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/courts"] });
      toast({ title: "Quadra atualizada com sucesso!" });
      setIsDialogOpen(false);
      setEditingCourt(null);
      form.reset();
      setFields([]);
      setNewCamera({});
    },
    onError: () => {
      toast({ title: "Erro ao atualizar quadra", variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/admin/courts/${id}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/courts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/courts"] });
      toast({ title: "Quadra deletada com sucesso!" });
    },
    onError: () => {
      toast({ title: "Erro ao deletar quadra", variant: "destructive" });
    },
  });

  const [slotPriceInputs, setSlotPriceInputs] = useState<Record<string, string>>({});

  const freeModeMutation = useMutation({
    mutationFn: async ({ id, isFreeMode }: { id: string; isFreeMode: boolean }) => {
      const response = await apiRequest("PATCH", `/api/admin/courts/${id}/free-mode`, { isFreeMode });
      return response.json();
    },
    onSuccess: (_, { isFreeMode }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/courts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/courts"] });
      toast({
        title: isFreeMode ? "Modo gratuito ativado" : "Modo gratuito desativado",
        description: isFreeMode
          ? "Todos os usuários agora têm acesso gratuito aos vídeos desta quadra."
          : "Acesso pago restaurado para esta quadra.",
      });
    },
    onError: () => {
      toast({ title: "Erro ao alterar modo gratuito", variant: "destructive" });
    },
  });

  const slotPriceMutation = useMutation({
    mutationFn: async ({ id, slotPriceCents }: { id: string; slotPriceCents: number }) => {
      const response = await apiRequest("PATCH", `/api/admin/courts/${id}/slot-price`, { slotPriceCents });
      return response.json();
    },
    onSuccess: (_, { slotPriceCents }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/courts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/courts"] });
      toast({
        title: "Preço atualizado",
        description: slotPriceCents === 0
          ? "Preço por horário removido."
          : `Preço definido: ${(slotPriceCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} por horário.`,
      });
    },
    onError: () => {
      toast({ title: "Erro ao atualizar preço", variant: "destructive" });
    },
  });

  const handleSaveSlotPrice = (courtId: string) => {
    const raw = slotPriceInputs[courtId] ?? "";
    const float = parseFloat(raw.replace(",", "."));
    const cents = isNaN(float) ? 0 : Math.round(float * 100);
    slotPriceMutation.mutate({ id: courtId, slotPriceCents: cents });
  };

  const handleImageUpload = async (file: File) => {
    setIsUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("image", file);
      
      const token = getAuthToken();
      const response = await fetch("/api/admin/upload-court-image", {
        method: "POST",
        credentials: "include",
        headers: token ? { "Authorization": `Bearer ${token}` } : {},
        body: formData,
      });
      
      if (!response.ok) {
        throw new Error("Erro ao fazer upload");
      }
      
      const data = await response.json();
      form.setValue("thumbnailUrl", data.url);
      setImagePreview(data.url);
      toast({
        title: "Imagem enviada",
        description: "A imagem foi carregada com sucesso",
      });
    } catch (error) {
      toast({
        title: "Erro no upload",
        description: "Não foi possível enviar a imagem",
        variant: "destructive",
      });
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleCreate = () => {
    setEditingCourt(null);
    form.reset({
      name: "",
      address: "",
      phone: "",
      responsible: "",
      thumbnailUrl: "",
    });
    setFields([]);
    setExpandedFields(new Set([0]));
    setNewCamera({});
    setImagePreview(null);
    setIsDialogOpen(true);
  };

  const handleEdit = (court: Court) => {
    setEditingCourt(court);
    form.reset({
      name: court.name,
      address: (court as any).address || "",
      phone: (court as any).phone || "",
      responsible: (court as any).responsible || "",
      thumbnailUrl: court.thumbnailUrl || "",
    });
    setNewCamera({});
    setImagePreview(court.thumbnailUrl || null);
    setIsDialogOpen(true);
  };

  const handleDelete = (id: string) => {
    if (confirm("Tem certeza que deseja deletar esta quadra?")) {
      deleteMutation.mutate(id);
    }
  };

  const handleAddField = () => {
    if (fields.length >= 10) {
      toast({ 
        title: "Limite atingido", 
        description: "Máximo de 10 campos por quadra",
        variant: "destructive" 
      });
      return;
    }

    const newField: FieldWithTempId = {
      tempId: `temp-field-${Date.now()}`,
      name: `Campo ${fields.length + 1}`,
      type: "futebol",
      cameras: [],
    };
    
    const newIndex = fields.length;
    setFields([...fields, newField]);
    setExpandedFields(new Set([...Array.from(expandedFields), newIndex]));
    setNewCamera({ ...newCamera, [newIndex]: { cameraId: "", name: "", ipAddress: "", isActive: "true" } });
  };

  const handleRemoveField = (index: number) => {
    if (fields.length <= 1) {
      toast({ 
        title: "Campo obrigatório", 
        description: "A quadra deve ter pelo menos 1 campo",
        variant: "destructive" 
      });
      return;
    }

    setFields(fields.filter((_, i) => i !== index));
    const newExpanded = new Set(expandedFields);
    newExpanded.delete(index);
    setExpandedFields(newExpanded);
    
    const newCameraState = { ...newCamera };
    delete newCameraState[index];
    setNewCamera(newCameraState);
  };

  const handleUpdateField = (index: number, updates: Partial<FieldWithTempId>) => {
    const updatedFields = [...fields];
    updatedFields[index] = { ...updatedFields[index], ...updates };
    setFields(updatedFields);
  };

  const handleAddCamera = (fieldIndex: number) => {
    const camera = newCamera[fieldIndex];
    if (!camera) return;

    const validation = cameraSchema.safeParse(camera);
    
    if (!validation.success) {
      const error = validation.error.errors[0];
      toast({ 
        title: "Dados inválidos", 
        description: error.message,
        variant: "destructive" 
      });
      return;
    }
    
    const field = fields[fieldIndex];
    if (field.cameras.length >= 10) {
      toast({ 
        title: "Limite atingido", 
        description: "Máximo de 10 câmeras por campo",
        variant: "destructive" 
      });
      return;
    }
    
    const position = newCameraPosition[fieldIndex] || { x: "50", y: "50" };
    const updatedFields = [...fields];
    updatedFields[fieldIndex].cameras = [
      ...updatedFields[fieldIndex].cameras,
      { 
        ...camera, 
        tempId: `temp-camera-${Date.now()}`,
        positionX: position.x,
        positionY: position.y,
      }
    ];
    setFields(updatedFields);
    setNewCamera({ ...newCamera, [fieldIndex]: { cameraId: "", name: "", ipAddress: "", isActive: "true" } });
    setNewCameraPosition({ ...newCameraPosition, [fieldIndex]: { x: "50", y: "50" } });
  };

  const handleUpdateCameraPosition = (fieldIndex: number, cameraIndex: number, x: number, y: number) => {
    const updatedFields = [...fields];
    const camera = updatedFields[fieldIndex].cameras[cameraIndex];
    updatedFields[fieldIndex].cameras[cameraIndex] = {
      ...camera,
      positionX: x.toString(),
      positionY: y.toString(),
    };
    setFields(updatedFields);
    setPositioningCameraId(null);
  };

  const handleRemoveCamera = (fieldIndex: number, cameraIndex: number) => {
    const field = fields[fieldIndex];
    if (field.cameras.length <= 1) {
      toast({ 
        title: "Câmera obrigatória", 
        description: "Cada campo deve ter pelo menos 1 câmera",
        variant: "destructive" 
      });
      return;
    }

    const updatedFields = [...fields];
    updatedFields[fieldIndex].cameras = updatedFields[fieldIndex].cameras.filter((_, i) => i !== cameraIndex);
    setFields(updatedFields);
  };

  const toggleFieldExpanded = (index: number) => {
    const newExpanded = new Set(expandedFields);
    if (newExpanded.has(index)) {
      newExpanded.delete(index);
    } else {
      newExpanded.add(index);
    }
    setExpandedFields(newExpanded);
  };

  const onSubmit = (data: CourtFormData) => {
    if (fields.length === 0) {
      toast({ 
        title: "Campos obrigatórios", 
        description: "Adicione pelo menos 1 campo",
        variant: "destructive" 
      });
      return;
    }

    for (let i = 0; i < fields.length; i++) {
      const field = fields[i];
      if (field.cameras.length === 0) {
        toast({ 
          title: "Câmeras obrigatórias", 
          description: `Campo "${field.name}" deve ter pelo menos 1 câmera`,
          variant: "destructive" 
        });
        return;
      }
    }
    
    if (editingCourt) {
      updateMutation.mutate({ id: editingCourt.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  return (
    <AdminLayout>
      <div className="container mx-auto p-6 max-w-6xl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Quadras</h1>
            <p className="text-sm text-muted-foreground">Gerencie as quadras, campos e câmeras</p>
          </div>
          <Button onClick={handleCreate} className="w-full sm:w-auto" data-testid="button-create-court">
            <Plus className="w-4 h-4 mr-2" />
            Criar Quadra
          </Button>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
          </div>
        ) : (
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome da Quadra</TableHead>
                  <TableHead>Localização</TableHead>
                  <TableHead className="text-center">
                    <div className="flex items-center justify-center gap-1">
                      <Gift className="w-3 h-3" />
                      Gratuito
                    </div>
                  </TableHead>
                  <TableHead className="text-center">
                    <div className="flex items-center justify-center gap-1">
                      <DollarSign className="w-3 h-3" />
                      Preço/Horário
                    </div>
                  </TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {courts && courts.length > 0 ? (
                  courts.map((court) => {
                    const isFree = court.isFreeMode === "true";
                    const currentPriceCents = (court as any).slotPriceCents ?? 0;
                    const priceInput = slotPriceInputs[court.id] ??
                      (currentPriceCents > 0 ? (currentPriceCents / 100).toFixed(2) : "");
                    return (
                      <TableRow key={court.id} data-testid={`row-court-${court.id}`}>
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-2">
                            {court.name}
                            {isFree && (
                              <Badge variant="secondary" className="text-xs bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                                Grátis
                              </Badge>
                            )}
                            {!isFree && currentPriceCents > 0 && (
                              <Badge variant="secondary" className="text-xs bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400">
                                {(currentPriceCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {court.location || "-"}
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center">
                            <Switch
                              checked={isFree}
                              onCheckedChange={(checked) =>
                                freeModeMutation.mutate({ id: court.id, isFreeMode: checked })
                              }
                              disabled={freeModeMutation.isPending}
                              data-testid={`switch-free-mode-${court.id}`}
                            />
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1 justify-center">
                            <span className="text-muted-foreground text-sm">R$</span>
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="0,00"
                              className="h-7 w-24 text-sm text-center px-1"
                              value={priceInput}
                              disabled={isFree}
                              onChange={(e) => setSlotPriceInputs(prev => ({ ...prev, [court.id]: e.target.value }))}
                              onKeyDown={(e) => e.key === "Enter" && handleSaveSlotPrice(court.id)}
                              data-testid={`input-slot-price-${court.id}`}
                            />
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7"
                              disabled={isFree || slotPriceMutation.isPending}
                              onClick={() => handleSaveSlotPrice(court.id)}
                              data-testid={`button-save-slot-price-${court.id}`}
                            >
                              <Check className="w-3 h-3" />
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex gap-2 justify-end">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleEdit(court)}
                              data-testid={`button-edit-court-${court.id}`}
                            >
                              <Pencil className="w-3 h-3 mr-1" />
                              Editar
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => handleDelete(court.id)}
                              data-testid={`button-delete-court-${court.id}`}
                            >
                              <Trash2 className="w-3 h-3 mr-1" />
                              Deletar
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                      Nenhuma quadra criada ainda
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </Card>
        )}

        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto" data-testid="dialog-court-form">
            <DialogHeader>
              <DialogTitle>
                {editingCourt ? "Editar Quadra" : "Nova Quadra"}
              </DialogTitle>
              <DialogDescription>
                Preencha os dados da quadra e configure os campos (1 a 10) com suas câmeras
              </DialogDescription>
            </DialogHeader>

            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <div className="space-y-4">
                  <h3 className="text-lg font-semibold">Informações da Quadra</h3>
                  
                  {editingCourt && (
                    <div className="flex items-center gap-2 p-3 bg-muted rounded-lg">
                      <span className="text-sm text-muted-foreground">ID:</span>
                      <code className="text-sm font-mono bg-background px-2 py-1 rounded" data-testid="text-court-id">
                        {editingCourt.id}
                      </code>
                    </div>
                  )}
                  
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nome*</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="Nome da quadra" data-testid="input-court-name" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="address"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Endereço Completo</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="Rua, número, bairro, cidade" data-testid="input-court-address" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="phone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Telefone</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="(XX) XXXXX-XXXX" data-testid="input-court-phone" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="responsible"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Responsável pela Quadra</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="Nome do responsável" data-testid="input-court-responsible" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="thumbnailUrl"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Imagem da Quadra</FormLabel>
                        <FormControl>
                          <div className="space-y-3">
                            <input
                              type="file"
                              ref={fileInputRef}
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  handleImageUpload(file);
                                }
                              }}
                              data-testid="input-court-thumbnail"
                            />
                            
                            {imagePreview ? (
                              <div className="relative w-full h-40 rounded-lg overflow-hidden border">
                                <img 
                                  src={imagePreview} 
                                  alt="Preview" 
                                  className="w-full h-full object-cover"
                                />
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="icon"
                                  className="absolute top-2 right-2 h-8 w-8"
                                  onClick={() => {
                                    setImagePreview(null);
                                    form.setValue("thumbnailUrl", "");
                                    if (fileInputRef.current) {
                                      fileInputRef.current.value = "";
                                    }
                                  }}
                                >
                                  <X className="w-4 h-4" />
                                </Button>
                              </div>
                            ) : (
                              <div
                                className="flex flex-col items-center justify-center w-full h-40 border-2 border-dashed rounded-lg cursor-pointer hover:bg-muted/50 transition-colors"
                                onClick={() => fileInputRef.current?.click()}
                              >
                                {isUploadingImage ? (
                                  <div className="flex flex-col items-center gap-2">
                                    <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full" />
                                    <span className="text-sm text-muted-foreground">Enviando...</span>
                                  </div>
                                ) : (
                                  <>
                                    <ImageIcon className="w-10 h-10 text-muted-foreground mb-2" />
                                    <span className="text-sm text-muted-foreground">Clique para enviar uma imagem</span>
                                    <span className="text-xs text-muted-foreground">PNG, JPG até 10MB</span>
                                  </>
                                )}
                              </div>
                            )}
                            
                            <input type="hidden" {...field} />
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <Separator />

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-lg font-semibold">Campos</h3>
                      <p className="text-sm text-muted-foreground">
                        Adicione de 1 a 10 campos
                      </p>
                    </div>
                    <Badge variant="secondary">
                      {fields.length}/10
                    </Badge>
                  </div>

                  {fields.length < 10 && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleAddField}
                      className="w-full"
                      data-testid="button-add-field"
                    >
                      <Plus className="w-4 h-4 mr-2" />
                      Adicionar Campo
                    </Button>
                  )}

                  {/* Lista de campos */}
                  <div className="space-y-3">
                    {fields.map((field, fieldIndex) => (
                      <Collapsible
                        key={field.id || field.tempId}
                        open={expandedFields.has(fieldIndex)}
                        onOpenChange={() => toggleFieldExpanded(fieldIndex)}
                      >
                        <div className="border rounded-lg" data-testid={`field-item-${fieldIndex}`}>
                          <CollapsibleTrigger asChild>
                            <div className="flex items-center justify-between p-4 cursor-pointer hover-elevate">
                              <div className="flex items-center gap-3">
                                {expandedFields.has(fieldIndex) ? (
                                  <ChevronUp className="w-4 h-4" />
                                ) : (
                                  <ChevronDown className="w-4 h-4" />
                                )}
                                <div>
                                  <p className="font-medium">
                                    {field.name}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {fieldTypeLabels[field.type]} • {field.cameras.length} câmera(s)
                                  </p>
                                </div>
                              </div>
                            </div>
                          </CollapsibleTrigger>

                          <CollapsibleContent>
                            <div className="p-4 pt-0 space-y-4">
                              {field.id && (
                                <div className="flex items-center gap-2 p-2 bg-muted rounded">
                                  <span className="text-xs text-muted-foreground">ID:</span>
                                  <code className="text-xs font-mono bg-background px-2 py-0.5 rounded" data-testid={`text-field-id-${fieldIndex}`}>
                                    {field.id}
                                  </code>
                                </div>
                              )}
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <label className="text-sm font-medium">Nome do Campo</label>
                                  <Input
                                    placeholder="Campo 1"
                                    value={field.name}
                                    onChange={(e) =>
                                      handleUpdateField(fieldIndex, { name: e.target.value })
                                    }
                                    data-testid={`input-field-name-${fieldIndex}`}
                                  />
                                </div>
                                <div>
                                  <label className="text-sm font-medium">Tipo de Campo</label>
                                  <Select
                                    value={field.type}
                                    onValueChange={(value: FieldType) =>
                                      handleUpdateField(fieldIndex, { type: value })
                                    }
                                  >
                                    <SelectTrigger data-testid={`select-field-type-${fieldIndex}`}>
                                      <SelectValue placeholder="Selecione o tipo" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {fieldTypes.map((type) => (
                                        <SelectItem key={type} value={type}>
                                          {fieldTypeLabels[type]}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                              </div>

                              <Separator />

                              <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                  <h4 className="text-sm font-medium">Câmeras</h4>
                                  <Badge variant="secondary" className="text-xs">
                                    {field.cameras.length}/10
                                  </Badge>
                                </div>

                                {/* Campo virtual para posicionamento de câmeras */}
                                <div className="bg-muted/50 rounded-lg p-3">
                                  <div className="flex items-center gap-2 mb-2">
                                    <MapPin className="w-4 h-4 text-primary" />
                                    <span className="text-xs font-medium">Posicionamento das Câmeras</span>
                                  </div>
                                  <FieldDiagram
                                    fieldType={field.type}
                                    cameras={field.cameras.map(c => ({
                                      id: c.id,
                                      tempId: c.tempId,
                                      name: c.name,
                                      positionX: c.positionX || "50",
                                      positionY: c.positionY || "50",
                                    }))}
                                    selectedCameraId={positioningCameraId}
                                    onCameraClick={(camera) => {
                                      const camId = camera.id || camera.tempId || null;
                                      setPositioningCameraId(positioningCameraId === camId ? null : camId);
                                    }}
                                    onPositionSelect={(x, y) => {
                                      if (positioningCameraId) {
                                        const cameraIndex = field.cameras.findIndex(
                                          c => (c.id || c.tempId) === positioningCameraId
                                        );
                                        if (cameraIndex !== -1) {
                                          handleUpdateCameraPosition(fieldIndex, cameraIndex, x, y);
                                        }
                                      } else {
                                        setNewCameraPosition({
                                          ...newCameraPosition,
                                          [fieldIndex]: { x: x.toString(), y: y.toString() },
                                        });
                                      }
                                    }}
                                    isEditing={true}
                                    className="max-w-xs mx-auto"
                                    pendingPosition={
                                      !positioningCameraId && newCameraPosition[fieldIndex]
                                        ? { x: parseFloat(newCameraPosition[fieldIndex].x), y: parseFloat(newCameraPosition[fieldIndex].y) }
                                        : null
                                    }
                                  />
                                  {positioningCameraId && (
                                    <p className="text-xs text-center text-primary mt-2">
                                      Clique no campo para reposicionar a câmera selecionada
                                    </p>
                                  )}
                                  {!positioningCameraId && newCameraPosition[fieldIndex] && (
                                    <p className="text-xs text-center text-muted-foreground mt-2">
                                      Nova câmera será posicionada em: X={newCameraPosition[fieldIndex].x}%, Y={newCameraPosition[fieldIndex].y}%
                                    </p>
                                  )}
                                </div>

                                {/* Lista de câmeras do campo */}
                                {field.cameras.length > 0 && (
                                  <div className="space-y-2">
                                    {field.cameras.map((camera, cameraIndex) => {
                                      const camId = camera.id || camera.tempId;
                                      const isPositioning = positioningCameraId === camId;
                                      return (
                                        <div
                                          key={camId}
                                          className={`flex items-center justify-between p-3 rounded-md transition-colors ${
                                            isPositioning ? "bg-primary/20 ring-2 ring-primary" : "bg-muted"
                                          }`}
                                          data-testid={`camera-item-${fieldIndex}-${cameraIndex}`}
                                        >
                                          <div className="flex items-center gap-3">
                                            <CameraIcon className="w-4 h-4 text-muted-foreground" />
                                            <div>
                                              <p className="font-medium text-sm">{camera.name}</p>
                                              <p className="text-xs text-muted-foreground">
                                                ID: {camera.cameraId} • {camera.ipAddress}
                                                {camera.positionX && camera.positionY && (
                                                  <span className="ml-2 text-primary">
                                                    (X:{camera.positionX}% Y:{camera.positionY}%)
                                                  </span>
                                                )}
                                              </p>
                                            </div>
                                          </div>
                                          <div className="flex items-center gap-1">
                                            <Button
                                              type="button"
                                              size="icon"
                                              variant={isPositioning ? "default" : "ghost"}
                                              onClick={() => setPositioningCameraId(isPositioning ? null : camId || null)}
                                              title="Reposicionar câmera"
                                            >
                                              <MapPin className="w-4 h-4" />
                                            </Button>
                                            <Button
                                              type="button"
                                              size="icon"
                                              variant="ghost"
                                              onClick={() => handleRemoveCamera(fieldIndex, cameraIndex)}
                                              data-testid={`button-remove-camera-${fieldIndex}-${cameraIndex}`}
                                            >
                                              <X className="w-4 h-4" />
                                            </Button>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {/* Formulário para adicionar câmera */}
                                {field.cameras.length < 10 && (
                                  <div className="border rounded-lg p-3 space-y-3">
                                    <h5 className="text-xs font-medium">Adicionar Câmera</h5>
                                    <div className="grid grid-cols-3 gap-2">
                                      <div>
                                        <label className="text-xs">ID</label>
                                        <Input
                                          placeholder="CAM001"
                                          value={newCamera[fieldIndex]?.cameraId || ""}
                                          onChange={(e) =>
                                            setNewCamera({
                                              ...newCamera,
                                              [fieldIndex]: {
                                                ...newCamera[fieldIndex],
                                                cameraId: e.target.value,
                                                name: newCamera[fieldIndex]?.name || "",
                                                ipAddress: newCamera[fieldIndex]?.ipAddress || "",
                                                isActive: "true",
                                              },
                                            })
                                          }
                                          data-testid={`input-camera-id-${fieldIndex}`}
                                        />
                                      </div>
                                      <div>
                                        <label className="text-xs">Nome</label>
                                        <Input
                                          placeholder="Câmera 1"
                                          value={newCamera[fieldIndex]?.name || ""}
                                          onChange={(e) =>
                                            setNewCamera({
                                              ...newCamera,
                                              [fieldIndex]: {
                                                ...newCamera[fieldIndex],
                                                cameraId: newCamera[fieldIndex]?.cameraId || "",
                                                name: e.target.value,
                                                ipAddress: newCamera[fieldIndex]?.ipAddress || "",
                                                isActive: "true",
                                              },
                                            })
                                          }
                                          data-testid={`input-camera-name-${fieldIndex}`}
                                        />
                                      </div>
                                      <div>
                                        <label className="text-xs">IP</label>
                                        <Input
                                          placeholder="192.168.1.1"
                                          value={newCamera[fieldIndex]?.ipAddress || ""}
                                          onChange={(e) =>
                                            setNewCamera({
                                              ...newCamera,
                                              [fieldIndex]: {
                                                ...newCamera[fieldIndex],
                                                cameraId: newCamera[fieldIndex]?.cameraId || "",
                                                name: newCamera[fieldIndex]?.name || "",
                                                ipAddress: e.target.value,
                                                isActive: "true",
                                              },
                                            })
                                          }
                                          data-testid={`input-camera-ip-${fieldIndex}`}
                                        />
                                      </div>
                                    </div>
                                    <Button
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() => handleAddCamera(fieldIndex)}
                                      className="w-full"
                                      data-testid={`button-add-camera-${fieldIndex}`}
                                    >
                                      <Plus className="w-3 h-3 mr-2" />
                                      Adicionar Câmera
                                    </Button>
                                  </div>
                                )}
                              </div>

                              <Separator />

                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                onClick={() => handleRemoveField(fieldIndex)}
                                disabled={fields.length <= 1}
                                className="w-full"
                                data-testid={`button-remove-field-${fieldIndex}`}
                              >
                                <Trash2 className="w-3 h-3 mr-2" />
                                Remover Campo
                              </Button>
                            </div>
                          </CollapsibleContent>
                        </div>
                      </Collapsible>
                    ))}
                  </div>
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsDialogOpen(false)}
                    data-testid="button-cancel-court"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    disabled={createMutation.isPending || updateMutation.isPending}
                    data-testid="button-save-court"
                  >
                    {editingCourt ? "Atualizar" : "Criar"}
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
