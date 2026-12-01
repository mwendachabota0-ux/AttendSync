# Phase 4: Optimistic UI - Usage Guide

## Quick Start

Optimistic UI makes your app feel instant by showing changes immediately before server confirmation.

---

## Basic Pattern

```typescript
import { useOptimistic } from '@/lib/optimisticUpdates';
import { PendingIndicator } from '@/components/PendingIndicator';

function MyComponent() {
  const [state, execute] = useOptimistic(null, async (data) => {
    // Your async action here
    return await someApi.create(data);
  });

  return (
    <div>
      <button onClick={() => execute(myData)}>
        Save
      </button>
      <PendingIndicator isPending={state.isPending} />
      {state.error && <p>Error: {state.error.message}</p>}
    </div>
  );
}
```

---

## Component Library

### PendingIndicator

Shows sync status with icons:

```typescript
import { PendingIndicator } from '@/components/PendingIndicator';

// Small inline indicator
<PendingIndicator isPending={true} size="sm" />

// Medium with success state
<PendingIndicator isPending={false} size="md" showSuccess={true} />

// Large with error
<PendingIndicator isError={true} size="lg" />
```

### PendingBadge

Compact badge for syncing state:

```typescript
import { PendingBadge } from '@/components/PendingIndicator';

<PendingBadge isPending={true} label="Saving..." />
```

### SyncStatus

Full status display:

```typescript
import { SyncStatus } from '@/components/PendingIndicator';
import { useSyncStatus } from '@/lib/optimisticUpdates';

function Header() {
  const { syncStatus, lastSyncTime } = useSyncStatus();
  
  return (
    <SyncStatus 
      status={syncStatus} 
      lastSyncTime={lastSyncTime}
      compact={false}
    />
  );
}
```

### OptimisticOverlay

Blur effect while syncing:

```typescript
import { OptimisticOverlay } from '@/components/PendingIndicator';

<OptimisticOverlay isPending={isPending}>
  <div className="card">
    {/* Your content */}
  </div>
</OptimisticOverlay>
```

---

## Common Use Cases

### 1. Creating Items

```typescript
import { useOptimistic } from '@/lib/optimisticUpdates';
import { offlineSessionApi } from '@/lib/offlineApi';

function CreateSession() {
  const [state, createSession] = useOptimistic(
    null,
    async (sessionData) => {
      return await offlineSessionApi.create(sessionData);
    }
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    await createSession({
      title: formData.title,
      hostId: userId,
      status: 'active',
    });
  };

  return (
    <form onSubmit={handleSubmit}>
      <input name="title" />
      <button disabled={state.isPending}>
        {state.isPending ? 'Creating...' : 'Create Session'}
      </button>
    </form>
  );
}
```

### 2. List Updates

```typescript
import { useOptimisticList } from '@/lib/optimisticUpdates';
import { offlineSubmissionApi } from '@/lib/offlineApi';

function CheckInList() {
  const {
    items,
    addItem,
    removeItem,
    isPending,
  } = useOptimisticList<Submission>([]);

  const handleCheckIn = async (userData) => {
    const submission = {
      id: crypto.randomUUID(),
      sessionId: currentSession.id,
      ...userData,
    };

    await addItem(submission, async (item) => {
      await offlineSubmissionApi.create(item);
    });
  };

  return (
    <ul>
      {items.map((item) => (
        <li key={item.id} className={isPending(item.id) ? 'opacity-70' : ''}>
          {item.userName}
          <PendingIndicator isPending={isPending(item.id)} />
        </li>
      ))}
    </ul>
  );
}
```

### 3. Chat Messages

```typescript
import { useOptimisticList } from '@/lib/optimisticUpdates';
import { offlineChatApi } from '@/lib/offlineApi';

function ChatBox({ sessionId }) {
  const { items: messages, addItem } = useOptimisticList([]);

  const sendMessage = async (content) => {
    const message = {
      id: crypto.randomUUID(),
      sessionId,
      senderId: userId,
      senderName: userName,
      content,
      timestamp: new Date().toISOString(),
    };

    await addItem(message, async (msg) => {
      await offlineChatApi.send(msg);
    });
  };

  return (
    <div>
      {messages.map((msg) => (
        <div key={msg.id}>
          <strong>{msg.senderName}:</strong> {msg.content}
        </div>
      ))}
      <input onSubmit={(e) => sendMessage(e.target.value)} />
    </div>
  );
}
```

