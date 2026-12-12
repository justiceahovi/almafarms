-- CreateEnum
CREATE TYPE "EarningRunStatus" AS ENUM ('calculated', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "PayoutAccountType" AS ENUM ('momo', 'bank');

-- CreateEnum
CREATE TYPE "PayoutAccountStatus" AS ENUM ('pending', 'verified', 'rejected', 'replaced');

-- CreateEnum
CREATE TYPE "PayoutStatus" AS ENUM ('recorded', 'approved', 'rejected');


-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.




-- AlterTable
ALTER TABLE "plan_versions" ADD COLUMN     "return_basis_points" INTEGER;

-- AlterTable
ALTER TABLE "ledger_entries" ADD COLUMN     "earning_id" UUID,
ADD COLUMN     "payout_id" UUID;

-- CreateTable
CREATE TABLE "earning_runs" (
    "id" UUID NOT NULL,
    "cycle_id" UUID NOT NULL,
    "status" "EarningRunStatus" NOT NULL DEFAULT 'calculated',
    "calculated_by" UUID NOT NULL,
    "calculated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_by" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "note" TEXT,

    CONSTRAINT "earning_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "earnings" (
    "id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "investment_id" UUID NOT NULL,
    "capital_pesewas" BIGINT NOT NULL,
    "rate_basis_points" INTEGER NOT NULL,
    "amount_pesewas" BIGINT NOT NULL,

    CONSTRAINT "earnings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_accounts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "PayoutAccountType" NOT NULL,
    "provider" TEXT NOT NULL,
    "account_name" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "status" "PayoutAccountStatus" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "reason" TEXT,

    CONSTRAINT "payout_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payouts" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "investor_id" UUID NOT NULL,
    "payout_account_id" UUID NOT NULL,
    "amount_pesewas" BIGINT NOT NULL,
    "paid_on" DATE NOT NULL,
    "reference" TEXT NOT NULL,
    "status" "PayoutStatus" NOT NULL DEFAULT 'recorded',
    "recorded_by" UUID NOT NULL,
    "recorded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_by" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "note" TEXT,

    CONSTRAINT "payouts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "earning_runs_cycle_id_id_idx" ON "earning_runs"("cycle_id", "id");

-- CreateIndex
CREATE INDEX "earning_runs_status_id_idx" ON "earning_runs"("status", "id");

-- CreateIndex
CREATE INDEX "earnings_investment_id_idx" ON "earnings"("investment_id");

-- CreateIndex
CREATE UNIQUE INDEX "earnings_run_id_investment_id_key" ON "earnings"("run_id", "investment_id");

-- CreateIndex
CREATE INDEX "payout_accounts_user_id_id_idx" ON "payout_accounts"("user_id", "id");

-- CreateIndex
CREATE INDEX "payout_accounts_status_id_idx" ON "payout_accounts"("status", "id");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_number_key" ON "payouts"("number");

-- CreateIndex
CREATE INDEX "payouts_status_id_idx" ON "payouts"("status", "id");

-- CreateIndex
CREATE INDEX "payouts_investor_id_id_idx" ON "payouts"("investor_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entries_payout_id_key" ON "ledger_entries"("payout_id");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entries_earning_id_type_key" ON "ledger_entries"("earning_id", "type");

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_earning_id_fkey" FOREIGN KEY ("earning_id") REFERENCES "earnings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_payout_id_fkey" FOREIGN KEY ("payout_id") REFERENCES "payouts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "earning_runs" ADD CONSTRAINT "earning_runs_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "earning_runs" ADD CONSTRAINT "earning_runs_calculated_by_fkey" FOREIGN KEY ("calculated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "earning_runs" ADD CONSTRAINT "earning_runs_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "earnings" ADD CONSTRAINT "earnings_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "earning_runs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "earnings" ADD CONSTRAINT "earnings_investment_id_fkey" FOREIGN KEY ("investment_id") REFERENCES "investments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_accounts" ADD CONSTRAINT "payout_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_accounts" ADD CONSTRAINT "payout_accounts_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_investor_id_fkey" FOREIGN KEY ("investor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_payout_account_id_fkey" FOREIGN KEY ("payout_account_id") REFERENCES "payout_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "plan_versions" DROP CONSTRAINT "plan_versions_shape";
ALTER TABLE "plan_versions" ADD CONSTRAINT "plan_versions_shape" CHECK (
  "version" > 0 AND "amount_pesewas" > 0
  AND ("return_basis_points" IS NULL OR "return_basis_points" BETWEEN 1 AND 10000)
);

-- A cycle ends once, and only after someone other than the person who calculated it agrees.
CREATE UNIQUE INDEX "earning_runs_once" ON "earning_runs"("cycle_id") WHERE "status" <> 'rejected';
ALTER TABLE "earning_runs" ADD CONSTRAINT "earning_runs_shape" CHECK (
  ("decided_by" IS NULL) = ("decided_at" IS NULL)
  AND ("status" = 'calculated') = ("decided_by" IS NULL)
  AND ("status" <> 'approved' OR "decided_by" <> "calculated_by")
  AND ("status" <> 'rejected' OR "note" IS NOT NULL)
);
CREATE FUNCTION earning_runs_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."status" <> 'calculated'
     OR (NEW."cycle_id", NEW."calculated_by", NEW."calculated_at")
        IS DISTINCT FROM (OLD."cycle_id", OLD."calculated_by", OLD."calculated_at") THEN
    RAISE EXCEPTION 'earnings are decided once and cannot be edited';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER earning_runs_guard BEFORE UPDATE ON "earning_runs"
  FOR EACH ROW EXECUTE FUNCTION earning_runs_guard();
CREATE TRIGGER earning_runs_no_delete BEFORE DELETE ON "earning_runs"
  FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER earning_runs_no_truncate BEFORE TRUNCATE ON "earning_runs"
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

-- The amount follows from the investment and the rate, and a rate that was signed is the one used.
ALTER TABLE "earnings" ADD CONSTRAINT "earnings_shape" CHECK (
  "capital_pesewas" > 0 AND "rate_basis_points" BETWEEN 1 AND 10000
  AND "amount_pesewas" = ("capital_pesewas" * "rate_basis_points" + 5000) / 10000
);
CREATE FUNCTION earnings_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "earning_runs" r
    JOIN "investments" i ON i."cycle_id" = r."cycle_id"
    JOIN "plan_versions" v ON v."id" = i."plan_version_id"
    WHERE r."id" = NEW."run_id" AND r."status" = 'calculated'
      AND i."id" = NEW."investment_id" AND i."status" = 'active'
      AND i."amount_pesewas" = NEW."capital_pesewas"
      AND coalesce(v."return_basis_points", NEW."rate_basis_points") = NEW."rate_basis_points"
  ) THEN
    RAISE EXCEPTION 'the earnings do not match the investment';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER earnings_guard BEFORE INSERT ON "earnings"
  FOR EACH ROW EXECUTE FUNCTION earnings_guard();
CREATE TRIGGER earnings_fixed BEFORE UPDATE OR DELETE ON "earnings"
  FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER earnings_no_truncate BEFORE TRUNCATE ON "earnings"
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

-- An investment now ends in one of two ways, each with two people behind it.
CREATE OR REPLACE FUNCTION investments_guard() RETURNS trigger LANGUAGE plpgsql AS $$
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
     OR OLD."status" <> 'active' OR NEW."status" = 'active' THEN
    RAISE EXCEPTION 'an investment cannot be edited';
  END IF;
  IF NEW."status" = 'cancelled' AND NOT EXISTS (
    SELECT 1 FROM "investment_cancellations" c
    WHERE c."investment_id" = NEW."id" AND c."status" = 'approved'
  ) THEN
    RAISE EXCEPTION 'a second person has to approve the cancellation first';
  END IF;
  IF NEW."status" = 'matured' AND NOT EXISTS (
    SELECT 1 FROM "earnings" e JOIN "earning_runs" r ON r."id" = e."run_id"
    WHERE e."investment_id" = NEW."id" AND r."status" = 'approved'
  ) THEN
    RAISE EXCEPTION 'a second person has to approve the earnings first';
  END IF;
  RETURN NEW;
END;
$$;

-- One account to pay to, and one that waits to take its place.
CREATE UNIQUE INDEX "payout_accounts_one_pending" ON "payout_accounts"("user_id") WHERE "status" = 'pending';
CREATE UNIQUE INDEX "payout_accounts_one_verified" ON "payout_accounts"("user_id") WHERE "status" = 'verified';
ALTER TABLE "payout_accounts" ADD CONSTRAINT "payout_accounts_shape" CHECK (
  ("reviewed_by" IS NULL) = ("reviewed_at" IS NULL)
  AND CASE "status"
    WHEN 'pending' THEN "reviewed_by" IS NULL
    WHEN 'verified' THEN "reviewed_by" IS NOT NULL
    WHEN 'rejected' THEN "reviewed_by" IS NOT NULL AND "reason" IS NOT NULL
    ELSE true
  END
);
CREATE FUNCTION payout_accounts_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW."user_id", NEW."type", NEW."provider", NEW."account_name", NEW."number", NEW."created_at")
     IS DISTINCT FROM
     (OLD."user_id", OLD."type", OLD."provider", OLD."account_name", OLD."number", OLD."created_at")
     OR NOT (OLD."status" = 'pending' OR (OLD."status" = 'verified' AND NEW."status" = 'replaced'))
  THEN
    RAISE EXCEPTION 'a payout account cannot be edited';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER payout_accounts_guard BEFORE UPDATE ON "payout_accounts"
  FOR EACH ROW EXECUTE FUNCTION payout_accounts_guard();
CREATE TRIGGER payout_accounts_no_delete BEFORE DELETE ON "payout_accounts"
  FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER payout_accounts_no_truncate BEFORE TRUNCATE ON "payout_accounts"
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

-- What someone can still spend or be paid: their entries, less payments that wait for approval.
CREATE FUNCTION available_pesewas(investor uuid) RETURNS bigint LANGUAGE sql STABLE AS $$
  SELECT (
    coalesce((SELECT sum("amount_pesewas") FROM "ledger_entries" WHERE "investor_id" = investor), 0)
    - coalesce((SELECT sum("amount_pesewas") FROM "payouts"
                WHERE "investor_id" = investor AND "status" = 'recorded'), 0)
  )::bigint;
$$;

-- One payment is recorded once, to a checked account of the same person, within their balance.
CREATE UNIQUE INDEX "payouts_reference_once" ON "payouts"("reference") WHERE "status" <> 'rejected';
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_shape" CHECK (
  "amount_pesewas" > 0
  AND ("decided_by" IS NULL) = ("decided_at" IS NULL)
  AND ("status" = 'recorded') = ("decided_by" IS NULL)
  AND ("status" <> 'approved' OR "decided_by" <> "recorded_by")
  AND ("status" <> 'rejected' OR "note" IS NOT NULL)
);
CREATE FUNCTION payouts_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM 1 FROM "users" WHERE "id" = NEW."investor_id" FOR UPDATE;
    IF NEW."status" <> 'recorded' OR NOT EXISTS (
      SELECT 1 FROM "payout_accounts" a
      WHERE a."id" = NEW."payout_account_id" AND a."user_id" = NEW."investor_id"
        AND a."status" = 'verified'
    ) THEN
      RAISE EXCEPTION 'the payment does not go to a checked account of this investor';
    END IF;
    IF available_pesewas(NEW."investor_id") < NEW."amount_pesewas" THEN
      RAISE EXCEPTION 'the balance is too low';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD."status" <> 'recorded'
     OR (to_jsonb(NEW) - ARRAY['status', 'decided_by', 'decided_at', 'note'])
        IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['status', 'decided_by', 'decided_at', 'note']) THEN
    RAISE EXCEPTION 'a payment is decided once and cannot be edited';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER payouts_guard BEFORE INSERT OR UPDATE ON "payouts"
  FOR EACH ROW EXECUTE FUNCTION payouts_guard();
