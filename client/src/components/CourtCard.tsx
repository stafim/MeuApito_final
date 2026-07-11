import { useState, useEffect } from "react";
import { Link } from "wouter";
import { MapPin, Radio, Star } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { Court } from "@shared/schema";
import { useAuth } from "@/hooks/useAuth";
import { getAuthToken } from "@/lib/queryClient";

interface CourtCardProps {
  court: Court;
}

export function CourtCard({ court }: CourtCardProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  
  const { data: savedStatus } = useQuery({
    queryKey: ["saved-court", court.id],
    queryFn: async () => {
      const token = getAuthToken();
      const res = await fetch(`/api/saved-courts/${court.id}/check`, {
        credentials: "include",
        headers: token ? { "Authorization": `Bearer ${token}` } : {},
      });
      if (!res.ok) return { isSaved: false };
      return res.json();
    },
    enabled: !!user,
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const token = getAuthToken();
      const res = await fetch("/api/saved-courts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {}),
        },
        credentials: "include",
        body: JSON.stringify({ courtId: court.id }),
      });
      if (!res.ok) throw new Error("Failed to save court");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["saved-court", court.id] });
      queryClient.invalidateQueries({ queryKey: ["saved-courts"] });
      queryClient.invalidateQueries({ queryKey: ["saved-courts-details"] });
    },
  });

  const unsaveMutation = useMutation({
    mutationFn: async () => {
      const token = getAuthToken();
      const res = await fetch(`/api/saved-courts/${court.id}`, {
        method: "DELETE",
        credentials: "include",
        headers: token ? { "Authorization": `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error("Failed to unsave court");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["saved-court", court.id] });
      queryClient.invalidateQueries({ queryKey: ["saved-courts"] });
      queryClient.invalidateQueries({ queryKey: ["saved-courts-details"] });
    },
  });

  const isSaved = savedStatus?.isSaved || false;
  const isLoading = saveMutation.isPending || unsaveMutation.isPending;

  const handleFavorite = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (!user) return;
    
    if (isSaved) {
      unsaveMutation.mutate();
    } else {
      saveMutation.mutate();
    }
  };

  return (
    <Link href={`/courts/${court.id}`}>
      <div
        data-testid={`card-court-${court.id}`}
        className="group relative overflow-hidden rounded-2xl bg-card border border-card-border hover-elevate active-elevate-2 cursor-pointer transition-transform"
      >
        <div className="aspect-video relative overflow-hidden">
          {court.thumbnailUrl ? (
            <img
              src={court.thumbnailUrl}
              alt={court.name}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
              <MapPin className="w-12 h-12 text-primary/40" />
            </div>
          )}
          
          {/* Favorite Star Button */}
          {user && (
            <button
              onClick={handleFavorite}
              disabled={isLoading}
              className="absolute top-3 left-3 w-9 h-9 flex items-center justify-center rounded-full bg-black/40 backdrop-blur-sm hover:bg-black/60 transition-colors z-10"
              aria-label={isSaved ? "Remover dos favoritos" : "Adicionar aos favoritos"}
            >
              <Star
                className={`w-5 h-5 transition-colors ${
                  isSaved 
                    ? "text-yellow-400 fill-yellow-400" 
                    : "text-white hover:text-yellow-400"
                } ${isLoading ? "opacity-50" : ""}`}
              />
            </button>
          )}
          
          {/* AO VIVO Badge */}
          <div className="absolute top-3 right-3 flex items-center gap-1.5 px-3 py-1.5 bg-red-600 rounded-full shadow-lg">
            <Radio className="w-3.5 h-3.5 text-white animate-pulse" />
            <span className="text-xs font-bold text-white uppercase tracking-wide">
              AO VIVO
            </span>
          </div>

          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 p-4">
            <h3 className="text-lg font-semibold text-white drop-shadow-md">
              {court.name}
            </h3>
            {court.location && (
              <div className="flex items-center gap-1 mt-1">
                <MapPin className="w-3 h-3 text-white/70" />
                <span className="text-xs text-white/70">{court.location}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}
