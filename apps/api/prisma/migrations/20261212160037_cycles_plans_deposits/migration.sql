-- CreateEnum
CREATE TYPE "CycleStatus" AS ENUM ('draft', 'open', 'closed', 'settled');

-- CreateEnum
CREATE TYPE "DepositStatus" AS ENUM ('recorded', 'confirmed', 'unmatched', 'rejected');

-- CreateEnum
CREATE TYPE "LedgerType" AS ENUM ('deposit', 'investment', 'refund', 'adjustment');

-- AlterEnum
ALTER TYPE "DocumentKind" ADD VALUE 'deposit_receipt';

-- AlterTable
ALTER TABLE "documents" ADD COLUMN     "closed_at" TIMESTAMPTZ(3),
ADD COLUMN     "closed_by" UUID;

-- CreateTable
CREATE TABLE "cycles" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "opens_on" DATE NOT NULL,
    "closes_on" DATE NOT NULL,
    "target_pesewas" BIGINT NOT NULL,
    "status" "CycleStatus" NOT NULL DEFAULT 'draft',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cycles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plans" (
    "id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_versions" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "amount_pesewas" BIGINT NOT NULL,
    "terms" TEXT NOT NULL,
    "risk_notice" TEXT NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deposits" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "investor_id" UUID,
    "amount_pesewas" BIGINT NOT NULL,
    "paid_on" DATE NOT NULL,
    "payer_name" TEXT NOT NULL,
    "bank_reference" TEXT NOT NULL,
    "receipt_document_id" UUID,
    "status" "DepositStatus" NOT NULL,
    "recorded_by" UUID NOT NULL,
    "recorded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "matched_by" UUID,
    "matched_at" TIMESTAMPTZ(3),
    "decided_by" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "note" TEXT,

    CONSTRAINT "deposits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_entries" (
    "id" UUID NOT NULL,
    "investor_id" UUID NOT NULL,
    "type" "LedgerType" NOT NULL,
    "amount_pesewas" BIGINT NOT NULL,
    "deposit_id" UUID,
    "created_by" UUID NOT NULL,
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cycles_name_key" ON "cycles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "plans_position_key" ON "plans"("position");

-- CreateIndex
CREATE UNIQUE INDEX "plan_versions_plan_id_version_key" ON "plan_versions"("plan_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "deposits_number_key" ON "deposits"("number");

-- CreateIndex
CREATE INDEX "deposits_status_id_idx" ON "deposits"("status", "id");

-- CreateIndex
CREATE INDEX "deposits_investor_id_id_idx" ON "deposits"("investor_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entries_deposit_id_key" ON "ledger_entries"("deposit_id");

-- CreateIndex
CREATE INDEX "ledger_entries_investor_id_id_idx" ON "ledger_entries"("investor_id", "id");

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_closed_by_fkey" FOREIGN KEY ("closed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_versions" ADD CONSTRAINT "plan_versions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_versions" ADD CONSTRAINT "plan_versions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_investor_id_fkey" FOREIGN KEY ("investor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_matched_by_fkey" FOREIGN KEY ("matched_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_receipt_document_id_fkey" FOREIGN KEY ("receipt_document_id") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_investor_id_fkey" FOREIGN KEY ("investor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_deposit_id_fkey" FOREIGN KEY ("deposit_id") REFERENCES "deposits"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- One open round at a time.
CREATE UNIQUE INDEX "cycles_one_open" ON "cycles"("status") WHERE "status" = 'open';
ALTER TABLE "cycles" ADD CONSTRAINT "cycles_shape" CHECK (
  "closes_on" > "opens_on" AND "target_pesewas" > 0
);

ALTER TABLE "plan_versions" ADD CONSTRAINT "plan_versions_shape" CHECK (
  "version" > 0 AND "amount_pesewas" > 0
);

-- One bank payment is credited once. A rejected entry can be recorded again correctly.
CREATE UNIQUE INDEX "deposits_bank_reference_once" ON "deposits"("bank_reference") WHERE "status" <> 'rejected';
CREATE UNIQUE INDEX "deposits_receipt_once" ON "deposits"("receipt_document_id") WHERE "status" <> 'rejected';

-- Whatever the application does: money is credited to a known investor, and only after someone
-- other than the people who recorded and matched it has confirmed it.
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_shape" CHECK (
  "amount_pesewas" > 0
  AND ("matched_by" IS NULL) = ("matched_at" IS NULL)
  AND ("decided_by" IS NULL) = ("decided_at" IS NULL)
  AND CASE "status"
    WHEN 'recorded' THEN "investor_id" IS NOT NULL AND "decided_by" IS NULL
    WHEN 'unmatched' THEN "investor_id" IS NULL AND "decided_by" IS NULL
    WHEN 'confirmed' THEN "investor_id" IS NOT NULL AND "decided_by" IS NOT NULL
      AND "decided_by" <> "recorded_by" AND "decided_by" IS DISTINCT FROM "matched_by"
    ELSE "decided_by" IS NOT NULL AND "note" IS NOT NULL
  END
);

ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_shape" CHECK (
  CASE "type"
    WHEN 'deposit' THEN "amount_pesewas" > 0 AND "deposit_id" IS NOT NULL
    WHEN 'investment' THEN "amount_pesewas" < 0 AND "deposit_id" IS NULL
    WHEN 'refund' THEN "amount_pesewas" <> 0 AND "deposit_id" IS NULL
    ELSE "amount_pesewas" <> 0 AND "deposit_id" IS NULL
  END
);

CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER ledger_entries_no_change BEFORE UPDATE OR DELETE ON "ledger_entries"
  FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER ledger_entries_no_truncate BEFORE TRUNCATE ON "ledger_entries"
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
CREATE TRIGGER plan_versions_no_change BEFORE UPDATE OR DELETE ON "plan_versions"
  FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER plan_versions_no_truncate BEFORE TRUNCATE ON "plan_versions"
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
CREATE TRIGGER deposits_no_delete BEFORE DELETE ON "deposits"
  FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER deposits_no_truncate BEFORE TRUNCATE ON "deposits"
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

-- What was recorded never changes. Only who it belongs to and the decision are added.
CREATE FUNCTION deposits_guard_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."status" IN ('confirmed', 'rejected') THEN
    RAISE EXCEPTION 'a decided deposit cannot change';
  END IF;
  IF (NEW."number", NEW."amount_pesewas", NEW."paid_on", NEW."payer_name", NEW."bank_reference",
      NEW."recorded_by", NEW."recorded_at")
     IS DISTINCT FROM
     (OLD."number", OLD."amount_pesewas", OLD."paid_on", OLD."payer_name", OLD."bank_reference",
      OLD."recorded_by", OLD."recorded_at")
     OR (OLD."investor_id" IS NOT NULL AND NEW."investor_id" IS DISTINCT FROM OLD."investor_id") THEN
    RAISE EXCEPTION 'a recorded deposit cannot be edited';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER deposits_guard BEFORE UPDATE ON "deposits"
  FOR EACH ROW EXECUTE FUNCTION deposits_guard_update();

-- A deposit credit is exactly the confirmed deposit, for the same investor.
CREATE FUNCTION ledger_entries_match_deposit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."deposit_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "deposits" d
    WHERE d."id" = NEW."deposit_id" AND d."status" = 'confirmed'
      AND d."investor_id" = NEW."investor_id" AND d."amount_pesewas" = NEW."amount_pesewas"
  ) THEN
    RAISE EXCEPTION 'the credit does not match a confirmed deposit';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER ledger_entries_deposit BEFORE INSERT ON "ledger_entries"
  FOR EACH ROW EXECUTE FUNCTION ledger_entries_match_deposit();

-- The five plans from the spec. The texts are placeholders until the legal adviser supplies them.
WITH start("position", "name", "amount") AS (
  VALUES (1, 'Starter', 1000000), (2, 'Growth', 2500000), (3, 'Premium', 5000000),
         (4, 'Executive', 7500000), (5, 'Strategic', 10000000)
), added AS (
  INSERT INTO "plans" ("id", "position") SELECT gen_random_uuid(), "position" FROM start
  RETURNING "id", "position"
)
INSERT INTO "plan_versions" ("id", "plan_id", "version", "name", "amount_pesewas", "terms", "risk_notice")
SELECT gen_random_uuid(), added."id", 1, start."name", start."amount",
  'Draft. The final terms come from the legal adviser.',
  'Draft. You can lose some or all of the money you invest. The final notice comes from the legal adviser.'
FROM added JOIN start USING ("position");
