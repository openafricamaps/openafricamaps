-- Settings changed from the administration. A row wins over the same setting
-- in .env; without a row, .env applies as before.
CREATE TABLE "settings" (
    "name" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("name")
);
