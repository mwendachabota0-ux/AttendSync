import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables. Please check your .env.local file.');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
  db: {
    schema: 'public',
  },
  global: {
    headers: {
      'x-client-info': 'attendsync-web',
    },
  },
});

// Database types
export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          username: string;
          password: string | null;
          face_encoding: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          username: string;
          password?: string | null;
          face_encoding?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          username?: string;
          password?: string | null;
          face_encoding?: string | null;
          created_at?: string;
        };
      };
      sessions: {
        Row: {
          id: string;
          host_id: string | null;
          host_name: string;
          status: string;
          form_schema: string;
          connected_clients: string;
          start_time: string | null;
          late_threshold: string | null;
          require_profile_picture: string | null;
          allow_avatars: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          host_id?: string | null;
          host_name: string;
          status?: string;
          form_schema?: string;
          connected_clients?: string;
          start_time?: string | null;
          late_threshold?: string | null;
          require_profile_picture?: string | null;
          allow_avatars?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          host_id?: string | null;
          host_name?: string;
          status?: string;
          form_schema?: string;
          connected_clients?: string;
          start_time?: string | null;
          late_threshold?: string | null;
          require_profile_picture?: string | null;
          allow_avatars?: string | null;
          created_at?: string;
        };
      };
      submissions: {
        Row: {
          id: string;
          session_id: string | null;
          client_id: string;
          client_name: string;
          timestamp: string;
          data: string;
          photo: string | null;
          face_verified: string | null;
          status: string | null;
          manual_override: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id?: string | null;
          client_id: string;
          client_name: string;
          timestamp: string;
          data?: string;
          photo?: string | null;
          face_verified?: string | null;
          status?: string | null;
          manual_override?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string | null;
          client_id?: string;
          client_name?: string;
          timestamp?: string;
          data?: string;
          photo?: string | null;
          face_verified?: string | null;
          status?: string | null;
          manual_override?: string | null;
          created_at?: string;
        };
      };
      chat_messages: {
        Row: {
          id: string;
          session_id: string | null;
          sender_id: string;
          sender_name: string;
          sender_photo: string | null;
          content: string;
          timestamp: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id?: string | null;
          sender_id: string;
          sender_name: string;
          sender_photo?: string | null;
          content: string;
          timestamp: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string | null;
          sender_id?: string;
          sender_name?: string;
          sender_photo?: string | null;
          content?: string;
          timestamp?: string;
          created_at?: string;
        };
      };
      registered_faces: {
        Row: {
          id: string;
          user_id: string;
          user_name: string | null;
          participant_id: string | null;
          form_data: string | null;
          photo: string | null;
          face_encodings: string;
          enrollment_date: string;
          enrollment_count: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          user_name?: string | null;
          participant_id?: string | null;
          form_data?: string | null;
          photo?: string | null;
          face_encodings: string;
          enrollment_date: string;
          enrollment_count?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          user_name?: string | null;
          participant_id?: string | null;
          form_data?: string | null;
          photo?: string | null;
          face_encodings?: string;
          enrollment_date?: string;
          enrollment_count?: number;
          created_at?: string;
        };
      };
      cooldowns: {
        Row: {
          user_id: string;
          timestamp: number;
          created_at: string;
        };
        Insert: {
          user_id: string;
          timestamp: number;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          timestamp?: number;
          created_at?: string;
        };
      };
    };
  };
}
