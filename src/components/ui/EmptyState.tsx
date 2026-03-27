import { ReactNode } from "react";

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export default function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="text-center py-20 animate-fade-in">
      <div className="w-16 h-16 bg-surface-2 border border-border-default rounded-2xl flex items-center justify-center mx-auto mb-4">
        <div className="text-text-tertiary">{icon}</div>
      </div>
      <h3 className="text-text-primary font-medium mb-1">{title}</h3>
      <p className="text-text-secondary text-sm mb-4">{description}</p>
      {action}
    </div>
  );
}
