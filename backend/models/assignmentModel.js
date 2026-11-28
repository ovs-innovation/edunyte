import mongoose from "mongoose";

const questionSchema = new mongoose.Schema({
  questionText: {
    type: String,
    required: true,
    trim: true,
  },
  questionType: {
    type: String,
    enum: ["mcq", "text", "file_upload"],
    default: "mcq",
  },
  options: {
    type: [String],
    default: [],
  },
  correctAnswer: {
    type: String,
    trim: true,
    default: "",
  },
  marks: {
    type: Number,
    default: 1,
    min: 0,
  },
});

const assignmentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    type: {
      type: String,
      enum: ["homework", "test"],
      default: "homework",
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
    teacherCourseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TeacherCourse",
      default: null,
    },
    assignedTo: {
      type: String,
      enum: ["all", "specific"],
      default: "all",
    },
    assignedStudentIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    dueDate: {
      type: Date,
      default: null,
    },
    totalMarks: {
      type: Number,
      default: 100,
      min: 0,
    },
    passingMarks: {
      type: Number,
      default: 40,
      min: 0,
    },
    duration: {
      type: Number, // in minutes for timed tests (0 or null = untimed)
      default: 0,
    },
    questions: {
      type: [questionSchema],
      default: [],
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
      enum: ["published", "draft", "closed"],
      default: "published",
      index: true,
    },
  },
  { timestamps: true }
);

// Indexes for fast lookup
assignmentSchema.index({ teacherId: 1, courseId: 1, type: 1 });
assignmentSchema.index({ courseId: 1, status: 1 });

const Assignment = mongoose.model("Assignment", assignmentSchema);
export default Assignment;