CREATE TRIGGER payouts_no_delete BEFORE DELETE ON "payouts"
  FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER payouts_no_truncate BEFORE TRUNCATE ON "payouts"
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

ALTER TABLE "ledger_entries" DROP CONSTRAINT "ledger_entries_shape";
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_shape" CHECK (
  ("deposit_id" IS NOT NULL) = ("type" = 'deposit')
  AND ("investment_id" IS NOT NULL) = ("type" IN ('investment', 'refund'))
  AND ("earning_id" IS NOT NULL) = ("type" IN ('capital', 'earnings'))
  AND ("payout_id" IS NOT NULL) = ("type" = 'payout')
  AND CASE
    WHEN "type" IN ('deposit', 'refund', 'capital', 'earnings') THEN "amount_pesewas" > 0
    WHEN "type" IN ('investment', 'payout') THEN "amount_pesewas" < 0
    ELSE "amount_pesewas" <> 0
  END
);

-- Money moves only for a real deposit, investment, earning or payment of the same person and
-- amount, and nobody can spend more than they have.
CREATE OR REPLACE FUNCTION ledger_entries_match_source() RETURNS trigger LANGUAGE plpgsql AS $$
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
  IF NEW."type" IN ('capital', 'earnings') AND NOT EXISTS (
    SELECT 1 FROM "earnings" e
    JOIN "earning_runs" r ON r."id" = e."run_id"
    JOIN "investments" i ON i."id" = e."investment_id"
    WHERE e."id" = NEW."earning_id" AND r."status" = 'approved' AND i."status" = 'matured'
      AND i."investor_id" = NEW."investor_id"
      AND NEW."amount_pesewas" =
        CASE NEW."type" WHEN 'capital' THEN e."capital_pesewas" ELSE e."amount_pesewas" END
  ) THEN
    RAISE EXCEPTION 'the credit does not match approved earnings';
  END IF;
  IF NEW."type" = 'payout' AND NOT EXISTS (
    SELECT 1 FROM "payouts" p
    WHERE p."id" = NEW."payout_id" AND p."status" = 'approved'
      AND p."investor_id" = NEW."investor_id" AND p."amount_pesewas" = -NEW."amount_pesewas"
  ) THEN
    RAISE EXCEPTION 'the entry does not match an approved payment';
  END IF;
  IF NEW."amount_pesewas" < 0 THEN
    PERFORM 1 FROM "users" WHERE "id" = NEW."investor_id" FOR UPDATE;
    IF available_pesewas(NEW."investor_id") + NEW."amount_pesewas" < 0 THEN
      RAISE EXCEPTION 'the balance is too low';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
