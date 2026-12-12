-- CreateEnum
CREATE TYPE "InvestorType" AS ENUM ('retail', 'qualified');

-- CreateEnum
CREATE TYPE "SourceOfFunds" AS ENUM ('salary', 'business', 'savings', 'farming', 'property', 'remittance', 'gift', 'other');

-- CreateEnum
CREATE TYPE "KycStatus" AS ENUM ('pending', 'approved', 'rejected', 'more_info');

-- CreateEnum
CREATE TYPE "KycResult" AS ENUM ('waiting', 'passed', 'failed');

-- CreateEnum
CREATE TYPE "DocumentKind" AS ENUM ('ghana_card_front', 'ghana_card_back', 'selfie', 'qualified_proof');

-- CreateTable
CREATE TABLE "investor_profiles" (
    "user_id" UUID NOT NULL,
    "full_name" TEXT,
    "date_of_birth" DATE,
    "address" TEXT,
    "occupation" TEXT,
    "next_of_kin_name" TEXT,
    "next_of_kin_relationship" TEXT,
    "next_of_kin_phone" TEXT,
    "annual_income_pesewas" BIGINT,
    "other_crowdfunding_pesewas" BIGINT,
    "source_of_funds" "SourceOfFunds",
    "investor_type" "InvestorType",
    "deposit_reference" TEXT,
    "ghana_card_hash" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "investor_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "kyc_checks" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_job_id" TEXT,
    "ghana_card_no" TEXT NOT NULL,
    "ghana_card_hash" TEXT NOT NULL,
    "result" "KycResult" NOT NULL DEFAULT 'waiting',
    "result_checks" JSONB NOT NULL DEFAULT '{}',
    "result_at" TIMESTAMPTZ(3),
    "status" "KycStatus" NOT NULL DEFAULT 'pending',
    "reason" TEXT,
    "reviewed_by" UUID,
    "reviewed_at" TIMESTAMPTZ(3),
    "consented_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "kyc_checks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "storage_key" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_DocumentToKycCheck" (
    "A" UUID NOT NULL,
    "B" UUID NOT NULL,

    CONSTRAINT "_DocumentToKycCheck_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "investor_profiles_deposit_reference_key" ON "investor_profiles"("deposit_reference");

-- CreateIndex
CREATE UNIQUE INDEX "investor_profiles_ghana_card_hash_key" ON "investor_profiles"("ghana_card_hash");

-- CreateIndex
CREATE UNIQUE INDEX "kyc_checks_provider_job_id_key" ON "kyc_checks"("provider_job_id");

-- CreateIndex
CREATE INDEX "kyc_checks_user_id_id_idx" ON "kyc_checks"("user_id", "id");

-- CreateIndex
CREATE INDEX "kyc_checks_status_id_idx" ON "kyc_checks"("status", "id");

-- CreateIndex
CREATE INDEX "kyc_checks_result_created_at_idx" ON "kyc_checks"("result", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "documents_storage_key_key" ON "documents"("storage_key");

-- CreateIndex
CREATE INDEX "documents_owner_id_kind_id_idx" ON "documents"("owner_id", "kind", "id");

-- CreateIndex
CREATE INDEX "notifications_user_id_id_idx" ON "notifications"("user_id", "id");

-- CreateIndex
CREATE INDEX "_DocumentToKycCheck_B_index" ON "_DocumentToKycCheck"("B");

-- AddForeignKey
ALTER TABLE "investor_profiles" ADD CONSTRAINT "investor_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kyc_checks" ADD CONSTRAINT "kyc_checks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kyc_checks" ADD CONSTRAINT "kyc_checks_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DocumentToKycCheck" ADD CONSTRAINT "_DocumentToKycCheck_A_fkey" FOREIGN KEY ("A") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_DocumentToKycCheck" ADD CONSTRAINT "_DocumentToKycCheck_B_fkey" FOREIGN KEY ("B") REFERENCES "kyc_checks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Deposit references, for example ALM-000123.
CREATE SEQUENCE "deposit_reference_seq";

-- One submission under review at a time.
CREATE UNIQUE INDEX "kyc_checks_one_pending" ON "kyc_checks"("user_id") WHERE "status" = 'pending';

-- Whatever the application does: nobody is approved without a passed check and a named reviewer,
-- and an investor is always told why they were not approved.
ALTER TABLE "kyc_checks" ADD CONSTRAINT "kyc_checks_review_shape" CHECK (
  CASE "status"
    WHEN 'pending' THEN "reviewed_by" IS NULL
    WHEN 'approved' THEN "result" = 'passed' AND "reviewed_by" IS NOT NULL
    ELSE "reviewed_by" IS NOT NULL AND "reason" IS NOT NULL
  END
);

ALTER TABLE "investor_profiles" ADD CONSTRAINT "investor_profiles_money_not_negative" CHECK (
  "annual_income_pesewas" >= 0 AND "other_crowdfunding_pesewas" >= 0
);
