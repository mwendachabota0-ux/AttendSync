import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../client/src/lib/supabase';

export class SupabaseStorage {
  private supabase: SupabaseClient<Database>;

  constructor() {
    const supabaseUrl = process.env.VITE_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error('Supabase credentials are required for SupabaseStorage');
    }

    this.supabase = createClient<Database>(supabaseUrl, supabaseServiceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  // --- Users ---
  async createUser(data: { username: string; password: string }) {
    const { data: user, error } = await this.supabase
      .from('users')
      .insert({ username: data.username, password: data.password })
      .select()
      .single();

    if (error) throw error;
    return user;
  }

  async getUserByUsername(username: string) {
    const { data, error } = await this.supabase
      .from('users')
      .select('*')
      .eq('username', username)
      .single();

    if (error && error.code !== 'PGRST116') throw error; // PGRST116 = not found
    return data;
  }

  async getUser(id: string) {
    const { data, error } = await this.supabase
      .from('users')
      .select('*')
      .eq('id', id)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return data;
  }

  async searchUsers(query: string) {
    const { data, error } = await this.supabase
      .from('users')
      .select('*')
      .ilike('username', `%${query}%`)
      .limit(10);

    if (error) throw error;
    return data || [];
  }

  // --- Sessions ---
  async insertSession(session: any) {
    const { data, error } = await this.supabase
      .from('sessions')
      .insert({
        id: session.id,
        host_id: session.hostId,
        host_name: session.hostName,
        status: session.status,
        form_schema: session.formSchema || '{}',
        connected_clients: session.connectedClients || '[]',
        start_time: session.startTime,
        late_threshold: session.lateThreshold,
        require_profile_picture: session.requireProfilePicture,
        allow_avatars: session.allowAvatars,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getSession(id: string) {
    const { data, error } = await this.supabase
      .from('sessions')
      .select('*')
      .eq('id', id)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return data;
  }

  async updateSession(id: string, updates: any) {
    const { data, error } = await this.supabase
      .from('sessions')
      .update({
        status: updates.status,
        form_schema: updates.formSchema,
        connected_clients: updates.connectedClients,
        start_time: updates.startTime,
        late_threshold: updates.lateThreshold,
        require_profile_picture: updates.requireProfilePicture,
        allow_avatars: updates.allowAvatars,
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getSessionsByHost(hostId: string) {
    const { data, error } = await this.supabase
      .from('sessions')
      .select('*')
      .eq('host_id', hostId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  }

  async getActiveSession() {
    const { data, error } = await this.supabase
      .from('sessions')
      .select('*')
      .in('status', ['active', 'paused'])
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return data;
  }

  async setActiveSession(session: any) {
    // Upsert session
    const { error } = await this.supabase
      .from('sessions')
      .upsert({
        id: session.id,
        host_id: session.hostId,
        host_name: session.hostName,
        status: session.status,
        form_schema: session.formSchema || '{}',
        connected_clients: session.connectedClients || '[]',
        start_time: session.startTime,
        late_threshold: session.lateThreshold,
        require_profile_picture: session.requireProfilePicture,
        allow_avatars: session.allowAvatars,
      });

    if (error) throw error;
  }

  async clearActiveSession(sessionId: string) {
    const { error } = await this.supabase
      .from('sessions')
      .update({ status: 'closed' })
      .eq('id', sessionId);

    if (error) throw error;
  }

  // --- Submissions ---
  async insertSubmission(submission: any) {
    const { data, error } = await this.supabase
      .from('submissions')
      .insert({
        id: submission.id,
        session_id: submission.sessionId,
        client_id: submission.clientId,
        client_name: submission.clientName,
        timestamp: submission.timestamp,
        data: submission.data || '{}',
        photo: submission.photo,
        face_verified: submission.faceVerified,
        status: submission.status,
        manual_override: submission.manualOverride,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getSubmissions(sessionId: string) {
    const { data, error } = await this.supabase
      .from('submissions')
      .select('*')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  }

  async updateSubmission(id: string, updates: any) {
    const { data, error } = await this.supabase
      .from('submissions')
      .update({
        status: updates.status,
        manual_override: updates.manualOverride,
        face_verified: updates.faceVerified,
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  // --- Chat Messages ---
  async insertChatMessage(message: any) {
    const { data, error } = await this.supabase
      .from('chat_messages')
      .insert({
        id: message.id,
        session_id: message.sessionId,
        sender_id: message.senderId,
        sender_name: message.senderName,
        sender_photo: message.senderPhoto,
        content: message.content,
        timestamp: message.timestamp,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  async getChatMessages(sessionId: string) {
    const { data, error } = await this.supabase
      .from('chat_messages')
      .select('*')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true });

    if (error) throw error;
    return data || [];
  }

  // --- Face Recognition ---
  async upsertFaceProfile(profile: any) {
    const { data, error } = await this.supabase
      .from('registered_faces')
      .upsert({
        user_id: profile.userId,
        user_name: profile.userName,
        participant_id: profile.participantId,
        form_data: profile.formData,
        photo: profile.photo,
        face_encodings: JSON.stringify(profile.faceDescriptors),
        enrollment_date: profile.enrollmentDate,
        enrollment_count: profile.enrollmentCount || 0,
      })
      .select()
      .single();

    if (error) throw error;
    
    return {
      userId: data.user_id,
      userName: data.user_name,
      participantId: data.participant_id,
      formData: data.form_data,
      photo: data.photo,
      faceDescriptors: JSON.parse(data.face_encodings),
      enrollmentDate: data.enrollment_date,
      enrollmentCount: data.enrollment_count,
    };
  }

  async getFaceProfileByUserId(userId: string) {
    const { data, error } = await this.supabase
      .from('registered_faces')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    if (!data) return null;

    return {
      userId: data.user_id,
      userName: data.user_name,
      participantId: data.participant_id,
      formData: data.form_data,
      photo: data.photo,
      faceDescriptors: JSON.parse(data.face_encodings),
      enrollmentDate: data.enrollment_date,
      enrollmentCount: data.enrollment_count,
    };
  }

  async searchFaceProfiles(query: string) {
    const { data, error } = await this.supabase
      .from('registered_faces')
      .select('*')
      .or(`user_name.ilike.%${query}%,user_id.ilike.%${query}%`)
      .limit(10);

    if (error) throw error;
    
    return (data || []).map((d) => ({
      userId: d.user_id,
      userName: d.user_name,
      participantId: d.participant_id,
      formData: d.form_data,
      photo: d.photo,
      faceDescriptors: JSON.parse(d.face_encodings),
      enrollmentDate: d.enrollment_date,
      enrollmentCount: d.enrollment_count,
    }));
  }

  async deleteFaceProfile(userId: string) {
    const { error } = await this.supabase
      .from('registered_faces')
      .delete()
      .eq('user_id', userId);

    if (error) throw error;
    return true;
  }

  async verifyFace(descriptor: number[], options: { expectedUserId?: string; expectedParticipantId?: string }) {
    // Get all registered faces
    const { data: faces, error } = await this.supabase
      .from('registered_faces')
      .select('*');

    if (error) throw error;

    let bestMatch: any = null;
    let bestDistance = Infinity;

    // Simple Euclidean distance matching
    for (const face of faces || []) {
      const storedDescriptors = JSON.parse(face.face_encodings);
      
      for (const storedDescriptor of storedDescriptors) {
        const distance = this.euclideanDistance(descriptor, storedDescriptor);
        
        if (distance < bestDistance) {
          bestDistance = distance;
          bestMatch = face;
        }
      }
    }

    const threshold = 0.6; // Adjust based on testing
    const verified = bestDistance < threshold;

    if (verified && bestMatch) {
      return {
        verified: true,
        userId: bestMatch.user_id,
        userName: bestMatch.user_name,
        confidence: 1 - bestDistance,
        distance: bestDistance,
        message: 'Face verified successfully',
      };
    }

    return {
      verified: false,
      userId: null,
      userName: null,
      confidence: 0,
      distance: bestDistance,
      message: 'Face not recognized',
    };
  }

  private euclideanDistance(a: number[], b: number[]): number {
    if (a.length !== b.length) return Infinity;
    
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      sum += Math.pow(a[i] - b[i], 2);
    }
    return Math.sqrt(sum);
  }

  // --- Cooldowns ---
  async setCooldown(userId: string) {
    const timestamp = Date.now();
    const { error } = await this.supabase
      .from('cooldowns')
      .upsert({ user_id: userId, timestamp });

    if (error) throw error;
  }

  async getCooldown(userId: string) {
    const { data, error } = await this.supabase
      .from('cooldowns')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (error && error.code !== 'PGRST116') return null;
    if (!data) return null;

    const cooldownDuration = 60000; // 60 seconds
    const elapsed = Date.now() - data.timestamp;
    const remainingMs = Math.max(0, cooldownDuration - elapsed);

    return {
      active: remainingMs > 0,
      remainingMs,
    };
  }
}
