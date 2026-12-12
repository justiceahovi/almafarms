-- CreateEnum
CREATE TYPE "InvestmentStatus" AS ENUM ('active', 'cancelled');

-- CreateEnum
CREATE TYPE "CancellationStatus" AS ENUM ('requested', 'approved', 'declined');

-- AlterEnum
ALTER TYPE "CodePurpose" ADD VALUE 'invest';

-- AlterEnum
ALTER TYPE "DocumentKind" ADD VALUE 'investment_agreement';

-- AlterTable
ALTER TABLE "ledger_entries" ADD COLUMN     "investment_id" UUID;

-- CreateTable
CREATE TABLE "investments" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "investor_id" UUID NOT NULL,
    "cycle_id" UUID NOT NULL,
    "plan_version_id" UUID NOT NULL,
    "amount_pesewas" BIGINT NOT NULL,
    "status" "InvestmentStatus" NOT NULL DEFAULT 'active',
    "agreement_document_id" UUID NOT NULL,
    "signed_name" TEXT NOT NULL,
    "signed_phone" TEXT NOT NULL,
    "signed_ip" TEXT,
    "signed_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "investments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "investment_cancellations" (
    "id" UUID NOT NULL,
    "investment_id" UUID NOT NULL,
    "status" "CancellationStatus" NOT NULL DEFAULT 'requested',
    "reason" TEXT NOT NULL,
    "requested_by" UUID NOT NULL,
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_by" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "note" TEXT,

    CONSTRAINT "investment_cancellations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "investments_number_key" ON "investments"("number");

-- CreateIndex
CREATE UNIQUE INDEX "investments_agreement_document_id_key" ON "investments"("agreement_document_id");

-- CreateIndex
CREATE INDEX "investments_investor_id_id_idx" ON "investments"("investor_id", "id");

-- CreateIndex
CREATE INDEX "investments_cycle_id_status_idx" ON "investments"("cycle_id", "status");

-- CreateIndex
CREATE INDEX "investments_status_id_idx" ON "investments"("status", "id");

-- CreateIndex
CREATE INDEX "investment_cancellations_investment_id_id_idx" ON "investment_cancellations"("investment_id", "id");

-- CreateIndex
CREATE INDEX "investment_cancellations_status_id_idx" ON "investment_cancellations"("status", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entries_investment_id_type_key" ON "ledger_entries"("investment_id", "type");

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_investment_id_fkey" FOREIGN KEY ("investment_id") REFERENCES "investments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investments" ADD CONSTRAINT "investments_investor_id_fkey" FOREIGN KEY ("investor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investments" ADD CONSTRAINT "investments_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investments" ADD CONSTRAINT "investments_plan_version_id_fkey" FOREIGN KEY ("plan_version_id") REFERENCES "plan_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investments" ADD CONSTRAINT "investments_agreement_document_id_fkey" FOREIGN KEY ("agreement_document_id") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investment_cancellations" ADD CONSTRAINT "investment_cancellations_investment_id_fkey" FOREIGN KEY ("investment_id") REFERENCES "investments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investment_cancellations" ADD CONSTRAINT "investment_cancellations_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "investment_cancellations" ADD CONSTRAINT "investment_cancellations_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Whatever the application does: an investment is for exactly the amount of the plan it names,
-- and afterwards nothing about it changes, except that it can be cancelled.
CREATE FUNCTION investments_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."status" <> 'active' OR NOT EXISTS (
      SELECT 1 FROM "plan_versions" v
      WHERE v."id" = NEW."plan_version_id" AND v."amount_pesewas" = NEW."amount_pesewas"
    ) THEN
      RAISE EXCEPTION 'the investment does not match its plan';
    END IF;
    RETURN NEW;
  END IF;
  IF (to_jsonb(NEW) - 'status') IS DISTINCT FROM (to_jsonb(OLD) - 'status')
     OR NOT (OLD."status" = 'active' AND NEW."status" = 'cancelled') THEN
    RAISE EXCEPTION 'an investment cannot be edited';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM "investment_cancellations" c
    WHERE c."investment_id" = NEW."id" AND c."status" = 'approved'
  ) THEN
    RAISE EXCEPTION 'a second person has to approve the cancellation first';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER investments_guard BEFORE INSERT OR UPDATE ON "investments"
  FOR EACH ROW EXECUTE FUNCTION investments_guard();
CREATE TRIGGER investments_no_delete BEFORE DELETE ON "investments"
  FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER investments_no_truncate BEFORE TRUNCATE ON "investments"
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

-- One request at a time, decided once, and approved only by someone else.
CREATE UNIQUE INDEX "investment_cancellations_one_open" ON "investment_cancellations"("investment_id")
  WHERE "status" = 'requested';
ALTER TABLE "investment_cancellations" ADD CONSTRAINT "investment_cancellations_shape" CHECK (
  ("decided_by" IS NULL) = ("decided_at" IS NULL)
  AND ("status" = 'requested') = ("decided_by" IS NULL)
  AND ("status" <> 'approved' OR "decided_by" <> "requested_by")
);
CREATE FUNCTION investment_cancellations_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."status" <> 'requested'
     OR (NEW."investment_id", NEW."reason", NEW."requested_by", NEW."requested_at")
        IS DISTINCT FROM
        (OLD."investment_id", OLD."reason", OLD."requested_by", OLD."requested_at") THEN
    RAISE EXCEPTION 'a cancellation is decided once and cannot be edited';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER investment_cancellations_guard BEFORE UPDATE ON "investment_cancellations"
  FOR EACH ROW EXECUTE FUNCTION investment_cancellations_guard();
CREATE TRIGGER investment_cancellations_no_delete BEFORE DELETE ON "investment_cancellations"
  FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER investment_cancellations_no_truncate BEFORE TRUNCATE ON "investment_cancellations"
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

ALTER TABLE "ledger_entries" DROP CONSTRAINT "ledger_entries_shape";
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_shape" CHECK (
  ("deposit_id" IS NOT NULL) = ("type" = 'deposit')
  AND ("investment_id" IS NOT NULL) = ("type" IN ('investment', 'refund'))
  AND CASE "type"
    WHEN 'deposit' THEN "amount_pesewas" > 0
    WHEN 'investment' THEN "amount_pesewas" < 0
    WHEN 'refund' THEN "amount_pesewas" > 0
    ELSE "amount_pesewas" <> 0
  END
);

