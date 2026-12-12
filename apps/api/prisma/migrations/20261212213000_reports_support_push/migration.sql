-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('draft', 'published', 'withdrawn');

-- CreateEnum
CREATE TYPE "TicketKind" AS ENUM ('question', 'complaint');

-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('open', 'answered', 'closed');

-- AlterEnum
ALTER TYPE "DocumentKind" ADD VALUE 'report_pdf';

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "emailed_at" TIMESTAMPTZ(3),
ADD COLUMN     "once_key" TEXT,
ADD COLUMN     "pushed_at" TIMESTAMPTZ(3),
ADD COLUMN     "subject_id" UUID;

-- CreateTable
CREATE TABLE "push_devices" (
    "session_id" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "ticket_id" TEXT,
    "ticket_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_devices_pkey" PRIMARY KEY ("session_id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" UUID NOT NULL,
    "cycle_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "pdf_document_id" UUID,
    "status" "ReportStatus" NOT NULL DEFAULT 'draft',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_by" UUID,
    "published_at" TIMESTAMPTZ(3),
    "withdraw_reason" TEXT,
    "withdrawn_at" TIMESTAMPTZ(3),

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" "TicketKind" NOT NULL,
    "subject" TEXT NOT NULL,
    "status" "TicketStatus" NOT NULL DEFAULT 'open',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_messages" (
    "id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "from_staff" BOOLEAN NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "push_devices_token_key" ON "push_devices"("token");

-- CreateIndex
CREATE INDEX "push_devices_ticket_at_idx" ON "push_devices"("ticket_at");

-- CreateIndex
CREATE UNIQUE INDEX "reports_pdf_document_id_key" ON "reports"("pdf_document_id");

-- CreateIndex
CREATE INDEX "reports_status_published_at_idx" ON "reports"("status", "published_at");

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_number_key" ON "support_tickets"("number");

-- CreateIndex
CREATE INDEX "support_tickets_user_id_id_idx" ON "support_tickets"("user_id", "id");

-- CreateIndex
CREATE INDEX "support_tickets_status_status_at_idx" ON "support_tickets"("status", "status_at");

-- CreateIndex
CREATE INDEX "support_messages_ticket_id_id_idx" ON "support_messages"("ticket_id", "id");

-- CreateIndex
CREATE INDEX "notifications_subject_id_idx" ON "notifications"("subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_user_id_once_key_key" ON "notifications"("user_id", "once_key");

-- AddForeignKey
ALTER TABLE "push_devices" ADD CONSTRAINT "push_devices_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_pdf_document_id_fkey" FOREIGN KEY ("pdf_document_id") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_published_by_fkey" FOREIGN KEY ("published_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- Messages from before this release stay in the app and are not sent out late.
UPDATE "notifications" SET "pushed_at" = "created_at", "emailed_at" = "created_at";
CREATE INDEX "notifications_to_push" ON "notifications"("id") WHERE "pushed_at" IS NULL;
CREATE INDEX "notifications_to_email" ON "notifications"("id") WHERE "emailed_at" IS NULL;

ALTER TABLE "reports" ADD CONSTRAINT "reports_shape" CHECK (
  ("status" = 'draft') = ("published_at" IS NULL)
  AND ("published_at" IS NULL) = ("published_by" IS NULL)
  AND ("status" = 'withdrawn') = ("withdrawn_at" IS NOT NULL)
  AND ("withdrawn_at" IS NULL) = ("withdraw_reason" IS NULL)
);
-- What investors have read stays on record as it was.
CREATE FUNCTION reports_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."status" <> 'draft' AND (
    NOT (OLD."status" = 'published' AND NEW."status" = 'withdrawn')
    OR (to_jsonb(NEW) - ARRAY['status', 'withdraw_reason', 'withdrawn_at'])
       IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['status', 'withdraw_reason', 'withdrawn_at'])
  ) THEN
    RAISE EXCEPTION 'a published report cannot be edited';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER reports_guard BEFORE UPDATE ON "reports"
  FOR EACH ROW EXECUTE FUNCTION reports_guard();
CREATE TRIGGER reports_no_delete BEFORE DELETE ON "reports"
  FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER reports_no_truncate BEFORE TRUNCATE ON "reports"
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

-- Nothing said in a complaint can be changed or removed afterwards.
CREATE TRIGGER support_messages_fixed BEFORE UPDATE OR DELETE ON "support_messages"
  FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER support_messages_no_truncate BEFORE TRUNCATE ON "support_messages"
  FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();
CREATE TRIGGER support_tickets_no_delete BEFORE DELETE ON "support_tickets"
  FOR EACH ROW EXECUTE FUNCTION refuse_change();
