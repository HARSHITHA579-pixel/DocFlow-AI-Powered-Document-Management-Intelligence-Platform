-- Migration: Add summary column to documents table for Phase 1 AI summarization caching
-- Run this in your Supabase SQL Editor if you want AI-generated summaries to persist across sessions

ALTER TABLE public.documents 
ADD COLUMN IF NOT EXISTS summary text;
