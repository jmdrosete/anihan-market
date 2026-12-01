// config.js - Supabase connection settings.
// The anon key is PUBLIC by design: it only lets visitors do what the Row Level Security
// rules in supabase/schema.sql allow. Never put the service_role key in this project.
export const SUPABASE_URL = 'https://yrrbjcfzsfivjlrjkplw.supabase.co';
export const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlycmJqY2Z6c2ZpdmpscmprcGx3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxNDMxNTgsImV4cCI6MjExMTcxOTE1OH0.x30FHaF-w2H_Gb-zSoBab4KUkoMy-ImZ1YE9AuRHDpU';