### 4. Face Enrollment

```typescript
import { useOptimistic } from '@/lib/optimisticUpdates';
import { offlineFaceApi } from '@/lib/offlineApi';

function FaceEnrollment() {
  const [state, enrollFace] = useOptimistic(
    null,
    async (enrollmentData) => {
      return await offlineFaceApi.enroll(enrollmentData);
    }
  );

  const handleEnroll = async (descriptors) => {
    await enrollFace({
      userId,
      userName,
      faceDescriptors: descriptors,
      enrollmentCount: descriptors.length,
    });
  };

  return (
    <div>
      <button onClick={() => handleEnroll(capturedDescriptors)}>
        Enroll Face
      </button>
      {state.isPending && <p>Enrolling...</p>}
      {state.data && <p>✅ Enrolled successfully!</p>}
    </div>
  );
}
```

---

## Advanced Patterns

### Optimistic Mutation Class

For reusable mutations:

```typescript
import { createOptimisticMutation } from '@/lib/optimisticUpdates';
import { offlineSessionApi } from '@/lib/offlineApi';

// Create mutation once
const sessionMutation = createOptimisticMutation(
  async (session) => await offlineSessionApi.create(session),
  (session) => {
    console.log('Rollback:', session.id);
  }
);

// Use in component
function CreateSession() {
  const [pending, setPending] = useState(false);

  useEffect(() => {
    return sessionMutation.subscribe(() => {
      setPending(sessionMutation.getPendingCount() > 0);
    });
  }, []);

  const handleCreate = async () => {
    await sessionMutation.execute('session-1', sessionData);
  };

  return <button disabled={pending}>Create</button>;
}
```

### Subscribe to Optimistic Updates

Listen for all updates:

```typescript
import { subscribeToOptimisticUpdates } from '@/lib/offlineApi';

function SessionList() {
  const [sessions, setSessions] = useState([]);

  useEffect(() => {
    // Subscribe to new sessions
    const unsubscribe = subscribeToOptimisticUpdates(
      'onSessionCreated',
      (session) => {
        // Add to list immediately
        setSessions(prev => [...prev, session]);
      }
    );

    return unsubscribe;
  }, []);

  return (
    <ul>
      {sessions.map(s => <li key={s.id}>{s.title}</li>)}
    </ul>
  );
}
```

### Combining Multiple States

```typescript
function Dashboard() {
  const { syncStatus, isSyncing } = useSyncStatus();
  const [sessionState, createSession] = useOptimistic(null, createSessionAction);
  const { items: submissions, isPending } = useOptimisticList([]);

  const isAnyPending = sessionState.isPending || isSyncing || isPending;

  return (
    <div>
      <SyncStatus status={syncStatus} />
      {isAnyPending && <p>Syncing changes...</p>}
      {/* Rest of UI */}
    </div>
  );
}
```

---

## Styling Pending States

### CSS Classes

```css
/* Pending item */
.pending {
  opacity: 0.7;
  position: relative;
}

.pending::after {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  width: 8px;
  height: 8px;
  background: #3b82f6;
  border-radius: 50%;
  animation: pulse 2s infinite;
}

/* Error state */
.sync-error {
  border-left: 3px solid #ef4444;
  background: #fef2f2;
}

/* Success animation */
@keyframes slideIn {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.optimistic-item {
  animation: slideIn 0.3s ease-out;
}
```

### Tailwind Classes

```typescript
<div className={cn(
  "transition-all duration-200",
  isPending && "opacity-70 scale-98",
  isError && "border-red-500 bg-red-50",
  !isPending && !isError && "opacity-100"
)}>
  {/* Content */}
</div>
```

---

## Error Handling

### Retry Logic

