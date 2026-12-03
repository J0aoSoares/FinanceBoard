ALTER TABLE "bill_groups" ADD COLUMN     "accessKey" CHAR(44),
ADD COLUMN     "importedById" TEXT;

ALTER TABLE "bill_groups" ADD CONSTRAINT "bill_groups_accessKey_digits" CHECK ("accessKey" ~ '^[0-9]{44}$');

CREATE UNIQUE INDEX "bill_groups_accessKey_key" ON "bill_groups"("accessKey");

CREATE INDEX "bill_groups_importedById_idx" ON "bill_groups"("importedById");

ALTER TABLE "bill_groups" ADD CONSTRAINT "bill_groups_importedById_fkey" FOREIGN KEY ("importedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
