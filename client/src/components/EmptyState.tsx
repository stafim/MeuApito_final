import { LucideIcon, Inbox, Video, Bookmark } from "lucide-react";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
        <Icon className="w-8 h-8 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-medium text-foreground mb-1">{title}</h3>
      {description && (
        <p className="text-sm text-muted-foreground max-w-sm mb-4">
          {description}
        </p>
      )}
      {action}
    </div>
  );
}

export function NoReplays() {
  return (
    <EmptyState
      icon={Video}
      title="Nenhum replay encontrado"
      description="Não há replays disponíveis para este período."
    />
  );
}

export function NoSavedReplays() {
  return (
    <EmptyState
      icon={Bookmark}
      title="Nenhum replay salvo"
      description="Os replays que você salvar aparecerão aqui para fácil acesso."
    />
  );
}

export function NoCourts() {
  return (
    <EmptyState
      icon={Inbox}
      title="Nenhuma quadra disponível"
      description="Não há quadras com câmeras instaladas no momento."
    />
  );
}
