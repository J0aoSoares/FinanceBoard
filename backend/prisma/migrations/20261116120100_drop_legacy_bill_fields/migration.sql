DO $$
DECLARE
  legacy_bills integer;
  legacy_withholdings integer;
  projects_without_client integer;
BEGIN
  SELECT count(*) INTO legacy_bills FROM "bills" WHERE "grossAmount" <> "netAmount" OR "hasTaxWithholding";
  SELECT count(*) INTO legacy_withholdings FROM "tax_withholdings";
  IF legacy_bills > 0 OR legacy_withholdings > 0 THEN
    RAISE EXCEPTION 'Migração abortada: % boleto(s) e % retenção(ões) do modelo antigo. Nada foi apagado; exporte o histórico pelo relatório de retenções antes.', legacy_bills, legacy_withholdings;
  END IF;
  SELECT count(*) INTO projects_without_client FROM "projects" WHERE "clientId" IS NULL;
  IF projects_without_client > 0 THEN
    RAISE EXCEPTION 'Migração abortada: % obra(s) sem cliente. Nada foi apagado; ligue um cliente a cada obra antes.', projects_without_client;
  END IF;
END $$;

ALTER TABLE "bills" ADD COLUMN "amount" DECIMAL(12,2);

UPDATE "bills" SET "amount" = "netAmount";

ALTER TABLE "bills" ALTER COLUMN "amount" SET NOT NULL;

ALTER TABLE "bills" DROP COLUMN "grossAmount", DROP COLUMN "netAmount", DROP COLUMN "hasTaxWithholding";

DROP TABLE "tax_withholdings";

ALTER TABLE "projects" DROP COLUMN "clientName";

ALTER TABLE "projects" ALTER COLUMN "clientId" SET NOT NULL;

CREATE EXTENSION IF NOT EXISTS unaccent;

ALTER TABLE "receivables" ADD COLUMN "clientId" TEXT;

UPDATE "receivables" AS r
SET "clientId" = (
    SELECT c."id"
    FROM "clients" AS c
    WHERE c."nameKey" = lower(regexp_replace(btrim(unaccent(r."clientName")), '\s+', ' ', 'g'))
    ORDER BY c."createdAt", c."id"
    LIMIT 1
);

WITH named AS (
    SELECT
        lower(regexp_replace(btrim(unaccent("clientName")), '\s+', ' ', 'g')) AS key,
        regexp_replace(btrim("clientName"), '\s+', ' ', 'g') AS name,
        "createdAt"
    FROM "receivables"
    WHERE "clientId" IS NULL
),
firsts AS (
    SELECT DISTINCT ON (key) key, name
    FROM named
    ORDER BY key, "createdAt" ASC
)
INSERT INTO "clients" ("id", "name", "nameKey", "updatedAt")
SELECT 'client_' || md5(key), name, key, CURRENT_TIMESTAMP
FROM firsts
ON CONFLICT ("id") DO NOTHING;

UPDATE "receivables"
SET "clientId" = 'client_' || md5(lower(regexp_replace(btrim(unaccent("clientName")), '\s+', ' ', 'g')))
WHERE "clientId" IS NULL;

ALTER TABLE "receivables" ALTER COLUMN "clientId" SET NOT NULL;

ALTER TABLE "receivables" DROP COLUMN "clientName";

CREATE INDEX "receivables_clientId_idx" ON "receivables"("clientId");

ALTER TABLE "receivables" ADD CONSTRAINT "receivables_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
