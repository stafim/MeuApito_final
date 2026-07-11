import { useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface VideoPlayerModalProps {
  open: boolean;
  onClose: () => void;
  videoUrl: string;
  title?: string;
}

export function VideoPlayerModal({ open, onClose, videoUrl, title }: VideoPlayerModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  const authenticatedUrl = useMemo(() => {
    const token = localStorage.getItem("auth_token");
    if (!token) return videoUrl;
    const separator = videoUrl.includes("?") ? "&" : "?";
    return `${videoUrl}${separator}token=${encodeURIComponent(token)}`;
  }, [videoUrl]);

  useEffect(() => {
    if (open && videoRef.current) {
      videoRef.current.play().catch(console.error);
    }
  }, [open, videoUrl]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (open) {
      document.addEventListener("keydown", handleEscape);
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{ 
        zIndex: 99999,
        backgroundColor: "rgba(0, 0, 0, 0.95)"
      }}
      onClick={onClose}
      data-testid="video-player-modal"
    >
      <div 
        className="relative w-full max-w-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <Button
          variant="ghost"
          size="icon"
          className="absolute -top-12 right-0 text-white hover:bg-white/20"
          onClick={onClose}
          data-testid="button-close-video-modal"
        >
          <X className="w-6 h-6" />
        </Button>
        
        <video
          ref={videoRef}
          key={authenticatedUrl}
          src={authenticatedUrl}
          controls
          autoPlay
          playsInline
          className="w-full rounded-lg bg-black"
          style={{ maxHeight: "70vh" }}
          data-testid="video-player"
        />
        
        {title && (
          <p className="text-center text-white mt-3 text-sm font-medium">{title}</p>
        )}
      </div>
    </div>,
    document.body
  );
}
