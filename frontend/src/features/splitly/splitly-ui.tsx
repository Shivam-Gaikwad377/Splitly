import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export function Section({
    title,
    children,
    action,
}: {
    title: string;
    children: ReactNode;
    action?: ReactNode;
}) {
    return (
        <section className="space-y-4 rounded-xl border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold">{title}</h2>
                {action}
            </div>
            {children}
        </section>
    );
}

export function QueryStatus({
    loading,
    error,
    reload,
}: {
    loading: boolean;
    error?: string;
    reload: () => void;
}) {
    if (loading)
        return (
            <p role="status" className="py-5 text-muted-foreground">
                Loading…
            </p>
        );
    if (error)
        return (
            <div role="alert" className="space-y-3 rounded-lg border border-destructive/30 p-4">
                <p>{error}</p>
                <Button variant="outline" onClick={reload}>
                    Try again
                </Button>
            </div>
        );
    return null;
}

export function EmptyState({ children }: { children: ReactNode }) {
    return (
        <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">
            {children}
        </p>
    );
}

export const selectClass =
    "h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring";
