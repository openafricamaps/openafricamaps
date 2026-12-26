-- Add optional expiration timestamp to dynamic API keys
ALTER TABLE "api_keys" ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMP(3);
CREATE INDEX IF NOT EXISTS "api_keys_expiresAt_idx" ON "api_keys"("expiresAt");
