"use client";

import { useEffect, useState } from "react";
import type { CatalogResult } from "./types";

export function useCatalog<T>(endpoint: string, initialItems: T[]) {
  const [items, setItems] = useState(initialItems);
  const [warning, setWarning] = useState<string>();
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function loadCatalog() {
      try {
        const response = await fetch(endpoint, {
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`Catalog request failed with status ${response.status}`);
        }

        const result = (await response.json()) as CatalogResult<T>;
        if (!Array.isArray(result.items)) {
          throw new Error("Catalog response is missing its items array");
        }

        setItems(result.items);
        setWarning(result.warning);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error(`[catalog] Could not load ${endpoint}.`, error);
        setWarning("Live catalog data could not be loaded. Showing sample titles.");
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    void loadCatalog();
    return () => controller.abort();
  }, [endpoint]);

  return { items, warning, isLoading };
}
