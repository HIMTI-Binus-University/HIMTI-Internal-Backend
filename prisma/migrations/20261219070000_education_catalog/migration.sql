BEGIN;

ALTER TABLE "courses" ADD COLUMN "icon" VARCHAR(50);
ALTER TABLE "study_club_sessions" ADD COLUMN "lecturer" VARCHAR(255);

-- Session recordings inherit their course, including when the session moves.
ALTER TABLE "education_videos"
    ALTER COLUMN "sessionId" DROP NOT NULL,
    ADD COLUMN "courseId" TEXT,
    ADD COLUMN "tutor" VARCHAR(255),
    ADD CONSTRAINT "education_videos_source_check" CHECK (num_nonnulls("sessionId", "courseId") = 1),
    ADD CONSTRAINT "education_videos_courseId_fkey" FOREIGN KEY ("courseId")
        REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "education_videos_courseId_idx" ON "education_videos"("courseId");

CREATE TABLE "education_announcements" (
    "id" TEXT PRIMARY KEY DEFAULT 'hero' CHECK ("id" = 'hero'),
    "text" VARCHAR(255) NOT NULL,
    "link" VARCHAR(2048) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false
);

COMMIT;
