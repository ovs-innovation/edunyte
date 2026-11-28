import mongoose from "mongoose";

const studentAnswerSchema = new mongoose.Schema({
  questionIndex: {
    type: Number,
    required: true,
  },
  questionText: {
    type: String,
    default: "",
  },
  questionType: {
    type: String,
    enum: ["mcq", "text", "file_upload"],
    default: "text",
  },
  selectedOption: {
    type: String,
    default: "",
  },
  textAnswer: {
    type: String,
    default: "",
  },
  fileUrl: {
    type: String,
    default: "",
  },
  isCorrect: {
    type: Boolean,
    default: null,
  },
  marksObtained: {
    type: Number,
    default: 0,
    min: 0,
  },
  maxMarks: {
    type: Number,
    default: 1,
    min: 0,
  },
});

const assignmentSubmissionSchema = new mongoose.Schema(
  {
    assignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Assignment",
      required: true,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
      index: true,
    },
    teacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    submissionType: {
      type: String,
      enum: ["homework", "test"],
      default: "homework",
    },
    answers: {
      type: [studentAnswerSchema],
      default: [],
    },
    submissionText: {
      type: String,
      default: "",
    },
    attachments: [
      {
        name: { type: String, default: "" },
        url: { type: String, required: true },
        size: { type: Number, default: 0 },
      },
    ],
    status: {
      type: String,
      enum: ["submitted", "graded", "in_progress"],
      default: "submitted",
      index: true,
    },
    totalScore: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalMarks: {
      type: Number,
      default: 100,
      min: 0,
    },
    percentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    passed: {
      type: Boolean,
      default: false,
    },
    feedback: {
      type: String,
      default: "",
    },
    timeSpentSeconds: {
      type: Number,
      default: 0,
    },
    gradedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    gradedAt: {
      type: Date,
      default: null,
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Compound index to ensure 1 submission per student per assignment (or easy lookup)
assignmentSubmissionSchema.index({ assignmentId: 1, studentId: 1 }, { unique: true });
assignmentSubmissionSchema.index({ studentId: 1, courseId: 1 });
assignmentSubmissionSchema.index({ teacherId: 1, status: 1 });

const AssignmentSubmission = mongoose.model(
  "AssignmentSubmission",
  assignmentSubmissionSchema
);
export default AssignmentSubmission;
