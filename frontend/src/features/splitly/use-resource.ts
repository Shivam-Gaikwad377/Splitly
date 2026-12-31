import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { apiError } from "./splitly-api";

type Result<T> =
    | { load: () => Promise<T>; version: number; value: T; error?: never }
    | { load: () => Promise<T>; version: number; error: string; value?: never };

export function useResource<T>(load: () => Promise<T>) {
    const [version, setVersion] = useState(0);
    const [result, setResult] = useState<Result<T> | null>(null);
    const reload = useCallback(() => setVersion((value) => value + 1), []);
    useEffect(() => {
        let active = true;
        void load().then(
            (value) => {
                if (active) setResult({ load, version, value });
            },
            (error) => {
                if (active) setResult({ load, version, error: apiError(error) });
            },
        );
        return () => {
            active = false;
        };
    }, [load, version]);
    const current = result?.load === load && result.version === version ? result : null;
    return { data: current?.value, error: current?.error, loading: current === null, reload };
}

export function useAction(onSuccess: () => void) {
    const [busy, setBusy] = useState(false);
    const running = useRef(false);
    async function run(action: () => Promise<unknown>, message: string) {
        if (running.current) return false;
        running.current = true;
        setBusy(true);
        try {
            await action();
            toast.success(message);
            onSuccess();
            return true;
        } catch (error) {
            toast.error(apiError(error));
            return false;
        } finally {
            running.current = false;
            setBusy(false);
        }
    }
    return { busy, run };
}
