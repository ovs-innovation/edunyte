import express from "express";
import { verifyToken } from "../middlewares/authMiddleware.js";
import assignmentUpload from "../utils/assignmentUploadConfig.js";
import {
  createAssignment,
  getTeacherAssignments,
  getTeacherCoursesAndSessions,
  getEnrolledStudentsForCourse,
  getAssignmentById,
  updateAssignment,
  deleteAssignment,
  getAssignmentSubmissions,
  gradeSubmission,
  getStudentAssignments,
  getStudentAssignmentDetails,
  submitAssignment,
  getMySubmission,
  uploadAssignmentFile,
} from "../controllers/assignmentController.js";

const router = express.Router();

// All assignment routes require authentication
router.use(verifyToken);

// Common upload route
router.post("/upload", assignmentUpload.single("file"), uploadAssignmentFile);

// Teacher assignment routes
router.post("/teacher", createAssignment);
router.get("/teacher", getTeacherAssignments);
router.get("/teacher/my-courses", getTeacherCoursesAndSessions);
router.get("/teacher/course/:courseId/students", getEnrolledStudentsForCourse);
router.get("/teacher/:id/submissions", getAssignmentSubmissions);
router.post("/teacher/submissions/:submissionId/grade", gradeSubmission);
router.get("/teacher/:id", getAssignmentById);
router.put("/teacher/:id", updateAssignment);
router.delete("/teacher/:id", deleteAssignment);

// Student assignment routes
router.get("/student", getStudentAssignments);
router.get("/student/:id/my-submission", getMySubmission);
router.get("/student/:id", getStudentAssignmentDetails);
router.post("/student/:id/submit", submitAssignment);

export default router;
