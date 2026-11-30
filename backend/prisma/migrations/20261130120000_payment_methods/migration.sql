CREATE TYPE "PaymentMethodType" AS ENUM ('BANK_SLIP', 'PIX', 'TRANSFER', 'CREDIT_CARD', 'DEBIT_CARD', 'CASH', 'AUTO_DEBIT', 'CHECK');

CREATE TYPE "CardType" AS ENUM ('CREDIT', 'DEBIT');

CREATE TYPE "CardBrand" AS ENUM ('VISA', 'MASTERCARD', 'ELO', 'AMEX', 'HIPERCARD', 'OTHER');

ALTER TABLE "bills" ADD COLUMN     "bankId" TEXT,
ADD COLUMN     "cardId" TEXT,
ADD COLUMN     "cardInstallments" INTEGER,
ADD COLUMN     "checkNumber" TEXT,
ADD COLUMN     "paymentMethodId" TEXT,
ADD COLUMN     "paymentNote" TEXT,
ADD COLUMN     "plannedPaymentMethodId" TEXT;

ALTER TABLE "project_billings" ADD COLUMN     "checkNumber" TEXT,
ADD COLUMN     "paymentMethodId" TEXT,
ADD COLUMN     "paymentNote" TEXT;

ALTER TABLE "receivables" ADD COLUMN     "bankId" TEXT,
ADD COLUMN     "checkNumber" TEXT,
ADD COLUMN     "paymentMethodId" TEXT,
ADD COLUMN     "paymentNote" TEXT;

ALTER TABLE "retainage_releases" ADD COLUMN     "checkNumber" TEXT,
ADD COLUMN     "paymentMethodId" TEXT,
ADD COLUMN     "paymentNote" TEXT,
ALTER COLUMN "bankId" DROP NOT NULL;

CREATE TABLE "payment_methods" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "PaymentMethodType" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_methods_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "cards" (
    "id" TEXT NOT NULL,
    "nickname" TEXT NOT NULL,
    "brand" "CardBrand" NOT NULL,
    "lastFourDigits" CHAR(4) NOT NULL,
    "type" "CardType" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "companyId" TEXT NOT NULL,
    "issuerBankId" TEXT NOT NULL,

    CONSTRAINT "cards_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "payment_methods_type_key" ON "payment_methods"("type");

CREATE INDEX "cards_issuerBankId_idx" ON "cards"("issuerBankId");

CREATE UNIQUE INDEX "cards_companyId_type_lastFourDigits_key" ON "cards"("companyId", "type", "lastFourDigits");

CREATE INDEX "bills_paymentMethodId_idx" ON "bills"("paymentMethodId");

CREATE INDEX "bills_bankId_idx" ON "bills"("bankId");

CREATE INDEX "bills_cardId_idx" ON "bills"("cardId");

CREATE INDEX "project_billings_paymentMethodId_idx" ON "project_billings"("paymentMethodId");

CREATE INDEX "receivables_paymentMethodId_idx" ON "receivables"("paymentMethodId");

CREATE INDEX "receivables_bankId_idx" ON "receivables"("bankId");

CREATE INDEX "retainage_releases_paymentMethodId_idx" ON "retainage_releases"("paymentMethodId");

ALTER TABLE "bills" ADD CONSTRAINT "bills_plannedPaymentMethodId_fkey" FOREIGN KEY ("plannedPaymentMethodId") REFERENCES "payment_methods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "bills" ADD CONSTRAINT "bills_paymentMethodId_fkey" FOREIGN KEY ("paymentMethodId") REFERENCES "payment_methods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "bills" ADD CONSTRAINT "bills_bankId_fkey" FOREIGN KEY ("bankId") REFERENCES "banks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "bills" ADD CONSTRAINT "bills_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "cards"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "receivables" ADD CONSTRAINT "receivables_paymentMethodId_fkey" FOREIGN KEY ("paymentMethodId") REFERENCES "payment_methods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "receivables" ADD CONSTRAINT "receivables_bankId_fkey" FOREIGN KEY ("bankId") REFERENCES "banks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "cards" ADD CONSTRAINT "cards_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "cards" ADD CONSTRAINT "cards_issuerBankId_fkey" FOREIGN KEY ("issuerBankId") REFERENCES "banks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "project_billings" ADD CONSTRAINT "project_billings_paymentMethodId_fkey" FOREIGN KEY ("paymentMethodId") REFERENCES "payment_methods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "retainage_releases" ADD CONSTRAINT "retainage_releases_paymentMethodId_fkey" FOREIGN KEY ("paymentMethodId") REFERENCES "payment_methods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "cards" ADD CONSTRAINT "cards_lastFourDigits_check" CHECK ("lastFourDigits" ~ '^[0-9]{4}$');

ALTER TABLE "bills" ADD CONSTRAINT "bills_cardInstallments_check" CHECK ("cardInstallments" IS NULL OR "cardInstallments" BETWEEN 1 AND 24);

INSERT INTO "payment_methods" ("id", "name", "type", "sortOrder", "updatedAt") VALUES
  ('payment_method_bank_slip', 'Boleto', 'BANK_SLIP', 1, CURRENT_TIMESTAMP),
  ('payment_method_pix', 'PIX', 'PIX', 2, CURRENT_TIMESTAMP),
  ('payment_method_transfer', 'Transferência (TED/DOC)', 'TRANSFER', 3, CURRENT_TIMESTAMP),
  ('payment_method_credit_card', 'Cartão de crédito', 'CREDIT_CARD', 4, CURRENT_TIMESTAMP),
  ('payment_method_debit_card', 'Cartão de débito', 'DEBIT_CARD', 5, CURRENT_TIMESTAMP),
  ('payment_method_cash', 'Dinheiro', 'CASH', 6, CURRENT_TIMESTAMP),
  ('payment_method_auto_debit', 'Débito automático', 'AUTO_DEBIT', 7, CURRENT_TIMESTAMP),
  ('payment_method_check', 'Cheque', 'CHECK', 8, CURRENT_TIMESTAMP)
ON CONFLICT ("type") DO NOTHING;
