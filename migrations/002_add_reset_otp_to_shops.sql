-- Migration: Add password reset OTP columns to shops table
-- Run this once in the Supabase SQL editor (https://supabase.com/dashboard/project/yctyhewkobagkkhgkqgx/sql/new)

ALTER TABLE shops
  ADD COLUMN IF NOT EXISTS reset_otp_code TEXT,
  ADD COLUMN IF NOT EXISTS reset_otp_expires_at TIMESTAMPTZ;
