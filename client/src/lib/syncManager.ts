import {
  getSyncQueue,
  removeSyncQueueItem,
  updateSyncQueueItem,
  addToSyncQueue,
  getUnsyncedSessions,
  getUnsyncedSubmissions,
  getUnsyncedChatMessages,
  getUnsyncedFaceProfiles,
  markSessionSynced,
  markSubmissionSynced,
  markChatMessageSynced,
  markFaceProfileSynced,
} from './db';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

export class SyncManager {
  private isOnline: boolean = navigator.onLine;
  private isSyncing: boolean = false;
  private syncInterval: number | null = null;
  private listeners: Set<(online: boolean) => void> = new Set();

  constructor() {
    this.setupOnlineListeners();
    this.startPeriodicSync();
  }

  private setupOnlineListeners() {
    window.addEventListener('online', () => {
      console.log('🌐 Connection restored - going online');
      this.isOnline = true;
      this.notifyListeners(true);
      this.syncAll();
    });

    window.addEventListener('offline', () => {
      console.log('📴 Connection lost - going offline');
      this.isOnline = false;
      this.notifyListeners(false);
    });
  }

  private startPeriodicSync() {
    // Sync every 30 seconds when online
    this.syncInterval = window.setInterval(() => {
      if (this.isOnline && !this.isSyncing) {
        this.syncAll();
      }
    }, 30000);
  }

  public onOnlineStatusChange(callback: (online: boolean) => void) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  private notifyListeners(online: boolean) {
    this.listeners.forEach(callback => callback(online));
  }

  public getOnlineStatus(): boolean {
    return this.isOnline;
  }

  public async syncAll(): Promise<void> {
    if (!this.isOnline || this.isSyncing) {
      console.log('⏸️ Sync skipped:', this.isOnline ? 'already syncing' : 'offline');
      return;
    }

    this.isSyncing = true;
    console.log('🔄 Starting sync...');

    try {
      // Sync in order: sessions → submissions → chat → faces
      await this.syncSessions();
      await this.syncSubmissions();
      await this.syncChatMessages();
      await this.syncFaceProfiles();
      await this.processSyncQueue();

      console.log('✅ Sync completed successfully');
    } catch (error) {
      console.error('❌ Sync failed:', error);
    } finally {
      this.isSyncing = false;
    }
  }

  private async syncSessions() {
    const unsynced = await getUnsyncedSessions();
    console.log(`📤 Syncing ${unsynced.length} sessions...`);

    for (const session of unsynced) {
      try {
        const response = await fetch(`${API_BASE_URL}/api/sessions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(session),
        });

        if (response.ok) {
          await markSessionSynced(session.id);
          console.log(`✅ Session synced: ${session.id}`);
        } else {
          console.warn(`⚠️ Failed to sync session: ${session.id}`);
        }
      } catch (error) {
        console.error(`❌ Error syncing session ${session.id}:`, error);
      }
    }
  }

  private async syncSubmissions() {
    const unsynced = await getUnsyncedSubmissions();
    console.log(`📤 Syncing ${unsynced.length} submissions...`);

    for (const submission of unsynced) {
      try {
        const response = await fetch(`${API_BASE_URL}/api/submissions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(submission),
        });

        if (response.ok) {
          await markSubmissionSynced(submission.id);
          console.log(`✅ Submission synced: ${submission.id}`);
        } else {
          console.warn(`⚠️ Failed to sync submission: ${submission.id}`);
        }
      } catch (error) {
        console.error(`❌ Error syncing submission ${submission.id}:`, error);
      }
    }
  }

  private async syncChatMessages() {
    const unsynced = await getUnsyncedChatMessages();
    console.log(`📤 Syncing ${unsynced.length} chat messages...`);

    for (const message of unsynced) {
      try {
        const response = await fetch(`${API_BASE_URL}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(message),
        });

        if (response.ok) {
          await markChatMessageSynced(message.id);
          console.log(`✅ Chat message synced: ${message.id}`);
        } else {
          console.warn(`⚠️ Failed to sync chat message: ${message.id}`);
        }
      } catch (error) {
        console.error(`❌ Error syncing chat message ${message.id}:`, error);
      }
    }
  }

  private async syncFaceProfiles() {
    const unsynced = await getUnsyncedFaceProfiles();
    console.log(`📤 Syncing ${unsynced.length} face profiles...`);

    for (const profile of unsynced) {
      try {
        const response = await fetch(`${API_BASE_URL}/api/face/enroll`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: profile.userId,
            userName: profile.userName,
            participantId: profile.participantId,
            formData: profile.formData,
            photo: profile.photo,
            faceDescriptors: profile.faceDescriptors,
            enrollmentCount: profile.enrollmentCount,
          }),
        });

        if (response.ok) {
          await markFaceProfileSynced(profile.userId);
          console.log(`✅ Face profile synced: ${profile.userId}`);
        } else {
          console.warn(`⚠️ Failed to sync face profile: ${profile.userId}`);
        }
      } catch (error) {
        console.error(`❌ Error syncing face profile ${profile.userId}:`, error);
      }
    }
  }

  private async processSyncQueue() {
    const queue = await getSyncQueue();
    console.log(`📤 Processing ${queue.length} queued items...`);

    for (const item of queue) {
      try {
        const success = await this.syncQueueItem(item);
        
        if (success) {
          await removeSyncQueueItem(item.id!);
          console.log(`✅ Queue item processed: ${item.type} ${item.operation}`);
        } else {
          // Increment retry count
          await updateSyncQueueItem(item.id!, { retries: item.retries + 1 });
          
          // Remove if too many retries
          if (item.retries >= 5) {
            console.warn(`⚠️ Queue item failed after 5 retries, removing: ${item.id}`);
            await removeSyncQueueItem(item.id!);
          }
        }
      } catch (error) {
        console.error(`❌ Error processing queue item ${item.id}:`, error);
      }
    }
  }

  private async syncQueueItem(item: any): Promise<boolean> {
    const endpoints: Record<string, string> = {
      session: '/api/sessions',
      submission: '/api/submissions',
      chat: '/api/chat',
      face: '/api/face/enroll',
    };

    const endpoint = endpoints[item.type];
    if (!endpoint) {
      console.error(`Unknown queue item type: ${item.type}`);
      return false;
    }

    try {
      const method = item.operation === 'delete' ? 'DELETE' : 'POST';
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item.data),
      });

      return response.ok;
    } catch (error) {
      console.error(`Failed to sync queue item:`, error);
      return false;
    }
  }

  public async queueOperation(type: string, operation: string, data: any) {
    await addToSyncQueue(type, operation, data);
    
    // Try to sync immediately if online
    if (this.isOnline && !this.isSyncing) {
      this.syncAll();
    }
  }

  public destroy() {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }
    this.listeners.clear();
  }
}

// Singleton instance
let syncManagerInstance: SyncManager | null = null;

export function getSyncManager(): SyncManager {
  if (!syncManagerInstance) {
    syncManagerInstance = new SyncManager();
  }
  return syncManagerInstance;
}

export function destroySyncManager() {
  if (syncManagerInstance) {
    syncManagerInstance.destroy();
    syncManagerInstance = null;
  }
}
