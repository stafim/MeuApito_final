import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Home, MapPin, FolderOpen, User } from "lucide-react";
import { SiWhatsapp } from "react-icons/si";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const navItems = [
  { path: "/", label: "Home", icon: Home },
  { path: "/courts", label: "Quadras", icon: MapPin },
  { path: "/library", label: "Biblioteca", icon: FolderOpen },
  { path: "/profile", label: "Perfil", icon: User },
];

const WHATSAPP_NUMBER = "5541992392227";
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}`;

export function BottomNav() {
  const [location] = useLocation();
  const [showWhatsappDialog, setShowWhatsappDialog] = useState(false);

  const handleOpenWhatsapp = () => {
    setShowWhatsappDialog(false);
    window.open(WHATSAPP_URL, "_blank", "noopener,noreferrer");
  };

  return (
    <>
      <nav className="fixed bottom-0 left-0 right-0 z-50 bg-background border-t border-border safe-area-bottom">
        <div className="flex items-center justify-around h-16 max-w-lg mx-auto px-4">
          {navItems.map((item) => {
            const isActive =
              item.path === "/"
                ? location === "/"
                : location.startsWith(item.path);
            const Icon = item.icon;

            return (
              <Link key={item.path} href={item.path}>
                <button
                  data-testid={`nav-${item.label.toLowerCase()}`}
                  className={`flex flex-col items-center justify-center gap-1 py-2 px-4 rounded-lg transition-colors ${
                    isActive
                      ? "text-primary"
                      : "text-muted-foreground hover-elevate"
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 ${isActive ? "fill-primary/20" : ""}`}
                    strokeWidth={isActive ? 2.5 : 2}
                  />
                  <span
                    className={`text-xs ${isActive ? "font-medium" : "font-normal"}`}
                  >
                    {item.label}
                  </span>
                </button>
              </Link>
            );
          })}

          <button
            data-testid="nav-fale-conosco"
            onClick={() => setShowWhatsappDialog(true)}
            className="flex flex-col items-center justify-center gap-1 py-2 px-4 rounded-lg transition-colors text-[#25D366] hover-elevate"
          >
            <SiWhatsapp className="w-5 h-5" />
            <span className="text-xs font-normal">Suporte</span>
          </button>
        </div>
      </nav>

      <Dialog open={showWhatsappDialog} onOpenChange={setShowWhatsappDialog}>
        <DialogContent className="max-w-sm mx-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <SiWhatsapp className="w-5 h-5 text-[#25D366]" />
              Fale Conosco
            </DialogTitle>
            <DialogDescription className="text-sm leading-relaxed">
              Você será direcionado ao{" "}
              <span className="font-semibold text-foreground">WhatsApp de suporte</span>{" "}
              do MeuApito.
              <br />
              <span className="text-muted-foreground mt-1 block">
                📞 +55 41 99239-2227
              </span>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex gap-2 sm:flex-row">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => setShowWhatsappDialog(false)}
            >
              Cancelar
            </Button>
            <Button
              className="flex-1 bg-[#25D366] hover:bg-[#1ebe5d] text-white"
              onClick={handleOpenWhatsapp}
            >
              <SiWhatsapp className="w-4 h-4 mr-2" />
              Abrir WhatsApp
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
