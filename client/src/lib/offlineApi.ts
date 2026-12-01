import {
  saveSession,
  getSession,
  getAllSessions,
  getActiveSessions,
  saveSubmission,
  getSubmissionsBySession,
  saveChatMessage,
  getChatMessagesBySession,
  saveFaceProfile,
  getFaceProfile,
  getAllFaceProfiles,
  addToSyncQueue,
} from './db';
import { getSyncManager } from './syncManager';

const API_BASE_URL = import.meta.env.VITE_API_URL || '';

// Optimistic update callbacks
type OptimisticCallback<T> = (data: T) => void;

const optimisticCallbacks = {
  onSessionCreated: [] as OptimisticCallback<any>[],
  onSubmissionCreated: [] as OptimisticCallback<any>[],
  onChatSent: [] as OptimisticCallback<any>[],
  onFaceEnrolled: [] as OptimisticCallback<any>[],
};

export function subscribeToOptimisticUpdates<T>(
  event: keyof typeof optimisticCallbacks,
  callback: OptimisticCallback<T>
): () => void {
  (optimisticCallbacks[event] as OptimisticCallback<T>[]).push(callback);
  return () => {
    const callbacks = optimisticCallbacks[event] as OptimisticCallback<T>[];
    const index = callbacks.indexOf(callback);
    if (index > -1) callbacks.splice(index, 1);
  };
}

// Helper to check if we're online
function isOnline(): boolean {
  return navigator.onLine;
}

// Helper to make API calls with offline fallback
async function apiCall<T>(
  url: string,
  options: RequestInit = {},
  offlineFallback?: () => Promise<T>
): Promise<T> {
  if (!isOnline() && offlineFallback) {
    console.log('📴 Offline - using local data');
    return offlineFallback();
  }

  try {
    const response = await fetch(`${API_BASE_URL}${url}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    return await response.json();
  } catch (error) {
    console.error('API call failed:', error);
    
    // If offline fallback exists, use it
    if (offlineFallback) {
      console.log('📴 API failed - using offline fallback');
      return offlineFallback();
    }
    
    throw error;
  }
}

// Session API with offline support
export const offlineSessionApi = {
  async create(sessionData: any) {
    const session = {
      ...sessionData,
      id: sessionData.id || crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      createdAt: Date.now(),
      synced: false,
    };

    // Trigger optimistic callbacks immediately
    optimisticCallbacks.onSessionCreated.forEach(cb => cb(session));

    // Save locally first
    await saveSession(session);

    // Try to sync if online
    if (isOnline()) {
      try {
        await fetch(`${API_BASE_URL}/api/sessions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(session),
        });
      } catch (error) {
        console.log('Failed to sync session, will retry later');
        await addToSyncQueue('session', 'create', session);
      }
    } else {
      await addToSyncQueue('session', 'create', session);
    }

    return session;
  },

  async getActive() {
    return apiCall(
      '/api/session/active',
      { method: 'GET' },
      async () => {
        const sessions = await getActiveSessions();
        return { session: sessions[0] || null };
      }
    );
  },

  async getAll() {
    return apiCall(
      '/api/sessions',
      { method: 'GET' },
      async () => {
        const sessions = await getAllSessions();
        return { sessions };
      }
    );
  },

  async getById(id: string) {
    return apiCall(
      `/api/sessions/${id}`,
      { method: 'GET' },
      async () => {
        const session = await getSession(id);
        return { session };
      }
    );
  },
};