```typescript
const [state, execute] = useOptimistic(null, action);
const [retryCount, setRetryCount] = useState(0);

const handleRetry = async () => {
  setRetryCount(prev => prev + 1);
  await execute(lastData);
};

return (
  <div>
    {state.error && (
      <Alert variant="destructive">
        <AlertTitle>Sync Failed</AlertTitle>
        <AlertDescription>
          {state.error.message}
          <Button onClick={handleRetry}>
            Retry {retryCount > 0 && `(${retryCount})`}
          </Button>
        </AlertDescription>
      </Alert>
    )}
  </div>
);
```

### Timeout Handling

```typescript
const executeWithTimeout = async (data, timeoutMs = 5000) => {
  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('Timeout')), timeoutMs)
  );

  const actionPromise = execute(data);

  return Promise.race([actionPromise, timeoutPromise]);
};
```

---

## Performance Tips

### Debounce Rapid Updates

```typescript
import { useDebouncedCallback } from 'use-debounce';

const debouncedUpdate = useDebouncedCallback(
  async (data) => {
    await execute(data);
  },
  500
);
```

### Batch Multiple Operations

```typescript
const [pendingOps, setPendingOps] = useState([]);

const batchExecute = async () => {
  const results = await Promise.all(
    pendingOps.map(op => execute(op))
  );
  setPendingOps([]);
  return results;
};
```

### Limit Concurrent Operations

```typescript
const [activeCount, setActiveCount] = useState(0);
const MAX_CONCURRENT = 3;

const executeIfAvailable = async (data) => {
  if (activeCount >= MAX_CONCURRENT) {
    throw new Error('Too many pending operations');
  }

  setActiveCount(prev => prev + 1);
  try {
    await execute(data);
  } finally {
    setActiveCount(prev => prev - 1);
  }
};
```

---

## Testing

### Unit Tests

```typescript
import { renderHook, act } from '@testing-library/react';
import { useOptimistic } from '@/lib/optimisticUpdates';

describe('useOptimistic', () => {
  it('shows data immediately', async () => {
    const action = jest.fn().mockResolvedValue({ id: '1' });
    const { result } = renderHook(() => useOptimistic(null, action));

    await act(async () => {
      await result.current[1]({ id: '1', name: 'Test' });
    });

    expect(result.current[0].data).toEqual({ id: '1', name: 'Test' });
  });

  it('sets pending state', async () => {
    const action = jest.fn(() => new Promise(resolve => 
      setTimeout(resolve, 100)
    ));
    const { result } = renderHook(() => useOptimistic(null, action));

    act(() => {
      result.current[1]({ id: '1' });
    });

    expect(result.current[0].isPending).toBe(true);
  });

  it('reverts on error', async () => {
    const action = jest.fn().mockRejectedValue(new Error('Failed'));
    const { result } = renderHook(() => useOptimistic(null, action));

    await act(async () => {
      try {
        await result.current[1]({ id: '1' });
      } catch {}
    });

    expect(result.current[0].data).toBeNull();
    expect(result.current[0].error).toBeTruthy();
  });
});
```

### Integration Tests

```typescript
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

test('creates session optimistically', async () => {
  render(<CreateSession />);

  const button = screen.getByText('Create Session');
  fireEvent.click(button);

  // Should show immediately
  expect(screen.getByText('My Session')).toBeInTheDocument();

  // Should show pending indicator
  expect(screen.getByLabelText('Syncing...')).toBeInTheDocument();

  // Should confirm after sync
  await waitFor(() => {
    expect(screen.getByLabelText('Synced')).toBeInTheDocument();
  });
});
```

---

## Migration Guide

### Updating Existing Code

**Before:**
```typescript
const handleCreate = async () => {
  setLoading(true);
  try {
    const result = await api.create(data);
    setData(result);
  } catch (error) {
    setError(error);
  } finally {
    setLoading(false);
  }
};
```

**After:**
```typescript
const [state, create] = useOptimistic(null, api.create);

const handleCreate = async () => {
  await create(data);
  // State management handled automatically
};
```

---

## Summary

Optimistic UI provides:
- ⚡ Instant visual feedback
- 🔄 Automatic state management
- ❌ Error handling with rollback
- 🎨 Pre-built components
- 📦 Easy integration

**Result**: App feels instant, even on slow connections!

---

*See PHASE4_COMPLETE.md for full documentation*
