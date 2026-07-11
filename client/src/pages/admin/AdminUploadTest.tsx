import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Upload, Video, CheckCircle, XCircle, Camera, Building2, Copy, Check, Calendar } from "lucide-react";
import { AdminLayout } from "@/components/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import type { Court, Field, Camera as CameraType } from "@shared/schema";

interface CourtWithFields extends Court {
  fields: (Field & { cameras: CameraType[] })[];
}

export default function AdminUploadTest() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [selectedCourtId, setSelectedCourtId] = useState<string>("");
  const [selectedFieldId, setSelectedFieldId] = useState<string>("");
  const [selectedCameraId, setSelectedCameraId] = useState<string>("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadResult, setUploadResult] = useState<any>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [uploadDateTime, setUploadDateTime] = useState<string>(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const yyyy = now.getFullYear();
    const mm = pad(now.getMonth() + 1);
    const dd = pad(now.getDate());
    const hh = pad(now.getHours());
    const mi = pad(now.getMinutes());
    return `${yyyy}-${mm}-${dd}T${hh}:${mi}`;
  });
  
  const { data: courts } = useQuery<Court[]>({
    queryKey: ["/api/courts"],
  });

  const { data: uploadToken } = useQuery<{ token: string }>({
    queryKey: ["/api/admin/upload-token"],
  });

  const { data: selectedCourt } = useQuery<CourtWithFields>({
    queryKey: ["/api/courts", selectedCourtId],
    enabled: !!selectedCourtId,
  });

  const selectedField = selectedCourt?.fields?.find(f => f.id === selectedFieldId);
  const selectedCamera = selectedField?.cameras?.find(c => c.id === selectedCameraId);

  const uploadMutation = useMutation({
    mutationFn: async (formData: FormData) => {
      const response = await fetch("/api/public/upload-video", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${uploadToken?.token}`,
        },
        body: formData,
      });
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.message || "Erro ao fazer upload");
      }
      
      return data;
    },
    onSuccess: (data) => {
      setUploadResult(data);
      queryClient.invalidateQueries({ queryKey: ["/api/courts", selectedCourtId, "replays"] });
      toast({
        title: "Upload realizado com sucesso!",
        description: `Replay criado: ${data.replay.id}`,
      });
    },
    onError: (error: Error) => {
      setUploadResult({ error: error.message });
      toast({
        title: "Erro no upload",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const handleUpload = () => {
    if (!selectedFile || !selectedCamera || !selectedCourt) {
      toast({
        title: "Campos obrigatórios",
        description: "Selecione quadra, campo, câmera e arquivo de vídeo",
        variant: "destructive",
      });
      return;
    }

    const dateTimeStr = `${uploadDateTime.replace(/:/g, "-")}-00`;
    const extension = selectedFile.name.split(".").pop() || "mp4";
    const filename = `${selectedCamera.cameraId}--${selectedFieldId}--${dateTimeStr}.${extension}`;

    const formData = new FormData();
    formData.append("video", new File([selectedFile], filename, { type: selectedFile.type }));

    uploadMutation.mutate(formData);
  };
  
  const getFormattedDateTime = () => {
    if (!uploadDateTime) return "";
    return `${uploadDateTime.replace(/:/g, "-")}-00`;
  };

  const copyToken = async () => {
    if (uploadToken?.token) {
      await navigator.clipboard.writeText(uploadToken.token);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2000);
    }
  };

  const handleCourtChange = (courtId: string) => {
    setSelectedCourtId(courtId);
    setSelectedFieldId("");
    setSelectedCameraId("");
  };

  const handleFieldChange = (fieldId: string) => {
    setSelectedFieldId(fieldId);
    setSelectedCameraId("");
  };

  return (
    <AdminLayout>
      <div className="container mx-auto p-6 max-w-4xl">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-foreground">Teste de Upload</h1>
          <p className="text-muted-foreground">
            Teste o endpoint de upload de vídeo das câmeras
          </p>
        </div>

        <div className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Video className="w-5 h-5" />
                Token de Autenticação
              </CardTitle>
              <CardDescription>
                Use este token no header Authorization: Bearer {"{token}"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <Input
                  value={uploadToken?.token || "Carregando..."}
                  readOnly
                  className="font-mono text-sm"
                />
                <Button variant="outline" size="icon" onClick={copyToken}>
                  {copiedToken ? (
                    <Check className="w-4 h-4 text-green-600" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Upload className="w-5 h-5" />
                Simular Upload de Câmera
              </CardTitle>
              <CardDescription>
                Formato do nome: id_camera--id_campo--data_hora.mp4
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label className="flex items-center gap-1">
                    <Building2 className="w-4 h-4" />
                    Quadra
                  </Label>
                  <Select value={selectedCourtId} onValueChange={handleCourtChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione a quadra" />
                    </SelectTrigger>
                    <SelectContent>
                      {courts?.map((court) => (
                        <SelectItem key={court.id} value={court.id}>
                          {court.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Campo</Label>
                  <Select 
                    value={selectedFieldId} 
                    onValueChange={handleFieldChange}
                    disabled={!selectedCourt?.fields?.length}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o campo" />
                    </SelectTrigger>
                    <SelectContent>
                      {selectedCourt?.fields?.map((field) => (
                        <SelectItem key={field.id} value={field.id}>
                          {field.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="flex items-center gap-1">
                    <Camera className="w-4 h-4" />
                    Câmera
                  </Label>
                  <Select 
                    value={selectedCameraId} 
                    onValueChange={setSelectedCameraId}
                    disabled={!selectedField?.cameras?.length}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione a câmera" />
                    </SelectTrigger>
                    <SelectContent>
                      {selectedField?.cameras?.map((camera) => (
                        <SelectItem key={camera.id} value={camera.id}>
                          {camera.name} ({camera.cameraId})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="flex items-center gap-1">
                  <Calendar className="w-4 h-4" />
                  Data/Hora do Vídeo
                </Label>
                <Input
                  type="datetime-local"
                  value={uploadDateTime}
                  onChange={(e) => setUploadDateTime(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label>Arquivo de Vídeo</Label>
                <Input
                  type="file"
                  accept="video/*"
                  onChange={handleFileChange}
                />
                {selectedFile && (
                  <p className="text-sm text-muted-foreground">
                    Arquivo: {selectedFile.name} ({(selectedFile.size / 1024 / 1024).toFixed(2)} MB)
                  </p>
                )}
              </div>

              {selectedCamera && selectedField && (
                <div className="p-3 bg-muted rounded-lg">
                  <p className="text-sm font-medium mb-1">Nome do arquivo que será enviado:</p>
                  <code className="text-xs bg-background p-2 rounded block">
                    {selectedCamera.cameraId}--{selectedField.id}--{getFormattedDateTime()}.mp4
                  </code>
                </div>
              )}

              <Button 
                onClick={handleUpload} 
                disabled={uploadMutation.isPending || !selectedFile || !selectedCamera}
                className="w-full"
              >
                {uploadMutation.isPending ? (
                  <>Enviando...</>
                ) : (
                  <>
                    <Upload className="w-4 h-4 mr-2" />
                    Fazer Upload
                  </>
                )}
              </Button>
            </CardContent>
          </Card>

          {uploadResult && (
            <Card className={uploadResult.error ? "border-red-500" : "border-green-500"}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  {uploadResult.error ? (
                    <>
                      <XCircle className="w-5 h-5 text-red-500" />
                      Erro no Upload
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-5 h-5 text-green-500" />
                      Upload Realizado com Sucesso
                    </>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <pre className="bg-muted p-4 rounded-lg overflow-auto text-sm">
                  {JSON.stringify(uploadResult, null, 2)}
                </pre>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Documentação da API</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <h4 className="font-medium mb-2">Endpoint</h4>
                <code className="bg-muted p-2 rounded block text-sm">
                  POST /api/public/upload-video
                </code>
              </div>
              
              <div>
                <h4 className="font-medium mb-2">Headers</h4>
                <code className="bg-muted p-2 rounded block text-sm">
                  Authorization: Bearer {uploadToken?.token || "{token}"}
                </code>
              </div>

              <div>
                <h4 className="font-medium mb-2">Body (multipart/form-data)</h4>
                <code className="bg-muted p-2 rounded block text-sm">
                  video: (arquivo de vídeo com nome no formato id_camera--id_campo--data_hora.mp4)
                </code>
              </div>

              <div>
                <h4 className="font-medium mb-2">Exemplo com cURL</h4>
                <pre className="bg-muted p-3 rounded text-xs overflow-auto">
{`curl -X POST \\
  -H "Authorization: Bearer ${uploadToken?.token || "{token}"}" \\
  -F "video=@CAM001--field-id--2024-12-03T14-30-00.mp4" \\
  https://{seu-dominio}/api/public/upload-video`}
                </pre>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
}
