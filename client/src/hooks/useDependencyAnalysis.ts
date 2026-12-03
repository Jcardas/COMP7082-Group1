import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { analyzeDependencies } from '../services/api';
import type { DependencyAnalysisResult, ModItem } from '../types/consts';

/**
 * Custom React hook that analyzes modpack dependencies whenever the installed mod list changes.
 * Caches results by a sorted list of mod IDs to avoid redundant API calls, deduplicates
 * in-flight requests, and preserves the last known result as a fallback during updates.
 */
export function useDependencyAnalysis(mods: ModItem[]) {
  // Maps a canonical sorted mod-ID key to its latest dependency analysis result
  const [cache, setCache] = useState<Record<string, DependencyAnalysisResult>>({});
  // Retains the most recent analysis result so the UI doesn't flash empty while a new check runs
  const [fallbackAnalysis, setFallbackAnalysis] = useState<DependencyAnalysisResult | null>(null);
  // Loading state indicator for manual/forced dependency checks
  const [isAnalyzingDeps, setIsAnalyzingDeps] = useState<boolean>(false);

  // Tracks the cacheKey of any currently running automatic request to prevent duplicate calls
  const inFlightKeyRef = useRef<string | null>(null);

  // Build a deterministic, order-independent cache key from the current mod IDs
  const cacheKey = useMemo(
    () =>
      mods
        .map((m) => m.id)
        .slice()
        .sort()
        .join(','),
    [mods]
  );

  const cachedResult = cache[cacheKey];

  /**
   * Runs a dependency analysis check against the backend.
   * Skips the request if a cached result already exists unless `forceRefresh` is true.
   */
  const runDependencyCheck = useCallback(
    async (forceRefresh = false) => {
      if (!forceRefresh && cachedResult) {
        return;
      }

      setIsAnalyzingDeps(true);
      try {
        const result = await analyzeDependencies(mods);
        setCache((prev) => ({ ...prev, [cacheKey]: result }));
        setFallbackAnalysis(result);
      } catch (err) {
        console.error('Dependency check failed:', err);
      } finally {
        setIsAnalyzingDeps(false);
      }
    },
    [cacheKey, cachedResult, mods]
  );

  // Automatically trigger dependency analysis when the mod set changes and isn't cached or in flight
  useEffect(() => {
    if (cachedResult || inFlightKeyRef.current === cacheKey) {
      return;
    }

    let isMounted = true;
    inFlightKeyRef.current = cacheKey;

    analyzeDependencies(mods)
      .then((result) => {
        if (isMounted) {
          setCache((prev) => ({ ...prev, [cacheKey]: result }));
          setFallbackAnalysis(result);
        }
      })
      .catch((err) => {
        console.error('Dependency check failed:', err);
      })
      .finally(() => {
        if (inFlightKeyRef.current === cacheKey) {
          inFlightKeyRef.current = null;
        }
      });

    return () => {
      isMounted = false;
    };
  }, [cacheKey, cachedResult, mods]);

  return {
    depAnalysis: cachedResult ?? fallbackAnalysis,
    isAnalyzingDeps,
    // Expose a refresh handler that always bypasses the cache
    runDependencyCheck: () => runDependencyCheck(true),
  };
}
