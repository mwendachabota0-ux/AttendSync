import { openDB, DBSchema, IDBPDatabase } from 'idb';

// Define the database schema
interface AttendSyncDB extends DBSchema {
  sessions: {
    key: string;
    value: {
      id: string;
      hostId: string;
      hostName: string;
      title: string;
      description?: string;
      status: 'active' | 'ended';
      requireFaceRecognition: boolean;
      requireFormData: boolean;
      requireAvatars: boolean;
      connectedClients: any[];
      createdAt: number;
      timestamp: string;
      synced: boolean;
    };
    indexes: { 'by-status': string; 'by-synced': boolean };
  };
  submissions: {
    key: string;
    value: {
      id: string;
      sessionId: string;
      userId: string;
      userName: string;
      timestamp: string;
      data?: any;
      photo?: string;
      synced: boolean;
    };
    indexes: { 'by-session': string; 'by-synced': boolean };
  };
  chatMessages: {
    key: string;
    value: {
      id: string;
      sessionId: string;
      senderId: string;
      senderName: string;
      senderPhoto?: string;
      content: string;
      timestamp: string;
      synced: boolean;
    };
    indexes: { 'by-session': string; 'by-synced': boolean };
  };
  faceProfiles: {
    key: string;
    value: {
      userId: string;
      userName: string;
      participantId?: string;
      formData?: any;
      photo?: string;
      faceDescriptors: number[][];
      enrollmentCount: number;
      enrollmentDate: string;
      synced: boolean;
    };
    indexes: { 'by-synced': boolean };
  };
  syncQueue: {
    key: number;
    value: {
      id: number;
      type: 'session' | 'submission' | 'chat' | 'face';
      operation: 'create' | 'update' | 'delete';
      data: any;
      timestamp: number;
      retries: number;
    };
    indexes: { 'by-timestamp': number };
  };
}

const DB_NAME = 'attendsync-db';
const DB_VERSION = 1;

let dbInstance: IDBPDatabase<AttendSyncDB> | null = null;

export async function getDB(): Promise<IDBPDatabase<AttendSyncDB>> {
  if (dbInstance) return dbInstance;

  dbInstance = await openDB<AttendSyncDB>(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion, newVersion, transaction) {
      console.log(`📦 Upgrading IndexedDB from v${oldVersion} to v${newVersion}`);

      // Create sessions store
      if (!db.objectStoreNames.contains('sessions')) {
        const sessionsStore = db.createObjectStore('sessions', { keyPath: 'id' });
        sessionsStore.createIndex('by-status', 'status');
        sessionsStore.createIndex('by-synced', 'synced');
      }

      // Create submissions store
      if (!db.objectStoreNames.contains('submissions')) {
        const submissionsStore = db.createObjectStore('submissions', { keyPath: 'id' });
        submissionsStore.createIndex('by-session', 'sessionId');
        submissionsStore.createIndex('by-synced', 'synced');
      }

      // Create chat messages store
      if (!db.objectStoreNames.contains('chatMessages')) {
        const chatStore = db.createObjectStore('chatMessages', { keyPath: 'id' });
        chatStore.createIndex('by-session', 'sessionId');
        chatStore.createIndex('by-synced', 'synced');
      }

      // Create face profiles store
      if (!db.objectStoreNames.contains('faceProfiles')) {
        const facesStore = db.createObjectStore('faceProfiles', { keyPath: 'userId' });
        facesStore.createIndex('by-synced', 'synced');
      }

      // Create sync queue store
      if (!db.objectStoreNames.contains('syncQueue')) {
        const queueStore = db.createObjectStore('syncQueue', { 
          keyPath: 'id', 
          autoIncrement: true 
        });
        queueStore.createIndex('by-timestamp', 'timestamp');
      }
    },
  });

  console.log('✅ IndexedDB initialized');
  return dbInstance;
}

// Session operations
export async function saveSession(session: any) {
  const db = await getDB();
  await db.put('sessions', { ...session, synced: false });
  console.log('💾 Session saved to IndexedDB:', session.id);
}

export async function getSession(id: string) {
  const db = await getDB();
  return await db.get('sessions', id);
}

export async function getAllSessions() {
  const db = await getDB();
  return await db.getAll('sessions');
}

export async function getActiveSessions() {
  const db = await getDB();
  const index = db.transaction('sessions').store.index('by-status');
  return await index.getAll('active');
}

export async function updateSession(id: string, updates: any) {
  const db = await getDB();
  const session = await db.get('sessions', id);
  if (session) {
    await db.put('sessions', { ...session, ...updates, synced: false });
  }
}

