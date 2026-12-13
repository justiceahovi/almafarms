-- When a cycle is expected to end and investors are paid. Earnings in the app build up until then.
ALTER TABLE "cycles" ADD COLUMN "ends_on" DATE;
ALTER TABLE "cycles" ADD CONSTRAINT "cycles_ends_after_closing" CHECK ("ends_on" IS NULL OR "ends_on" > "closes_on");
