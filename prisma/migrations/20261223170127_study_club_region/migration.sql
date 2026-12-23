-- AlterTable
ALTER TABLE "study_club_sessions" ADD COLUMN "regionId" TEXT;

-- CreateIndex
CREATE INDEX "study_club_sessions_regionId_idx" ON "study_club_sessions"("regionId");

-- AddForeignKey
ALTER TABLE "study_club_sessions" ADD CONSTRAINT "study_club_sessions_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "regions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
