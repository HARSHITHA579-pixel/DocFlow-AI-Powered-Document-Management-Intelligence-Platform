-- Migration: Add sort_order to documents table for manual card reordering
-- Run this query in your Supabase SQL Editor if you wish to persist ordering directly in the table:

ALTER TABLE public.documents 
ADD COLUMN IF NOT EXISTS sort_order integer;

-- Optional: Create index on user_id and sort_order for fast ordering queries
CREATE INDEX IF NOT EXISTS idx_documents_user_sort_order 
ON public.documents (user_id, sort_order);
