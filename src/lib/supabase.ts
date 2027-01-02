import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

const fallbackUrl = 'https://gnohjpzhgjwgukafajve.supabase.co';
const fallbackAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imdub2hqcHpoZ2p3Z3VrYWZhanZlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg2MzI3NjEsImV4cCI6MjExNDIwODc2MX0.3KLH5wNNP_kbEo6q0FMb7KDAnDTymZJ3vogM7Qybyvc';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
export const supabase: SupabaseClient = createClient(
  supabaseUrl || fallbackUrl,
  supabaseAnonKey || fallbackAnonKey,
);
