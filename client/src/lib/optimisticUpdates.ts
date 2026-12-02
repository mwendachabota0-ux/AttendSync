import { useState, useCallback, useEffect } from 'react';
import { getSyncManager } from './syncManager';

export type OptimisticState<T> = {
  data: T | null;
  isLoading: boolean;
  error: Error | null;
  isPending: boolean; // True when waiting for server confirmation
};

export type OptimisticAction<T, R> = (data: T) => Promise<R>;

/**
 * Hook for optimistic updates
 * Shows changes immediately, then confirms with server
 */
export function useOptimistic<T, R = T>(
  initialData: T | null = null,
  action: OptimisticAction<T, R>
): [OptimisticState<T>, (data: T) => Promise<void>] {
  const [state, setState] = useState<OptimisticState<T>>({
    data: initialData,
    isLoading: false,
    error: null,
    isPending: false,
  });

  const execute = useCallback(
    async (data: T) => {
      // Immediately update UI (optimistic)
      setState({
        data,
        isLoading: false,
        error: null,
        isPending: true,
      });

      try {
        // Execute actual action (save to IndexedDB + sync)
        await action(data);

        // Confirm success
        setState({
          data,
          isLoading: false,
          error: null,
          isPending: false,
        });
      } catch (error) {
        // Revert on error
        setState({
          data: initialData,
          isLoading: false,
          error: error as Error,
          isPending: false,
        });
      }
    },
    [action, initialData]
  );

  return [state, execute];
}

/**
 * Hook for optimistic list updates (add/remove items)
 */
export function useOptimisticList<T extends { id: string }>(
  initialList: T[] = []
) {
  const [items, setItems] = useState<T[]>(initialList);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<Error | null>(null);

  const addItem = useCallback(
    async (item: T, saveAction: (item: T) => Promise<void>) => {
      // Optimistically add to list
      setItems((prev) => [...prev, item]);
      setPendingIds((prev) => new Set(prev).add(item.id));
      setError(null);

      try {
        // Save to backend
        await saveAction(item);

        // Confirm success
        setPendingIds((prev) => {
          const next = new Set(prev);
          next.delete(item.id);
          return next;
        });
      } catch (err) {
        // Revert on error
        setItems((prev) => prev.filter((i) => i.id !== item.id));
        setPendingIds((prev) => {
          const next = new Set(prev);
          next.delete(item.id);
          return next;
        });
        setError(err as Error);
      }
    },
    []
  );

  const removeItem = useCallback(
    async (id: string, deleteAction: (id: string) => Promise<void>) => {
      // Store item in case we need to revert
      const item = items.find((i) => i.id === id);
      if (!item) return;

      // Optimistically remove from list
      setItems((prev) => prev.filter((i) => i.id !== id));
      setPendingIds((prev) => new Set(prev).add(id));
      setError(null);

      try {
        // Delete from backend
        await deleteAction(id);

        // Confirm success
        setPendingIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      } catch (err) {
        // Revert on error
        setItems((prev) => [...prev, item]);
        setPendingIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        setError(err as Error);
      }
    },
    [items]
  );

  const updateItem = useCallback(
    async (
      id: string,
      updates: Partial<T>,
      updateAction: (id: string, updates: Partial<T>) => Promise<void>
    ) => {
      // Store original in case we need to revert
      const originalItem = items.find((i) => i.id === id);
      if (!originalItem) return;

      // Optimistically update
      setItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, ...updates } : item
        )
      );
      setPendingIds((prev) => new Set(prev).add(id));
      setError(null);

      try {
        // Update backend
        await updateAction(id, updates);

        // Confirm success
        setPendingIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      } catch (err) {
        // Revert on error
        setItems((prev) =>
          prev.map((item) => (item.id === id ? originalItem : item))
        );
        setPendingIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        setError(err as Error);
      }
    },
    [items]
  );

  const isPending = useCallback(
    (id: string) => pendingIds.has(id),
    [pendingIds]
  );

  return {
    items,
    addItem,
    removeItem,
    updateItem,
    isPending,
    error,
    hasPending: pendingIds.size > 0,
  };
}

/**
 * Hook to show sync status
 */
export function useSyncStatus() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);

  useEffect(() => {
    const syncManager = getSyncManager();

    const unsubscribe = syncManager.onOnlineStatusChange((online) => {
      setIsOnline(online);
      if (online) {
        setIsSyncing(true);
        // Simulate sync completion after a delay
        setTimeout(() => {
          setIsSyncing(false);
          setLastSyncTime(new Date());
        }, 2000);
      }
    });

    return () => unsubscribe();
  }, []);

  return {
    isOnline,
    isSyncing,
    lastSyncTime,
    syncStatus: isOnline
      ? isSyncing
        ? 'syncing'
        : 'synced'
      : 'offline',
  };
}

/**
 * Optimistic mutation wrapper
 * Provides consistent pattern for all mutations
 */
export class OptimisticMutation<T, R = void> {
  private pendingOperations = new Map<string, T>();
  private listeners = new Set<() => void>();

  constructor(
    private mutationFn: (data: T) => Promise<R>,
    private rollbackFn?: (data: T) => void
  ) {}

  async execute(id: string, data: T): Promise<R | null> {
    // Mark as pending
    this.pendingOperations.set(id, data);
    this.notifyListeners();

    try {
      // Execute mutation
      const result = await this.mutationFn(data);

      // Remove from pending
      this.pendingOperations.delete(id);
      this.notifyListeners();

      return result;
    } catch (error) {
      // Rollback if provided
      if (this.rollbackFn) {
        this.rollbackFn(data);
      }

      // Remove from pending
      this.pendingOperations.delete(id);
      this.notifyListeners();

      throw error;
    }
  }

  isPending(id: string): boolean {
    return this.pendingOperations.has(id);
  }

  getPendingCount(): number {
    return this.pendingOperations.size;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners() {
    this.listeners.forEach((listener) => listener());
  }
}

/**
 * Create optimistic mutation instance
 */
export function createOptimisticMutation<T, R = void>(
  mutationFn: (data: T) => Promise<R>,
  rollbackFn?: (data: T) => void
): OptimisticMutation<T, R> {
  return new OptimisticMutation(mutationFn, rollbackFn);
}
