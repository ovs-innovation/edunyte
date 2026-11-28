import mongoose from "mongoose";
import Assignment from "../models/assignmentModel.js";
import AssignmentSubmission from "../models/assignmentSubmissionModel.js";
import Booking from "../models/bookingModel.js";
import TeacherCourse from "../models/teacherCourseModel.js";
import Course from "../models/courseModel.js";
import User from "../models/userModel.js";
import Notification from "../models/notificationModel.js";
import { getLanguageValue } from "../utils/languageHelper.js";

/**
 * Helper: Find enrolled student IDs for a given teacher and course
 */
const getEnrolledStudentIds = async (teacherId, courseId) => {
  const query = { teacherId };
  if (courseId) {
    query.courseId = courseId;
  }
  // Any booking with this teacher (paid, scheduled, completed, confirmed)
  const studentIds = await Booking.find(query).distinct("studentId");
  return studentIds;
};

// -------------------------------------------------------------
// TEACHER CONTROLLER ACTIONS
// -------------------------------------------------------------

/**
 * Teacher: Get teacher courses and sessions for assignment creation
 */
export const getTeacherCoursesAndSessions = async (req, res, next) => {
  try {
    const teacherId = req.user.id;
    const isTeacherOrAdmin = req.user.role === "admin" || req.user.role === "super_admin";

    // 1. Fetch TeacherCourse records
    const teacherCourses = await TeacherCourse.find({ teacherId })
      .populate("courseId", "name description category image status slug")
      .populate("languageIds", "name code nativeName")
      .lean();

    // 2. Fetch Teacher Bookings (live sessions)
    const bookings = await Booking.find({ teacherId })
      .populate("courseId", "name description category image status slug")
      .populate("studentId", "name email profilePicture")
      .sort({ sessionDate: -1, "lesson.scheduledAt": -1 })
      .lean();

    // 3. Map unique courses
    const courseMap = new Map();

    // Add courses from TeacherCourse
    for (const tc of teacherCourses) {
      if (tc.courseId && typeof tc.courseId === "object") {
        const cId = tc.courseId._id.toString();
        const courseName = getLanguageValue(tc.courseId.name) || "Untitled Course";
        if (!courseMap.has(cId)) {
          courseMap.set(cId, {
            _id: cId,
            name: courseName,
            status: tc.status || "approved",
            type: "course",
            image: tc.courseId.image,
            enrolledCount: 0,
            sessions: [],
          });
        }
      }
    }

    // Add / enrich courses from Bookings (sessions)
    for (const b of bookings) {
      if (b.courseId && typeof b.courseId === "object") {
        const cId = b.courseId._id.toString();
        const courseName = getLanguageValue(b.courseId.name) || "Course Session";
        if (!courseMap.has(cId)) {
          courseMap.set(cId, {
            _id: cId,
            name: courseName,
            status: "active",
            type: "session",
            image: b.courseId.image,
            enrolledCount: 0,
            sessions: [],
          });
        }
        const existing = courseMap.get(cId);
        const studentName = b.studentId ? (b.studentId.name || b.studentId.email) : "Student";
        const sessionDate = b.lesson?.scheduledAt || b.sessionDate;
        existing.sessions.push({
          bookingId: b._id.toString(),
          studentName,
          sessionDate,
          status: b.status,
        });
      }
    }

    // 4. If admin, super_admin, or if teacher has no courses assigned yet,
    // also include active courses as fallback so they are never blocked
    if (isTeacherOrAdmin || courseMap.size === 0) {
      const allActiveCourses = await Course.find({ status: "active" })
        .select("name image category status slug")
        .sort({ createdAt: -1 })
        .lean();
      for (const c of allActiveCourses) {
        const cId = c._id.toString();
        if (!courseMap.has(cId)) {
          courseMap.set(cId, {
            _id: cId,
            name: getLanguageValue(c.name) || "Course",
            status: c.status,
            type: "course",
            image: c.image,
            enrolledCount: 0,
            sessions: [],
          });
        }
      }
    }

    // Calculate enrolled student count for each course
    const courseList = Array.from(courseMap.values());
    for (const item of courseList) {
      let studentIds = await getEnrolledStudentIds(teacherId, item._id);
      if (studentIds.length === 0) {
        studentIds = await Booking.find({ courseId: item._id }).distinct("studentId");
      }
      item.enrolledCount = studentIds.length;
    }

    res.json({
      success: true,
      courses: courseList,
      count: courseList.length,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Teacher: Create new assignment or test
 */
export const createAssignment = async (req, res, next) => {
  try {
    const teacherId = req.user.id;
    const {
      title,
      description,
      type = "homework",
      courseId,
      assignedTo = "all",
      assignedStudentIds = [],
      dueDate,
      totalMarks = 100,
      passingMarks = 40,
      duration = 0,
      questions = [],
      attachments = [],
      status = "published",
    } = req.body;

    if (!title || !courseId) {
      return res.status(400).json({ message: "Title and course are required." });
    }

    // Verify teacher is associated with course
    const teacherCourse = await TeacherCourse.findOne({
      teacherId,
      courseId,
    });

    const isTeacherOrAdmin = req.user.role === "admin" || req.user.role === "super_admin";
    if (!teacherCourse && !isTeacherOrAdmin) {
      // Check if teacher has any booking for this course or if course is active
      const hasBooking = await Booking.exists({ teacherId, courseId });
      const courseExists = await Course.exists({ _id: courseId, status: "active" });
      if (!hasBooking && !courseExists) {
        return res.status(403).json({ message: "You are not assigned to teach this course." });
      }
    }

    // Determine target students
    let finalStudentIds = [];
    if (assignedTo === "specific" && Array.isArray(assignedStudentIds) && assignedStudentIds.length > 0) {
      finalStudentIds = assignedStudentIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
    } else {
      // Find all students enrolled in this teacher's course, or students who booked this course
      finalStudentIds = await getEnrolledStudentIds(teacherId, courseId);
      if (finalStudentIds.length === 0) {
        finalStudentIds = await Booking.find({ courseId }).distinct("studentId");
      }
    }

    // Calculate total marks from questions if questions are provided
    let calculatedTotalMarks = Number(totalMarks) || 100;
    if (Array.isArray(questions) && questions.length > 0) {
      const qSum = questions.reduce((sum, q) => sum + (Number(q.marks) || 1), 0);
      if (qSum > 0) {
        calculatedTotalMarks = qSum;
      }
    }

    const assignment = await Assignment.create({
      title,
      description,
      type,
      courseId,
      teacherId,
      teacherCourseId: teacherCourse?._id || null,
      assignedTo,
      assignedStudentIds: finalStudentIds,
      dueDate: dueDate ? new Date(dueDate) : null,
      totalMarks: calculatedTotalMarks,
      passingMarks: Number(passingMarks) || Math.round(calculatedTotalMarks * 0.4),
      duration: Number(duration) || 0,
      questions: Array.isArray(questions) ? questions : [],
      attachments: Array.isArray(attachments) ? attachments : [],
      status,
    });

    // Notify enrolled students in background
    if (status === "published" && finalStudentIds.length > 0) {
      const courseObj = await Course.findById(courseId).select("name");
      const courseName = getLanguageValue(courseObj?.name) || "Course";
      const notifPromises = finalStudentIds.map((studentId) =>
        Notification.create({
          userId: studentId,
          title: `New ${type === "test" ? "Test" : "Homework"} Assigned`,
          message: `Your teacher assigned "${title}" in ${courseName}. Due: ${
            dueDate ? new Date(dueDate).toLocaleDateString() : "No deadline"
          }.`,
          type: "system",
          data: { courseId, scheduledAt: dueDate ? new Date(dueDate) : null },
        }).catch(() => null)
      );
      Promise.all(notifPromises).catch(() => null);
    }

    res.status(201).json({
      success: true,
      message: `${type === "test" ? "Test" : "Homework"} created successfully.`,
      assignment,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Teacher: Get list of assignments created by this teacher
 */
export const getTeacherAssignments = async (req, res, next) => {
  try {
    const teacherId = req.user.id;
    const { courseId, type, status } = req.query;

    const query = { teacherId };
    if (courseId && mongoose.Types.ObjectId.isValid(courseId)) {
      query.courseId = courseId;
    }
    if (type && ["homework", "test"].includes(type)) {
      query.type = type;
    }
    if (status && ["published", "draft", "closed"].includes(status)) {
      query.status = status;
    }

    const assignments = await Assignment.find(query)
      .populate("courseId", "name image slug")
      .sort({ createdAt: -1 })
      .lean();

    // Attach submission statistics for each assignment
    const populated = await Promise.all(
      assignments.map(async (a) => {
        const totalSubmissions = await AssignmentSubmission.countDocuments({
          assignmentId: a._id,
        });
        const gradedSubmissions = await AssignmentSubmission.countDocuments({
          assignmentId: a._id,
          status: "graded",
        });

        // Resolve course name if multilingual
        if (a.courseId && typeof a.courseId === "object") {
          a.courseId.name = getLanguageValue(a.courseId.name);
        }

        return {
          ...a,
          stats: {
            totalAssigned: a.assignedStudentIds?.length || 0,
            totalSubmissions,
            gradedSubmissions,
            pendingEvaluation: totalSubmissions - gradedSubmissions,
          },
        };
      })
    );

    res.json({
      success: true,
      assignments: populated,
      count: populated.length,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Teacher: Get enrolled students for a specific course
 */
export const getEnrolledStudentsForCourse = async (req, res, next) => {
  try {
    const teacherId = req.user.id;
    const { courseId } = req.params;

    if (!courseId || !mongoose.Types.ObjectId.isValid(courseId)) {
      return res.status(400).json({ message: "Invalid course ID" });
    }

    let studentIds = await getEnrolledStudentIds(teacherId, courseId);
    if (studentIds.length === 0) {
      studentIds = await Booking.find({ courseId }).distinct("studentId");
    }
    const students = await User.find(
      { _id: { $in: studentIds } },
      "name email profilePicture phone"
    ).lean();

    res.json({
      success: true,
      students,
      count: students.length,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Teacher: Get single assignment details
 */
export const getAssignmentById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const assignment = await Assignment.findById(id)
      .populate("courseId", "name image slug")
      .populate("assignedStudentIds", "name email profilePicture")
      .lean();

    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found." });
    }

    if (assignment.courseId) {
      assignment.courseId.name = getLanguageValue(assignment.courseId.name);
    }

    res.json({ success: true, assignment });
  } catch (err) {
    next(err);
  }
};

/**
 * Teacher: Update assignment
 */
export const updateAssignment = async (req, res, next) => {
  try {
    const teacherId = req.user.id;
    const { id } = req.params;

    const assignment = await Assignment.findById(id);
    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found." });
    }

    const isTeacherOrAdmin = req.user.role === "admin" || req.user.role === "super_admin";
    if (assignment.teacherId.toString() !== teacherId && !isTeacherOrAdmin) {
      return res.status(403).json({ message: "Unauthorized to edit this assignment." });
    }

    const allowedFields = [
      "title",
      "description",
      "type",
      "assignedTo",
      "assignedStudentIds",
      "dueDate",
      "totalMarks",
      "passingMarks",
      "duration",
      "questions",
      "attachments",
      "status",
    ];

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        assignment[field] = req.body[field];
      }
    });

    await assignment.save();

    res.json({
      success: true,
      message: "Assignment updated successfully.",
      assignment,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Teacher: Delete assignment
 */
export const deleteAssignment = async (req, res, next) => {
  try {
    const teacherId = req.user.id;
    const { id } = req.params;

    const assignment = await Assignment.findById(id);
    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found." });
    }

    const isTeacherOrAdmin = req.user.role === "admin" || req.user.role === "super_admin";
    if (assignment.teacherId.toString() !== teacherId && !isTeacherOrAdmin) {
      return res.status(403).json({ message: "Unauthorized to delete this assignment." });
    }

    await Assignment.findByIdAndDelete(id);
    await AssignmentSubmission.deleteMany({ assignmentId: id });

    res.json({
      success: true,
      message: "Assignment and related submissions deleted successfully.",
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Teacher: View all submissions for an assignment
 */
export const getAssignmentSubmissions = async (req, res, next) => {
  try {
    const { id } = req.params;
    const assignment = await Assignment.findById(id)
      .populate("courseId", "name image")
      .lean();

    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found." });
    }

    const submissions = await AssignmentSubmission.find({ assignmentId: id })
      .populate("studentId", "name email profilePicture")
      .populate("gradedBy", "name")
      .sort({ submittedAt: -1 })
      .lean();

    // Also find all assigned students who haven't submitted yet
    const submittedStudentIds = submissions.map((s) => s.studentId?._id?.toString()).filter(Boolean);
    const assignedStudents = await User.find(
      { _id: { $in: assignment.assignedStudentIds || [] } },
      "name email profilePicture"
    ).lean();

    const pendingStudents = assignedStudents.filter(
      (student) => !submittedStudentIds.includes(student._id.toString())
    );

    res.json({
      success: true,
      assignment,
      submissions,
      pendingStudents,
      stats: {
        totalAssigned: assignedStudents.length,
        submittedCount: submissions.length,
        pendingCount: pendingStudents.length,
        gradedCount: submissions.filter((s) => s.status === "graded").length,
      },
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Teacher: Grade a student submission
 */
export const gradeSubmission = async (req, res, next) => {
  try {
    const teacherId = req.user.id;
    const { submissionId } = req.params;
    const { questionScores = [], totalScore, feedback = "" } = req.body;

    const submission = await AssignmentSubmission.findById(submissionId).populate("assignmentId");
    if (!submission) {
      return res.status(404).json({ message: "Submission not found." });
    }

    const assignment = submission.assignmentId;
    let finalScore = Number(totalScore);

    // If individual question scores provided, update each question answer
    if (Array.isArray(questionScores) && questionScores.length > 0) {
      let sum = 0;
      submission.answers = submission.answers.map((ans, idx) => {
        const update = questionScores.find((q) => q.questionIndex === ans.questionIndex || q.index === idx);
        if (update && update.marksObtained !== undefined) {
          const m = Number(update.marksObtained) || 0;
          ans.marksObtained = m;
          ans.isCorrect = m > 0;
          sum += m;
        } else {
          sum += Number(ans.marksObtained || 0);
        }
        return ans;
      });
      if (totalScore === undefined || totalScore === null) {
        finalScore = sum;
      }
    }

    finalScore = Math.max(0, Number(finalScore) || 0);
    const maxMarks = assignment?.totalMarks || 100;
    const percentage = maxMarks > 0 ? Math.min(100, Math.round((finalScore / maxMarks) * 100)) : 0;
    const passed = finalScore >= (assignment?.passingMarks || 40);

    submission.totalScore = finalScore;
    submission.percentage = percentage;
    submission.passed = passed;
    submission.feedback = feedback || "";
    submission.status = "graded";
    submission.gradedBy = teacherId;
    submission.gradedAt = new Date();

    await submission.save();

    // Notify student about graded work
    Notification.create({
      userId: submission.studentId,
      title: `${assignment?.type === "test" ? "Test" : "Homework"} Graded`,
      message: `Your teacher graded "${assignment?.title || "Assignment"}". Score: ${finalScore}/${maxMarks} (${percentage}%). ${passed ? "Passed!" : ""}`,
      type: "system",
      data: { courseId: submission.courseId },
    }).catch(() => null);

    res.json({
      success: true,
      message: "Submission graded successfully.",
      submission,
    });
  } catch (err) {
    next(err);
  }
};

// -------------------------------------------------------------
// STUDENT CONTROLLER ACTIONS
// -------------------------------------------------------------

/**
 * Student: Get all assignments & tests for courses this student is enrolled in
 */
export const getStudentAssignments = async (req, res, next) => {
  try {
    const studentId = req.user.id;
    const { type, courseId, status } = req.query;

    // Find all courses where this student has bookings (paid / scheduled / completed)
    const studentBookings = await Booking.find({
      studentId,
      paymentStatus: "paid",
    }).distinct("courseId");

    // Also include any courses where student has any confirmed/scheduled booking
    const activeBookingCourseIds = await Booking.find({
      studentId,
      status: { $in: ["scheduled", "completed", "confirmed"] },
    }).distinct("courseId");

    const allStudentCourseIds = [
      ...new Set([...studentBookings.map(String), ...activeBookingCourseIds.map(String)]),
    ].map((id) => new mongoose.Types.ObjectId(id));

    if (allStudentCourseIds.length === 0) {
      return res.json({
        success: true,
        assignments: [],
        count: 0,
        message: "You are not currently enrolled in any courses.",
      });
    }

    const query = {
      courseId: { $in: allStudentCourseIds },
      status: "published",
      $or: [
        { assignedTo: "all" },
        { assignedStudentIds: new mongoose.Types.ObjectId(studentId) },
      ],
    };

    if (courseId && mongoose.Types.ObjectId.isValid(courseId)) {
      query.courseId = courseId;
    }
    if (type && ["homework", "test"].includes(type)) {
      query.type = type;
    }

    const assignments = await Assignment.find(query)
      .populate("courseId", "name image slug")
      .populate("teacherId", "name email profilePicture")
      .sort({ dueDate: 1, createdAt: -1 })
      .lean();

    // Check submission status for each assignment
    const populated = await Promise.all(
      assignments.map(async (a) => {
        const submission = await AssignmentSubmission.findOne({
          assignmentId: a._id,
          studentId,
        })
          .select("status totalScore totalMarks percentage passed submittedAt feedback gradedAt")
          .lean();

        // Localize course name
        if (a.courseId && typeof a.courseId === "object") {
          a.courseId.name = getLanguageValue(a.courseId.name);
        }

        // For tests, do not leak question count or correct answers in listing
        const isSubmitted = !!submission;
        const isGraded = submission?.status === "graded";

        let computedStatus = "pending";
        if (isGraded) computedStatus = "graded";
        else if (isSubmitted) computedStatus = "submitted";
        else if (a.dueDate && new Date(a.dueDate) < new Date()) computedStatus = "overdue";

        return {
          ...a,
          questionsCount: a.questions?.length || 0,
          // Hide actual questions array in summary list for security/performance
          questions: undefined,
          submissionStatus: computedStatus,
          mySubmission: submission || null,
        };
      })
    );

    // Optional status filter on frontend request
    let filtered = populated;
    if (status) {
      filtered = populated.filter((item) => item.submissionStatus === status);
    }

    res.json({
      success: true,
      assignments: filtered,
      count: filtered.length,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Student: Get assignment details to view or attempt
 */
export const getStudentAssignmentDetails = async (req, res, next) => {
  try {
    const studentId = req.user.id;
    const { id } = req.params;

    const assignment = await Assignment.findById(id)
      .populate("courseId", "name image slug description")
      .populate("teacherId", "name email profilePicture")
      .lean();

    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found." });
    }

    if (assignment.courseId) {
      assignment.courseId.name = getLanguageValue(assignment.courseId.name);
    }

    // Check if student has already submitted
    const existingSubmission = await AssignmentSubmission.findOne({
      assignmentId: id,
      studentId,
    }).lean();

    // If not submitted and this is a test, STRIP correct answers so student cannot inspect!
    if (!existingSubmission && assignment.type === "test" && Array.isArray(assignment.questions)) {
      assignment.questions = assignment.questions.map((q) => ({
        _id: q._id,
        questionText: q.questionText,
        questionType: q.questionType,
        options: q.options || [],
        marks: q.marks,
      }));
    }

    res.json({
      success: true,
      assignment,
      alreadySubmitted: !!existingSubmission,
      submission: existingSubmission || null,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Student: Submit homework or attempt test
 */
export const submitAssignment = async (req, res, next) => {
  try {
    const studentId = req.user.id;
    const { id } = req.params;
    const {
      answers = [],
      submissionText = "",
      attachments = [],
      timeSpentSeconds = 0,
    } = req.body;

    const assignment = await Assignment.findById(id);
    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found." });
    }

    if (assignment.status === "closed") {
      return res.status(400).json({ message: "This assignment is closed for submissions." });
    }

    // Check if student already submitted
    const existing = await AssignmentSubmission.findOne({
      assignmentId: id,
      studentId,
    });
    if (existing) {
      return res.status(400).json({
        message: "You have already submitted this assignment.",
        submissionId: existing._id,
      });
    }

    // Process answers and auto-grade MCQ questions
    let autoGradedMarks = 0;
    let hasOpenEndedQuestions = false;

    const processedAnswers = (assignment.questions || []).map((q, idx) => {
      const studentAns = Array.isArray(answers)
        ? answers.find((a) => a.questionIndex === idx || String(a.questionId) === String(q._id)) || {}
        : {};

      let isCorrect = null;
      let marksAwarded = 0;

      if (q.questionType === "mcq") {
        const studentChoice = (studentAns.selectedOption || "").toString().trim().toLowerCase();
        const correctChoice = (q.correctAnswer || "").toString().trim().toLowerCase();

        if (studentChoice && correctChoice) {
          isCorrect = studentChoice === correctChoice;
          if (isCorrect) {
            marksAwarded = Number(q.marks) || 1;
            autoGradedMarks += marksAwarded;
          }
        } else {
          isCorrect = false;
        }
      } else {
        hasOpenEndedQuestions = true;
      }

      return {
        questionIndex: idx,
        questionText: q.questionText,
        questionType: q.questionType,
        selectedOption: studentAns.selectedOption || "",
        textAnswer: studentAns.textAnswer || "",
        fileUrl: studentAns.fileUrl || "",
        isCorrect,
        marksObtained: marksAwarded,
        maxMarks: Number(q.marks) || 1,
      };
    });

    const isTest = assignment.type === "test";
    // If all questions are MCQ and auto-evaluated, mark directly as "graded"
    const isFullyAutoGraded = isTest && !hasOpenEndedQuestions && processedAnswers.length > 0;
    const totalScore = isFullyAutoGraded ? autoGradedMarks : 0;
    const maxMarks = assignment.totalMarks || 100;
    const percentage = isFullyAutoGraded && maxMarks > 0 ? Math.round((totalScore / maxMarks) * 100) : 0;
    const passed = isFullyAutoGraded ? totalScore >= (assignment.passingMarks || 40) : false;

    const submission = await AssignmentSubmission.create({
      assignmentId: id,
      studentId,
      courseId: assignment.courseId,
      teacherId: assignment.teacherId,
      submissionType: assignment.type,
      answers: processedAnswers,
      submissionText,
      attachments: Array.isArray(attachments) ? attachments : [],
      status: isFullyAutoGraded ? "graded" : "submitted",
      totalScore,
      totalMarks: maxMarks,
      percentage,
      passed,
      timeSpentSeconds: Number(timeSpentSeconds) || 0,
      gradedAt: isFullyAutoGraded ? new Date() : null,
      feedback: isFullyAutoGraded ? "Auto-graded test result." : "",
      submittedAt: new Date(),
    });

    // Notify teacher of submission
    const studentUser = await User.findById(studentId).select("name");
    Notification.create({
      userId: assignment.teacherId,
      title: `New ${isTest ? "Test Attempt" : "Homework Submission"}`,
      message: `${studentUser?.name || "A student"} submitted work for "${assignment.title}".`,
      type: "system",
      data: { courseId: assignment.courseId },
    }).catch(() => null);

    res.status(201).json({
      success: true,
      message: isFullyAutoGraded
        ? `Test submitted and graded! Your score: ${totalScore}/${maxMarks} (${percentage}%).`
        : "Work submitted successfully! Your teacher will evaluate it.",
      submission,
      isFullyAutoGraded,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Student: Get own submission details with review/feedback
 */
export const getMySubmission = async (req, res, next) => {
  try {
    const studentId = req.user.id;
    const { id } = req.params;

    const submission = await AssignmentSubmission.findOne({
      assignmentId: id,
      studentId,
    })
      .populate("assignmentId")
      .populate("teacherId", "name email profilePicture")
      .populate("courseId", "name image")
      .lean();

    if (!submission) {
      return res.status(404).json({ message: "Submission not found." });
    }

    if (submission.courseId) {
      submission.courseId.name = getLanguageValue(submission.courseId.name);
    }

    res.json({
      success: true,
      submission,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Common: Upload attachment for assignment or homework
 */
export const uploadAssignmentFile = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    const fileUrl = `/uploads/assignments/${req.file.filename}`;
    res.json({
      success: true,
      file: {
        name: req.file.originalname,
        url: fileUrl,
        size: req.file.size,
        mimetype: req.file.mimetype,
      },
    });
  } catch (err) {
    next(err);
  }
};
