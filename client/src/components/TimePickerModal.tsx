import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";

interface TimePickerModalProps {
  value: string;
  onChange: (time: string) => void;
  placeholder?: string;
  availableHours?: number[];
  /** When true, renders as a small text link instead of a full-width button */
  compact?: boolean;
}

export function TimePickerModal({
  value,
  onChange,
  placeholder = "Selecionar horário",
  availableHours,
  compact = false,
}: TimePickerModalProps) {
  const [open, setOpen] = useState(false);
  const [selectedHour, setSelectedHour] = useState<number | null>(() => {
    if (value) {
      const [h] = value.split(":");
      return parseInt(h);
    }
    return null;
  });
  const [selectedMinute, setSelectedMinute] = useState<number | null>(() => {
    if (value) {
      const [, m] = value.split(":");
      return parseInt(m);
    }
    return null;
  });

  useEffect(() => {
    if (value) {
      const [h, m] = value.split(":");
      setSelectedHour(parseInt(h));
      setSelectedMinute(parseInt(m));
    } else {
      setSelectedHour(null);
      setSelectedMinute(null);
    }
  }, [value]);

  const hours =
    availableHours && availableHours.length > 0
      ? availableHours.sort((a, b) => a - b)
      : Array.from({ length: 24 }, (_, i) => i);

  // Full minute options for custom time selection
  const minutes = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

  const handleConfirm = () => {
    if (selectedHour !== null && selectedMinute !== null) {
      const formattedTime = `${selectedHour.toString().padStart(2, "0")}:${selectedMinute
        .toString()
        .padStart(2, "0")}`;
      onChange(formattedTime);
      setOpen(false);
    }
  };

  const formatDisplayTime = () => {
    if (!value) return placeholder;
    const [h, m] = value.split(":");
    return `${h}:${m}`;
  };

  const trigger = compact ? (
    <button
      type="button"
      className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors underline-offset-2 hover:underline"
      data-testid="button-custom-time"
    >
      <Clock className="h-3 w-3" />
      Outro horário
    </button>
  ) : (
    <Button
      variant="outline"
      className={cn("w-full justify-start text-left font-normal", !value && "text-muted-foreground")}
    >
      <Clock className="mr-2 h-4 w-4" />
      {formatDisplayTime()}
    </Button>
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-[360px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary" />
            Horário personalizado
          </DialogTitle>
        </DialogHeader>

        <p className="text-xs text-muted-foreground -mt-1">
          Escolha o horário exato em que sua partida começou.
        </p>

        <div className="flex gap-4 py-2">
          {/* Hour column */}
          <div className="flex-1">
            <p className="text-sm font-medium mb-2 text-center text-foreground">Hora</p>
            <div className="h-52 overflow-y-auto border rounded-md">
              {hours.length > 0 ? (
                hours.map((hour) => (
                  <button
                    key={hour}
                    type="button"
                    onClick={() => setSelectedHour(hour)}
                    className={cn(
                      "w-full py-2 text-center text-sm hover:bg-accent transition-colors",
                      selectedHour === hour &&
                        "bg-primary text-primary-foreground hover:bg-primary font-semibold"
                    )}
                  >
                    {hour.toString().padStart(2, "0")}
                  </button>
                ))
              ) : (
                <p className="text-center text-muted-foreground py-4 text-sm">Sem horários</p>
              )}
            </div>
          </div>

          {/* Minute column */}
          <div className="flex-1">
            <p className="text-sm font-medium mb-2 text-center text-foreground">Minuto</p>
            <div className="h-52 overflow-y-auto border rounded-md">
              {minutes.map((minute) => (
                <button
                  key={minute}
                  type="button"
                  onClick={() => setSelectedMinute(minute)}
                  className={cn(
                    "w-full py-2 text-center text-sm hover:bg-accent transition-colors",
                    selectedMinute === minute &&
                      "bg-primary text-primary-foreground hover:bg-primary font-semibold"
                  )}
                >
                  {minute.toString().padStart(2, "0")}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Preview */}
        {selectedHour !== null && selectedMinute !== null && (
          <div className="flex items-center justify-center gap-2 rounded-lg bg-primary/10 py-2 text-sm font-semibold text-primary border border-primary/20">
            <Clock className="h-4 w-4" />
            {selectedHour.toString().padStart(2, "0")}:{selectedMinute.toString().padStart(2, "0")}
            <span className="text-xs font-normal text-muted-foreground ml-1">selecionado</span>
          </div>
        )}

        <Button
          onClick={handleConfirm}
          className="w-full"
          disabled={selectedHour === null || selectedMinute === null || hours.length === 0}
        >
          Confirmar horário
        </Button>
      </DialogContent>
    </Dialog>
  );
}