// Submission API with offline support
export const offlineSubmissionApi = {
  async create(submissionData: any) {
    const submission = {
      ...submissionData,
      id: submissionData.id || crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      synced: false,
    };

    // Trigger optimistic callbacks immediately
    optimisticCallbacks.onSubmissionCreated.forEach(cb => cb(submission));

    // Save locally first
    await saveSubmission(submission);

    // Try to sync if online
    if (isOnline()) {
      try {
        await fetch(`${API_BASE_URL}/api/submissions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(submission),
        });
      } catch (error) {
        console.log('Failed to sync submission, will retry later');
        await addToSyncQueue('submission', 'create', submission);
      }
    } else {
      await addToSyncQueue('submission', 'create', submission);
    }

    return submission;
  },

  async getBySession(sessionId: string) {
    return apiCall(
      `/api/submissions/${sessionId}`,
      { method: 'GET' },
      async () => {
        const submissions = await getSubmissionsBySession(sessionId);
        return { submissions };
      }
    );
  },
};

// Chat API with offline support
export const offlineChatApi = {
  async send(messageData: any) {
    const message = {
      ...messageData,
      id: messageData.id || crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      synced: false,
    };

    // Trigger optimistic callbacks immediately
    optimisticCallbacks.onChatSent.forEach(cb => cb(message));

    // Save locally first
    await saveChatMessage(message);

    // Try to sync if online
    if (isOnline()) {
      try {
        await fetch(`${API_BASE_URL}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(message),
        });
      } catch (error) {
        console.log('Failed to sync chat message, will retry later');
        await addToSyncQueue('chat', 'create', message);
      }
    } else {
      await addToSyncQueue('chat', 'create', message);
    }

    return message;
  },

  async getBySession(sessionId: string) {
    return apiCall(
      `/api/chat/${sessionId}`,
      { method: 'GET' },
      async () => {
        const messages = await getChatMessagesBySession(sessionId);
        return { messages };
      }
    );
  },
};

// Face recognition API with offline support
export const offlineFaceApi = {
  async enroll(enrollmentData: any) {
    const profile = {
      userId: enrollmentData.userId,
      userName: enrollmentData.userName,
      participantId: enrollmentData.participantId,
      formData: enrollmentData.formData,
      photo: enrollmentData.photo,
      faceDescriptors: enrollmentData.faceDescriptors,
      enrollmentCount: enrollmentData.enrollmentCount || enrollmentData.faceDescriptors.length,
      enrollmentDate: new Date().toISOString(),
      synced: false,
    };

    // Trigger optimistic callbacks immediately
    optimisticCallbacks.onFaceEnrolled.forEach(cb => cb(profile));

    // Save locally first
    await saveFaceProfile(profile);

    // Try to sync if online
    if (isOnline()) {
      try {
        await fetch(`${API_BASE_URL}/api/face/enroll`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(enrollmentData),
        });
      } catch (error) {
        console.log('Failed to sync face profile, will retry later');
        await addToSyncQueue('face', 'create', profile);
      }
    } else {
      await addToSyncQueue('face', 'create', profile);
    }

    return profile;
  },

  async verify(descriptor: number[], options?: any) {
    // Face verification always tries server first for cooldown check
    if (isOnline()) {
      try {
        const response = await fetch(`${API_BASE_URL}/api/face/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ descriptor, ...options }),
        });
        return await response.json();
      } catch (error) {
        console.log('Server verification failed, using local verification');
      }
    }

    // Offline verification - check against local profiles
    const profiles = await getAllFaceProfiles();
    
    for (const profile of profiles) {
      for (const storedDescriptor of profile.faceDescriptors) {
        const distance = euclideanDistance(descriptor, storedDescriptor);
        
        if (distance < 0.6) { // Same threshold as server
          return {
            verified: true,
            confidence: Math.round((1 - distance) * 100),
            distance,
            userId: profile.userId,
            userName: profile.userName,
            message: 'Verified offline',
          };
        }
      }
    }

    return {
      verified: false,
      message: 'No matching face found',
    };
  },

  async getProfile(userId: string) {
    return apiCall(
      `/api/face/profile/${userId}`,
      { method: 'GET' },
      async () => {
        const profile = await getFaceProfile(userId);
        return { profile };
      }
    );
  },
};

// Helper function for face verification
function euclideanDistance(a: number[], b: number[]): number {
  if (a.length !== b.length) return Infinity;
  
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  
  return Math.sqrt(sum);
}

// Initialize sync manager
export function initializeOfflineSupport() {
  const syncManager = getSyncManager();
  console.log('✅ Offline support initialized');
  return syncManager;
}
