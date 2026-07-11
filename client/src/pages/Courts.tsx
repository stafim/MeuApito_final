import { useQuery } from "@tanstack/react-query";
import { CourtCard } from "@/components/CourtCard";
import { CourtsGridSkeleton } from "@/components/SkeletonLoaders";
import { NoCourts } from "@/components/EmptyState";
import { ThemeToggle } from "@/components/ThemeToggle";
import { BottomNav } from "@/components/BottomNav";
import type { Court } from "@shared/schema";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useState } from "react";

export default function Courts() {
  const [searchQuery, setSearchQuery] = useState("");

  const { data: courts, isLoading } = useQuery<Court[]>({
    queryKey: ["/api/courts"],
  });

  const filteredCourts = courts?.filter(
    (court) =>
      court.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      court.location?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h1 className="text-xl font-bold text-foreground">Quadras</h1>
            <ThemeToggle />
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Buscar quadras..."
              className="pl-10 rounded-xl"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              data-testid="input-search-courts"
            />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        {isLoading ? (
          <CourtsGridSkeleton count={6} />
        ) : filteredCourts && filteredCourts.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCourts.map((court) => (
              <CourtCard key={court.id} court={court} />
            ))}
          </div>
        ) : searchQuery ? (
          <NoCourts />
        ) : (
          <NoCourts />
        )}
      </main>

      <BottomNav />
    </div>
  );
}
