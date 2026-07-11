import { useState } from "react";
import { format, startOfToday, startOfYesterday, startOfWeek, subDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Calendar as CalendarIcon, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { LiveCameraModal } from "./LiveCameraModal";

export type DateFilterType = "today" | "yesterday" | "week" | "custom";

interface DateFilterProps {
  activeFilter: DateFilterType;
  customDate?: Date;
  onFilterChange: (filter: DateFilterType, customDate?: Date) => void;
  courtName?: string;
}

const filterOptions: { value: DateFilterType; label: string }[] = [
  { value: "today", label: "Hoje" },
  { value: "yesterday", label: "Ontem" },
  { value: "custom", label: "Selecionar Data" },
];

export function DateFilter({
  activeFilter,
  customDate,
  onFilterChange,
  courtName = "Quadra",
}: DateFilterProps) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [liveCameraOpen, setLiveCameraOpen] = useState(false);

  const handleFilterClick = (filter: DateFilterType) => {
    if (filter === "custom") {
      setCalendarOpen(true);
    } else {
      onFilterChange(filter);
    }
  };

  const handleDateSelect = (date: Date | undefined) => {
    if (date) {
      onFilterChange("custom", date);
      setCalendarOpen(false);
    }
  };

  return (
    <>
      <div className="flex gap-2 overflow-x-auto scrollbar-hide py-2 px-1 -mx-1">
        {/* Botão Câmera ao vivo */}
        <Button
          variant="destructive"
          size="sm"
          className="flex-shrink-0 rounded-full px-4"
          onClick={() => setLiveCameraOpen(true)}
          data-testid="button-live-camera"
        >
          <Video className="w-4 h-4 mr-1.5" />
          Câmera ao vivo
        </Button>

        {filterOptions.map((option) => {
        const isActive = activeFilter === option.value;

        if (option.value === "custom") {
          return (
            <Popover key={option.value} open={calendarOpen} onOpenChange={setCalendarOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant={isActive ? "default" : "secondary"}
                  size="sm"
                  className="flex-shrink-0 rounded-full px-4"
                  data-testid="button-filter-custom"
                >
                  <CalendarIcon className="w-4 h-4 mr-1.5" />
                  {isActive && customDate
                    ? format(customDate, "dd/MM", { locale: ptBR })
                    : option.label}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={customDate}
                  onSelect={handleDateSelect}
                  locale={ptBR}
                  disabled={(date) => date > new Date()}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          );
        }

        return (
          <Button
            key={option.value}
            variant={isActive ? "default" : "secondary"}
            size="sm"
            className="flex-shrink-0 rounded-full px-4"
            onClick={() => handleFilterClick(option.value)}
            data-testid={`button-filter-${option.value}`}
          >
            {option.label}
          </Button>
        );
      })}
      </div>

      {/* Modal de câmeras ao vivo */}
      <LiveCameraModal
        open={liveCameraOpen}
        onOpenChange={setLiveCameraOpen}
        courtName={courtName}
      />
    </>
  );
}

export function getDateRangeFromFilter(
  filter: DateFilterType,
  customDate?: Date
): { start: Date; end: Date } {
  const today = startOfToday();

  switch (filter) {
    case "today":
      return {
        start: today,
        end: new Date(),
      };
    case "yesterday":
      return {
        start: startOfYesterday(),
        end: today,
      };
    case "week":
      return {
        start: startOfWeek(today, { locale: ptBR }),
        end: new Date(),
      };
    case "custom":
      if (customDate) {
        const start = new Date(customDate);
        start.setHours(0, 0, 0, 0);
        const end = new Date(customDate);
        end.setHours(23, 59, 59, 999);
        return { start, end };
      }
      return { start: today, end: new Date() };
    default:
      return { start: today, end: new Date() };
  }
}
