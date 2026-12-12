-- Two-factor sign-in can be turned off in development, so an active staff account may lack a
-- secret. The API refuses to sign such an account in wherever two-factor is on.
ALTER TABLE "users" DROP CONSTRAINT "users_role_shape";
ALTER TABLE "users" ADD CONSTRAINT "users_role_shape" CHECK (
  CASE WHEN "role" = 'investor'
    THEN "phone" IS NOT NULL AND "password_hash" IS NOT NULL AND "status" <> 'invited'
    ELSE "phone" IS NULL AND ("status" <> 'active' OR "password_hash" IS NOT NULL)
  END
);
