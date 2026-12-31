import { useEffect, useRef, type ReactNode } from "react";

import { Button } from "@/components/ui/button";

interface ProfileFieldProps {
    label: string;
    value: string;
    detail?: ReactNode;
    actionLabel: string;
    expanded: boolean;
    panelId: string;
    onOpen?: () => void;
    children?: ReactNode;
}

/** Shared layout for the read-only information row and its inline editor. */
export function ProfileField({
    label,
    value,
    detail,
    actionLabel,
    expanded,
    panelId,
    onOpen,
    children,
}: ProfileFieldProps) {
    const actionRef = useRef<HTMLButtonElement>(null);
    const wasExpanded = useRef(false);

    useEffect(() => {
        if (wasExpanded.current && !expanded) actionRef.current?.focus();
        wasExpanded.current = expanded;
    }, [expanded]);

    return (
        <div className="space-y-4 py-4 first:pt-0 last:pb-0 sm:py-5 sm:first:pt-0 sm:last:pb-0">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                    <p className="text-sm text-muted-foreground">{label}</p>
                    <p className="break-words text-base font-medium text-foreground [overflow-wrap:anywhere]">
                        {value}
                    </p>
                    {detail}
                </div>
                {onOpen && (
                    <Button
                        ref={actionRef}
                        type="button"
                        variant="outline"
                        size="lg"
                        className="self-start sm:self-center"
                        aria-expanded={expanded}
                        aria-controls={expanded ? panelId : undefined}
                        onClick={onOpen}
                        disabled={expanded}
                    >
                        {actionLabel}
                    </Button>
                )}
            </div>
            {expanded && children}
        </div>
    );
}
