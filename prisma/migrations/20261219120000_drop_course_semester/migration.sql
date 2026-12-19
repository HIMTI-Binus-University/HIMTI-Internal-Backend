BEGIN;

DROP INDEX "courses_public_code_key";
ALTER TABLE "courses"
    DROP CONSTRAINT "courses_semester_positive",
    DROP COLUMN "semester";

CREATE UNIQUE INDEX "courses_public_code_key"
ON "courses" (lower(btrim("code")))
WHERE "status" = 'ACTIVE' AND "code" IS NOT NULL;

COMMIT;