export async function deleteSession(id: string) {
  const db = await getDB();
  await db.delete('sessions', id);
}

// Submission operations
export async function saveSubmission(submission: any) {
  const db = await getDB();
  await db.put('submissions', { ...submission, synced: false });
  console.log('💾 Submission saved to IndexedDB:', submission.id);
}

export async function getSubmissionsBySession(sessionId: string) {
  const db = await getDB();
  const index = db.transaction('submissions').store.index('by-session');
  return await index.getAll(sessionId);
}

export async function getAllSubmissions() {
  const db = await getDB();
  return await db.getAll('submissions');
}

// Chat message operations
export async function saveChatMessage(message: any) {
  const db = await getDB();
  await db.put('chatMessages', { ...message, synced: false });
  console.log('💾 Chat message saved to IndexedDB:', message.id);
}

export async function getChatMessagesBySession(sessionId: string) {
  const db = await getDB();
  const index = db.transaction('chatMessages').store.index('by-session');
  return await index.getAll(sessionId);
}

// Face profile operations
export async function saveFaceProfile(profile: any) {
  const db = await getDB();
  await db.put('faceProfiles', { ...profile, synced: false });
  console.log('💾 Face profile saved to IndexedDB:', profile.userId);
}

export async function getFaceProfile(userId: string) {
  const db = await getDB();
  return await db.get('faceProfiles', userId);
}

export async function getAllFaceProfiles() {
  const db = await getDB();
  return await db.getAll('faceProfiles');
}

// Sync queue operations
export async function addToSyncQueue(type: string, operation: string, data: any) {
  const db = await getDB();
  const queueItem = {
    type: type as any,
    operation: operation as any,
    data,
    timestamp: Date.now(),
    retries: 0,
  };
  const id = await db.add('syncQueue', queueItem);
  console.log('📤 Added to sync queue:', { id, type, operation });
  return id;
}

export async function getSyncQueue() {
  const db = await getDB();
  return await db.getAll('syncQueue');
}

export async function removeSyncQueueItem(id: number) {
  const db = await getDB();
  await db.delete('syncQueue', id);
  console.log('✅ Removed from sync queue:', id);
}

export async function updateSyncQueueItem(id: number, updates: any) {
  const db = await getDB();
  const item = await db.get('syncQueue', id);
  if (item) {
    await db.put('syncQueue', { ...item, ...updates });
  }
}

export async function clearSyncQueue() {
  const db = await getDB();
  await db.clear('syncQueue');
  console.log('🗑️ Sync queue cleared');
}

// Get unsynced items
export async function getUnsyncedSessions() {
  const db = await getDB();
  const index = db.transaction('sessions').store.index('by-synced');
  return await index.getAll(false);
}

export async function getUnsyncedSubmissions() {
  const db = await getDB();
  const index = db.transaction('submissions').store.index('by-synced');
  return await index.getAll(false);
}

export async function getUnsyncedChatMessages() {
  const db = await getDB();
  const index = db.transaction('chatMessages').store.index('by-synced');
  return await index.getAll(false);
}

export async function getUnsyncedFaceProfiles() {
  const db = await getDB();
  const index = db.transaction('faceProfiles').store.index('by-synced');
  return await index.getAll(false);
}

// Mark as synced
export async function markSessionSynced(id: string) {
  const db = await getDB();
  const session = await db.get('sessions', id);
  if (session) {
    await db.put('sessions', { ...session, synced: true });
  }
}

export async function markSubmissionSynced(id: string) {
  const db = await getDB();
  const submission = await db.get('submissions', id);
  if (submission) {
    await db.put('submissions', { ...submission, synced: true });
  }
}

export async function markChatMessageSynced(id: string) {
  const db = await getDB();
  const message = await db.get('chatMessages', id);
  if (message) {
    await db.put('chatMessages', { ...message, synced: true });
  }
}

export async function markFaceProfileSynced(userId: string) {
  const db = await getDB();
  const profile = await db.get('faceProfiles', userId);
  if (profile) {
    await db.put('faceProfiles', { ...profile, synced: true });
  }
}

// Clear all data (for testing/reset)
export async function clearAllData() {
  const db = await getDB();
  await db.clear('sessions');
  await db.clear('submissions');
  await db.clear('chatMessages');
  await db.clear('faceProfiles');
  await db.clear('syncQueue');
  console.log('🗑️ All IndexedDB data cleared');
}
