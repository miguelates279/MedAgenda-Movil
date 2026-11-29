import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import authApi from "../api/auth";
import type { DataPolicyDocument } from "../api/types";

export function useDataPolicy(enabled = true) {
  const [policy, setPolicy] = useState<DataPolicyDocument | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const active = useRef(enabled);
  const mounted = useRef(true);
  active.current = enabled;

  const reload = useCallback(async () => {
    if (!active.current || !mounted.current) return null;
    const request = ++generation.current;
    const current = () =>
      mounted.current && active.current && generation.current === request;
    setLoading(true);
    setError(null);
    try {
      const value = await authApi.getDataPolicy();
      if (!current()) return null;
      setPolicy(value);
      return value;
    } catch {
      if (current())
        setError(
          "No se pudo cargar la política de tratamiento de datos. Revisa tu conexión y reintenta.",
        );
      return null;
    } finally {
      if (current()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      ++generation.current;
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      ++generation.current;
      setLoading(false);
      return;
    }
    void reload();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void reload();
    });
    return () => {
      ++generation.current;
      listener.remove();
    };
  }, [enabled, reload]);

  return { policy, loading, error, reload };
}
