import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Radio } from "lucide-react";

interface LiveCameraModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courtName: string;
}

export function LiveCameraModal({ open, onOpenChange, courtName }: LiveCameraModalProps) {
  // URLs de streaming fake para demonstração
  const cameraStreams = [
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
    "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] p-0">
        <DialogHeader className="px-6 pt-6 pb-4 border-b">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 px-3 py-1 bg-red-600 rounded-full">
              <Radio className="w-3.5 h-3.5 text-white animate-pulse" />
              <span className="text-xs font-bold text-white uppercase">AO VIVO</span>
            </div>
            <DialogTitle className="text-xl font-bold">
              Câmeras - {courtName}
            </DialogTitle>
          </div>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2 p-4">
          {cameraStreams.map((streamUrl, index) => (
            <div
              key={index}
              className="relative aspect-video bg-black rounded-lg overflow-hidden border border-border"
              data-testid={`camera-stream-${index + 1}`}
            >
              <video
                src={streamUrl}
                autoPlay
                loop
                muted
                playsInline
                className="w-full h-full object-cover"
              />
              <div className="absolute top-2 left-2 px-2 py-1 bg-black/70 rounded text-xs text-white font-medium">
                Câmera {index + 1}
              </div>
              <div className="absolute top-2 right-2 flex items-center gap-1 px-2 py-1 bg-red-600/90 rounded">
                <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
                <span className="text-xs text-white font-medium">REC</span>
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
