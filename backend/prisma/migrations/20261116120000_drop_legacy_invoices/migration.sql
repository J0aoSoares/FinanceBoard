DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "invoices") OR EXISTS (SELECT 1 FROM "bills" WHERE "invoiceId" IS NOT NULL) THEN
    RAISE EXCEPTION 'Migração abortada: existem faturas antigas na tabela invoices ou boletos ligados a elas. Nada foi apagado; trate esses dados antes de remover o módulo de faturas antigo.';
  END IF;
END $$;

ALTER TABLE "bills" DROP CONSTRAINT "bills_invoiceId_fkey";

DROP INDEX "bills_invoiceId_idx";

ALTER TABLE "bills" DROP COLUMN "invoiceId";

DROP TABLE "invoices";