-- Money moves only for a real deposit or investment of the same person and amount, and nobody
-- can spend more than they have.
CREATE FUNCTION ledger_entries_match_source() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."type" = 'deposit' AND NOT EXISTS (
    SELECT 1 FROM "deposits" d
    WHERE d."id" = NEW."deposit_id" AND d."status" = 'confirmed'
      AND d."investor_id" = NEW."investor_id" AND d."amount_pesewas" = NEW."amount_pesewas"
  ) THEN
    RAISE EXCEPTION 'the credit does not match a confirmed deposit';
  END IF;
  IF NEW."type" IN ('investment', 'refund') AND NOT EXISTS (
    SELECT 1 FROM "investments" i
    WHERE i."id" = NEW."investment_id" AND i."investor_id" = NEW."investor_id"
      AND i."amount_pesewas" = abs(NEW."amount_pesewas")
      AND i."status" = (CASE NEW."type" WHEN 'refund' THEN 'cancelled' ELSE 'active' END)::"InvestmentStatus"
  ) THEN
    RAISE EXCEPTION 'the entry does not match an investment';
  END IF;
  IF NEW."amount_pesewas" < 0 THEN
    PERFORM 1 FROM "users" WHERE "id" = NEW."investor_id" FOR UPDATE;
    IF (SELECT coalesce(sum("amount_pesewas"), 0) FROM "ledger_entries"
        WHERE "investor_id" = NEW."investor_id") + NEW."amount_pesewas" < 0 THEN
      RAISE EXCEPTION 'the balance is too low';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER ledger_entries_deposit ON "ledger_entries";
DROP FUNCTION ledger_entries_match_deposit();
CREATE TRIGGER ledger_entries_source BEFORE INSERT ON "ledger_entries"
  FOR EACH ROW EXECUTE FUNCTION ledger_entries_match_source();
