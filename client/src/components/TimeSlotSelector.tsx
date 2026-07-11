import { Clock } from "lucide-react";
import { Button } from "@/components/ui/button";

interface TimeSlotSelectorProps {
  selectedHour: number | null;
  onSelectHour: (hour: number) => void;
  availableHours: number[];
}

const ALL_HOURS = Array.from({ length: 16 }, (_, i) => i + 6); // 6:00 to 21:00

export function TimeSlotSelector({
  selectedHour,
  onSelectHour,
  availableHours,
}: TimeSlotSelectorProps) {
  const formatHour = (hour: number) => {
    return `${hour.toString().padStart(2, "0")}:00`;
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Clock className="w-4 h-4" />
        <span>Selecione um horário</span>
      </div>
      
      <div className="flex flex-wrap gap-2">
        {ALL_HOURS.map((hour) => {
          const isSelected = selectedHour === hour;
          const hasReplays = availableHours.includes(hour);

          return (
            <Button
              key={hour}
              variant={isSelected ? "default" : hasReplays ? "secondary" : "outline"}
              size="sm"
              className={`min-w-[70px] ${
                !hasReplays ? "opacity-40 cursor-not-allowed" : ""
              }`}
              onClick={() => hasReplays && onSelectHour(hour)}
              data-testid={`button-hour-${hour}`}
            >
              {formatHour(hour)}
              {hasReplays && !isSelected && (
                <span className="ml-1.5 w-2 h-2 rounded-full bg-primary" />
              )}
            </Button>
          );
        })}
      </div>

      {selectedHour !== null && (
        <p className="text-sm text-muted-foreground mt-2">
          Mostrando replays de{" "}
          <span className="font-medium text-foreground">
            {formatHour(selectedHour)} - {formatHour(selectedHour + 1)}
          </span>
        </p>
      )}
    </div>
  );
}
