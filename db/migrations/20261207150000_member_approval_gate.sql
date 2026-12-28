ALTER TABLE "User" ADD COLUMN "statusReason" TEXT;
ALTER TABLE "User" ADD COLUMN "studentId" TEXT;
ALTER TABLE "User" ADD COLUMN "departmentBatch" TEXT;
CREATE UNIQUE INDEX "User_collegeId_studentId_key" ON "User"("collegeId", "studentId");
