import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import DashboardBannerTwo from "../../dashboard-common/DashboardBannerTwo";
import DashboardSidebarTwo from "../../dashboard-common/DashboardSidebarTwo";
import { useStudentStats } from "../../../hooks/useStudentStats";
import {
  getStudentAssignments,
  getStudentAssignmentDetails,
  submitAssignment,
  uploadAssignmentAttachment,
  StudentAssignmentItem,
  StudentAssignmentQuestion,
} from "../../../services/studentAssignmentService";

interface Props {
  defaultTab?: "all" | "homework" | "test";
}

const StudentAssignmentsArea: React.FC<Props> = ({ defaultTab = "all" }) => {
  const { totalLessons, completedLessons } = useStudentStats();
  const [assignments, setAssignments] = useState<StudentAssignmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeType, setActiveType] = useState<"all" | "homework" | "test">(defaultTab);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [errorMsg, setErrorMsg] = useState("");

  // Attempt / Details Modal
  const [selectedAssignment, setSelectedAssignment] = useState<StudentAssignmentItem | null>(null);
  const [modalDetails, setModalDetails] = useState<any>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Homework submission form
  const [homeworkText, setHomeworkText] = useState("");
  const [homeworkAttachments, setHomeworkAttachments] = useState<{ name: string; url: string; size?: number }[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);

  // Test attempt state
  const [testAnswers, setTestAnswers] = useState<{ questionIndex: number; selectedOption?: string; textAnswer?: string }[]>([]);
  const [timeRemaining, setTimeRemaining] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionSuccessMsg, setSubmissionSuccessMsg] = useState("");
  const [showConfirmModal, setShowConfirmModal] = useState(false);

  useEffect(() => {
    loadAssignments();
  }, [activeType, statusFilter]);

  // Test countdown timer
  useEffect(() => {
    if (timeRemaining === null || timeRemaining <= 0) return;
    const timer = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [timeRemaining]);

  const loadAssignments = async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await getStudentAssignments({
        type: activeType,
        status: statusFilter,
      });
      setAssignments(res.assignments || []);
    } catch (err: any) {
      setErrorMsg(err.message || "Could not load assignments");
    } finally {
      setLoading(false);
    }
  };

  const handleOpenAttemptModal = async (item: StudentAssignmentItem) => {
    setSelectedAssignment(item);
    setIsModalOpen(true);
    setModalLoading(true);
    setSubmissionSuccessMsg("");
    setHomeworkText("");
    setHomeworkAttachments([]);
    setTestAnswers([]);
    setTimeRemaining(null);

    try {
      const details = await getStudentAssignmentDetails(item._id);
      setModalDetails(details);

      // If test and not yet submitted, initialize timer
      if (item.type === "test" && !details.alreadySubmitted && item.duration && item.duration > 0) {
        setTimeRemaining(item.duration * 60);
      }

      // Initialize answers array for test
      if (details.assignment?.questions) {
        setTestAnswers(
          details.assignment.questions.map((_: any, idx: number) => ({
            questionIndex: idx,
            selectedOption: "",
            textAnswer: "",
          }))
        );
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load assignment details");
    } finally {
      setModalLoading(false);
    }
  };

  const handleOptionSelect = (qIdx: number, optionVal: string) => {
    const updated = [...testAnswers];
    const existing = updated.find((a) => a.questionIndex === qIdx);
    if (existing) {
      existing.selectedOption = optionVal;
    } else {
      updated.push({ questionIndex: qIdx, selectedOption: optionVal });
    }
    setTestAnswers(updated);
  };

  const handleTextAnswerChange = (qIdx: number, textVal: string) => {
    const updated = [...testAnswers];
    const existing = updated.find((a) => a.questionIndex === qIdx);
    if (existing) {
      existing.textAnswer = textVal;
    } else {
      updated.push({ questionIndex: qIdx, textAnswer: textVal });
    }
    setTestAnswers(updated);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    try {
      const uploaded = await uploadAssignmentAttachment(file);
      setHomeworkAttachments([...homeworkAttachments, uploaded]);
    } catch (err: any) {
      alert(err.message || "Upload failed");
    } finally {
      setUploadingFile(false);
      e.target.value = "";
    }
  };

  const handleSubmitAttempt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAssignment) return;

    if (selectedAssignment.type === "homework" && !homeworkText.trim() && homeworkAttachments.length === 0) {
      toast.warning("Please provide a written response or upload a file for your homework.");
      return;
    }

    // Open custom in-app confirmation modal
    setShowConfirmModal(true);
  };

  const executeSubmitAttempt = async () => {
    if (!selectedAssignment) return;
    setIsSubmitting(true);
    try {
      const payload: any = {
        answers: testAnswers,
        submissionText: homeworkText.trim(),
        attachments: homeworkAttachments,
      };

      const res = await submitAssignment(selectedAssignment._id, payload);
      toast.success(res.message || "Submitted successfully!");
      setSubmissionSuccessMsg(res.message || "Submitted successfully!");

      setShowConfirmModal(false);

      // Refresh details
      const updatedDetails = await getStudentAssignmentDetails(selectedAssignment._id);
      setModalDetails(updatedDetails);
      loadAssignments();
    } catch (err: any) {
      toast.error(err.message || "Submission failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  };

  return (
    <section className="dashboard__area section-pb-120">
      <div className="container">
        <DashboardBannerTwo totalLessons={totalLessons} completedLessons={completedLessons} />
        <div className="dashboard__inner-wrap">
          <div className="row">
            <DashboardSidebarTwo />
            <div className="col-lg-9">
              <div className="dashboard__content-wrap">
                {/* Header Title */}
                <div className="dashboard__content-title d-flex justify-content-between align-items-center flex-wrap gap-2">
                  <h4 className="title">Assignments &amp; Tests</h4>
                </div>

                {/* Filter Tabs */}
                <div className="dashboard__nav-wrap mb-30">
                  <ul className="nav nav-tabs" role="tablist">
                    <li className="nav-item">
                      <button
                        className={`nav-link ${activeType === "all" ? "active" : ""}`}
                        onClick={() => setActiveType("all")}
                      >
                        All Work
                      </button>
                    </li>
                    <li className="nav-item">
                      <button
                        className={`nav-link ${activeType === "homework" ? "active" : ""}`}
                        onClick={() => setActiveType("homework")}
                      >
                        Homework
                      </button>
                    </li>
                    <li className="nav-item">
                      <button
                        className={`nav-link ${activeType === "test" ? "active" : ""}`}
                        onClick={() => setActiveType("test")}
                      >
                        Tests &amp; Quizzes
                      </button>
                    </li>
                  </ul>
                </div>

                {/* Status Sub-filter pills */}
                <div className="d-flex gap-2 flex-wrap mb-4">
                  {["all", "pending", "submitted", "graded"].map((st) => {
                    const isActive = statusFilter === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        style={{
                          borderRadius: "20px",
                          padding: "6px 16px",
                          fontSize: "13px",
                          fontWeight: isActive ? 600 : 500,
                          border: isActive ? "1px solid #5751e1" : "1px solid #cbd5e1",
                          backgroundColor: isActive ? "#5751e1" : "#ffffff",
                          color: isActive ? "#ffffff" : "#475569",
                          cursor: "pointer",
                          transition: "all 0.15s ease",
                          boxShadow: isActive ? "0 2px 6px rgba(87, 81, 225, 0.25)" : "none",
                        }}
                      >
                        {st.charAt(0).toUpperCase() + st.slice(1)}
                      </button>
                    );
                  })}
                </div>

                {/* Content Cards */}
                {loading ? (
                  <div className="text-center py-5">
                    <div className="spinner-border text-primary" role="status"></div>
                    <p className="mt-3 text-muted">Loading your assignments &amp; tests...</p>
                  </div>
                ) : errorMsg ? (
                  <div className="alert alert-warning py-4 text-center">{errorMsg}</div>
                ) : assignments.length === 0 ? (
                  <div className="text-center py-5 bg-light rounded-3 p-4">
                    <i className="fas fa-clipboard-list fa-3x text-muted mb-3"></i>
                    <h5>No assignments or tests found</h5>
                    <p className="text-muted small">
                      {statusFilter !== "all" || activeType !== "all"
                        ? "No tasks match your filter criteria."
                        : "Your teachers haven't assigned any tests or homework for your enrolled courses yet."}
                    </p>
                  </div>
                ) : (
                  <div className="row g-4">
                    {assignments.map((item) => {
                      const isTest = item.type === "test";
                      const courseTitle =
                        typeof item.courseId?.name === "string"
                          ? item.courseId.name
                          : item.courseId?.name?.en || "Course";
                      const isGraded = item.submissionStatus === "graded";
                      const isSubmitted = item.submissionStatus === "submitted";
                      const isPending = item.submissionStatus === "pending" || item.submissionStatus === "overdue";

                      return (
                        <div key={item._id} className="col-md-6">
                          <div
                            className="card h-100 border shadow-sm p-4 d-flex flex-column justify-content-between"
                            style={{ borderRadius: "12px", borderTop: isTest ? "4px solid #8b5cf6" : "4px solid #3b82f6" }}
                          >
                            <div>
                              <div className="d-flex justify-content-between align-items-center mb-2">
                                <span
                                  className={`badge ${
                                    isTest ? "bg-purple text-white" : "bg-primary text-white"
                                  }`}
                                  style={{
                                    backgroundColor: isTest ? "#8b5cf6" : "#0284c7",
                                    fontSize: "11px",
                                    padding: "4px 8px",
                                    borderRadius: "6px",
                                  }}
                                >
                                  {isTest ? "Test / Quiz" : "Homework"}
                                </span>

                                <span className="badge bg-light text-dark border">
                                  {item.totalMarks} Marks
                                </span>
                              </div>

                              <h5 className="card-title mb-1" style={{ fontSize: "16px", fontWeight: "600" }}>
                                {item.title}
                              </h5>
                              <p className="text-primary small mb-2" style={{ fontWeight: "500" }}>
                                {courseTitle}
                              </p>

                              {item.teacherId?.name && (
                                <p className="text-muted small mb-2">
                                  <i className="fas fa-user-tie me-1"></i> Teacher: {item.teacherId.name}
                                </p>
                              )}

                              {item.description && (
                                <p
                                  className="text-muted small mb-3"
                                  style={{
                                    overflow: "hidden",
                                    display: "-webkit-box",
                                    WebkitLineClamp: 2,
                                    WebkitBoxOrient: "vertical",
                                  }}
                                >
                                  {item.description}
                                </p>
                              )}

                              <div className="border-top pt-2 mt-2 text-muted small">
                                {item.dueDate && (
                                  <div className="d-flex justify-content-between mb-1">
                                    <span>Due Date:</span>
                                    <span className="fw-semibold text-dark">
                                      {new Date(item.dueDate).toLocaleDateString()}
                                    </span>
                                  </div>
                                )}
                                {isTest && item.duration ? (
                                  <div className="d-flex justify-content-between mb-1">
                                    <span>Duration:</span>
                                    <span className="fw-semibold text-dark">{item.duration} mins</span>
                                  </div>
                                ) : null}
                              </div>
                            </div>

                            {/* Status & Action */}
                            <div className="border-top pt-3 mt-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
                              {isGraded ? (
                                <div>
                                  <span className="badge bg-success-subtle text-success border border-success p-1 px-2">
                                    Graded: {item.mySubmission?.totalScore} / {item.totalMarks} (
                                    {item.mySubmission?.percentage}%)
                                  </span>
                                </div>
                              ) : isSubmitted ? (
                                <span className="badge bg-info-subtle text-info border border-info p-1 px-2">
                                  Submitted - Under Review
                                </span>
                              ) : item.submissionStatus === "overdue" ? (
                                <span className="badge bg-danger-subtle text-danger border border-danger p-1 px-2">
                                  Overdue
                                </span>
                              ) : (
                                <span className="badge bg-warning-subtle text-warning border border-warning p-1 px-2">
                                  Pending
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => handleOpenAttemptModal(item)}
                                style={{
                                  borderRadius: "8px",
                                  fontSize: "13px",
                                  fontWeight: 600,
                                  padding: "8px 16px",
                                  cursor: "pointer",
                                  boxShadow: "none",
                                  border: isGraded
                                    ? "1px solid #16a34a"
                                    : isSubmitted
                                    ? "1px solid #0284c7"
                                    : "none",
                                  backgroundColor: isPending
                                    ? isTest
                                      ? "#7c3aed"
                                      : "#0284c7"
                                    : "#ffffff",
                                  color: isPending
                                    ? "#ffffff"
                                    : isGraded
                                    ? "#16a34a"
                                    : "#0284c7",
                                  transition: "all 0.15s ease",
                                }}
                              >
                                {isGraded
                                  ? "View Results & Feedback"
                                  : isSubmitted
                                  ? "View Submission"
                                  : isTest
                                  ? "Attempt Test"
                                  : "Submit Homework"}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ---------------- INTERACTIVE ATTEMPT / SUBMISSION MODAL ---------------- */}
      {isModalOpen && selectedAssignment && (
        <div
          className="modal fade show d-block"
          tabIndex={-1}
          style={{ backgroundColor: "rgba(0,0,0,0.65)", zIndex: 1050 }}
        >
          <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
            <div className="modal-content shadow-lg border-0" style={{ borderRadius: "14px" }}>
              <div className="modal-header border-bottom p-4" style={{ backgroundColor: "#ffffff", borderRadius: "14px 14px 0 0" }}>
                <div className="w-100">
                  <div className="d-flex align-items-center justify-content-between mb-2">
                    <span
                      className="badge text-white px-3 py-1.5"
                      style={{
                        backgroundColor: selectedAssignment.type === "test" ? "#8b5cf6" : "#0284c7",
                        fontSize: "12px",
                        fontWeight: 600,
                        borderRadius: "20px",
                      }}
                    >
                      {selectedAssignment.type === "test" ? "Test Assessment" : "Homework Task"}
                    </span>
                    <button
                      type="button"
                      className="btn-close"
                      onClick={() => setIsModalOpen(false)}
                      aria-label="Close"
                      style={{ padding: "8px" }}
                    ></button>
                  </div>
                  <h4 className="modal-title mb-2 text-dark" style={{ fontWeight: "700", fontSize: "20px" }}>
                    {selectedAssignment.title}
                  </h4>
                  <div className="d-flex flex-wrap gap-2 align-items-center">
                    <span className="badge bg-light text-secondary border px-2.5 py-1.5" style={{ fontSize: "12px", fontWeight: 500 }}>
                      <i className="fas fa-award text-primary me-1"></i>
                      Total Marks: <strong className="text-dark ms-1">{selectedAssignment.totalMarks}</strong>
                    </span>
                    {selectedAssignment.passingMarks && (
                      <span className="badge bg-light text-secondary border px-2.5 py-1.5" style={{ fontSize: "12px", fontWeight: 500 }}>
                        <i className="fas fa-check-circle text-success me-1"></i>
                        Passing: <strong className="text-dark ms-1">{selectedAssignment.passingMarks}</strong>
                      </span>
                    )}
                    {selectedAssignment.duration > 0 && (
                      <span className="badge bg-light text-secondary border px-2.5 py-1.5" style={{ fontSize: "12px", fontWeight: 500 }}>
                        <i className="fas fa-clock text-warning me-1"></i>
                        Duration: <strong className="text-dark ms-1">{selectedAssignment.duration} mins</strong>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="modal-body p-4">
                {modalLoading ? (
                  <div className="text-center py-5">
                    <div className="spinner-border text-primary" role="status"></div>
                    <p className="mt-2 text-muted small">Loading details...</p>
                  </div>
                ) : modalDetails?.alreadySubmitted ? (
                  /* ================= GRADED / SUBMITTED REVIEW VIEW ================= */
                  <div>
                    {submissionSuccessMsg && (
                      <div className="alert alert-success d-flex align-items-center mb-4">
                        <i className="fas fa-check-circle me-2 fa-lg"></i>
                        <span>{submissionSuccessMsg}</span>
                      </div>
                    )}

                    <div className="card p-3 mb-4 bg-light border-0">
                      <div className="row text-center">
                        <div className="col-4 border-end">
                          <p className="text-muted small mb-1">Status</p>
                          <h6 className="mb-0 text-capitalize text-primary">
                            {modalDetails.submission?.status === "graded" ? "Evaluated" : "Submitted"}
                          </h6>
                        </div>
                        <div className="col-4 border-end">
                          <p className="text-muted small mb-1">Your Score</p>
                          <h5 className="mb-0 text-success">
                            {modalDetails.submission?.totalScore} / {selectedAssignment.totalMarks}
                          </h5>
                          {modalDetails.submission?.status === "graded" && (
                            <span className="small text-muted">({modalDetails.submission?.percentage}%)</span>
                          )}
                        </div>
                        <div className="col-4">
                          <p className="text-muted small mb-1">Result</p>
                          <h6
                            className={`mb-0 ${
                              modalDetails.submission?.passed ? "text-success" : "text-danger"
                            }`}
                          >
                            {modalDetails.submission?.status === "graded"
                              ? modalDetails.submission?.passed
                                ? "Passed"
                                : "Did Not Pass"
                              : "Under Review"}
                          </h6>
                        </div>
                      </div>
                    </div>

                    {/* Teacher Feedback */}
                    {modalDetails.submission?.feedback && (
                      <div className="alert alert-info mb-4">
                        <h6 className="alert-heading small fw-bold mb-1">
                          <i className="fas fa-comment-dots me-1"></i> Teacher Remarks &amp; Feedback:
                        </h6>
                        <p className="mb-0 small">{modalDetails.submission.feedback}</p>
                      </div>
                    )}

                    {/* Student's written solution */}
                    {modalDetails.submission?.submissionText && (
                      <div className="card p-3 mb-3 border">
                        <h6 className="small fw-bold text-muted mb-1">Your Submitted Response:</h6>
                        <p className="small mb-0" style={{ whiteSpace: "pre-wrap" }}>
                          {modalDetails.submission.submissionText}
                        </p>
                      </div>
                    )}

                    {/* Student's attached solution files */}
                    {modalDetails.submission?.attachments?.length > 0 && (
                      <div className="mb-4">
                        <h6 className="small fw-bold text-muted mb-2">Your Uploaded Files:</h6>
                        <div className="d-flex gap-2 flex-wrap">
                          {modalDetails.submission.attachments.map((file: any, idx: number) => (
                            <a
                              key={idx}
                              href={file.url}
                              target="_blank"
                              rel="noreferrer"
                              className="d-inline-flex align-items-center gap-1"
                              style={{
                                borderRadius: "8px",
                                padding: "6px 12px",
                                fontSize: "13px",
                                fontWeight: 500,
                                border: "1px solid #cbd5e1",
                                backgroundColor: "#ffffff",
                                color: "#334155",
                                textDecoration: "none",
                              }}
                            >
                              <i className="fas fa-paperclip me-1 text-primary"></i>
                              {file.name || "Solution Attachment"}
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Test Question Answers Review */}
                    {modalDetails.submission?.answers?.length > 0 && (
                      <div>
                        <h6 className="fw-bold mb-3">Questions &amp; Your Answers:</h6>
                        <div className="space-y-3">
                          {modalDetails.submission.answers.map((ans: any, idx: number) => (
                            <div
                              key={idx}
                              className={`p-3 rounded-3 border mb-3 ${
                                ans.isCorrect === true
                                  ? "border-success bg-success-subtle"
                                  : ans.isCorrect === false
                                  ? "border-danger bg-danger-subtle"
                                  : "border-light bg-light"
                              }`}
                            >
                              <div className="d-flex justify-content-between mb-1">
                                <span className="fw-bold small">
                                  Q{idx + 1}: {ans.questionText}
                                </span>
                                <span className="badge bg-secondary">
                                  {ans.marksObtained} / {ans.maxMarks} Marks
                                </span>
                              </div>

                              {ans.questionType === "mcq" ? (
                                <p className="small mb-0">
                                  Your Choice: <strong>{ans.selectedOption || "None"}</strong>{" "}
                                  {ans.isCorrect ? (
                                    <span className="text-success ms-2">
                                      <i className="fas fa-check"></i> Correct
                                    </span>
                                  ) : (
                                    <span className="text-danger ms-2">
                                      <i className="fas fa-times"></i> Incorrect
                                    </span>
                                  )}
                                </p>
                              ) : (
                                <p className="small mb-0">
                                  Your Answer: <em>{ans.textAnswer || "No answer entered"}</em>
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  /* ================= ATTEMPT / SUBMIT WORK FORM ================= */
                  <form onSubmit={handleSubmitAttempt}>
                    {/* Instructions */}
                    {modalDetails?.assignment?.description && (
                      <div
                        className="p-3 mb-4 rounded-3 d-flex align-items-start gap-2.5"
                        style={{
                          backgroundColor: "#f8fafc",
                          border: "1px solid #e2e8f0",
                          borderRadius: "10px",
                        }}
                      >
                        <i className="fas fa-info-circle text-primary mt-1" style={{ fontSize: "16px" }}></i>
                        <div>
                          <strong className="small text-dark d-block mb-1">Instructions &amp; Overview:</strong>
                          <p className="small text-secondary mb-0" style={{ whiteSpace: "pre-wrap", lineHeight: "1.5" }}>
                            {modalDetails.assignment.description}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Teacher attachments to download */}
                    {modalDetails?.assignment?.attachments?.length > 0 && (
                      <div className="mb-4">
                        <label className="form-label small fw-bold text-muted mb-2">
                          <i className="fas fa-paperclip me-1 text-primary"></i> Reference Material / Question Paper:
                        </label>
                        <div className="d-flex gap-2 flex-wrap">
                          {modalDetails.assignment.attachments.map((att: any, idx: number) => (
                            <a
                              key={idx}
                              href={att.url}
                              target="_blank"
                              rel="noreferrer"
                              className="d-inline-flex align-items-center gap-2"
                              style={{
                                borderRadius: "8px",
                                padding: "6px 12px",
                                fontSize: "13px",
                                fontWeight: 500,
                                border: "1px solid #cbd5e1",
                                backgroundColor: "#ffffff",
                                color: "#334155",
                                textDecoration: "none",
                              }}
                            >
                              <i className="fas fa-download text-primary"></i>
                              <span>{att.name || "Download Resource"}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Test Countdown Timer Header */}
                    {selectedAssignment.type === "test" && timeRemaining !== null && (
                      <div
                        className="p-3 rounded-3 d-flex justify-content-between align-items-center mb-4"
                        style={{
                          background: timeRemaining < 300
                            ? "linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)"
                            : "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)",
                          border: timeRemaining < 300 ? "1px solid #f87171" : "none",
                          color: timeRemaining < 300 ? "#991b1b" : "#ffffff",
                          boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
                        }}
                      >
                        <div className="d-flex align-items-center gap-2.5">
                          <span
                            className="d-inline-flex align-items-center justify-content-center rounded-circle"
                            style={{
                              width: "36px",
                              height: "36px",
                              backgroundColor: timeRemaining < 300 ? "rgba(239, 68, 68, 0.15)" : "rgba(255, 255, 255, 0.12)",
                              color: timeRemaining < 300 ? "#dc2626" : "#fbbf24",
                            }}
                          >
                            <i className="fas fa-stopwatch fa-lg"></i>
                          </span>
                          <div>
                            <span className="small fw-bold d-block" style={{ lineHeight: "1.2" }}>
                              Timed Assessment
                            </span>
                            <span style={{ opacity: 0.75, fontSize: "11px" }}>
                              {timeRemaining < 300 ? "⚠️ Time is almost up! Review and submit." : "Answers will auto-submit when timer expires"}
                            </span>
                          </div>
                        </div>

                        <div>
                          <span
                            className="badge px-3 py-2 fw-bold"
                            style={{
                              fontSize: "15px",
                              letterSpacing: "1px",
                              backgroundColor: timeRemaining < 300 ? "#ef4444" : "rgba(255, 255, 255, 0.15)",
                              color: "#ffffff",
                              border: timeRemaining < 300 ? "none" : "1px solid rgba(255, 255, 255, 0.25)",
                              fontFamily: "monospace",
                              borderRadius: "8px",
                            }}
                          >
                            <i className="far fa-clock me-1.5"></i>
                            {formatTimer(timeRemaining)}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* ============ TEST QUESTIONS ============ */}
                    {selectedAssignment.type === "test" &&
                      modalDetails?.assignment?.questions?.length > 0 && (
                        <div className="mb-4">
                          <div className="d-flex justify-content-between align-items-center mb-3 pb-2 border-bottom">
                            <h6 className="fw-bold mb-0 text-dark">
                              <i className="fas fa-list-ol text-primary me-2"></i>
                              Questions ({modalDetails.assignment.questions.length})
                            </h6>
                            <span className="small text-muted">
                              Answered: <strong className="text-primary">{testAnswers.filter(a => a.selectedOption || a.textAnswer?.trim()).length}</strong> / {modalDetails.assignment.questions.length}
                            </span>
                          </div>

                          {modalDetails.assignment.questions.map((q: any, idx: number) => {
                            const curAns = testAnswers.find((a) => a.questionIndex === idx);

                            return (
                              <div
                                key={idx}
                                className="p-3 p-md-4 mb-3 rounded-3"
                                style={{
                                  backgroundColor: "#ffffff",
                                  border: "1px solid #e2e8f0",
                                  boxShadow: "0 1px 3px rgba(0,0,0,0.03)",
                                  borderRadius: "12px",
                                }}
                              >
                                <div className="d-flex justify-content-between align-items-start gap-2 mb-3">
                                  <div className="d-flex align-items-start gap-2.5">
                                    <span
                                      className="badge rounded-pill mt-0.5"
                                      style={{
                                        backgroundColor: "#e0e7ff",
                                        color: "#4338ca",
                                        fontSize: "12px",
                                        fontWeight: 700,
                                        padding: "4px 10px",
                                        flexShrink: 0,
                                      }}
                                    >
                                      Q{idx + 1}
                                    </span>
                                    <h6 className="mb-0 fw-bold text-dark" style={{ fontSize: "15px", lineHeight: "1.4" }}>
                                      {q.questionText}
                                    </h6>
                                  </div>
                                  <span
                                    className="badge rounded-pill bg-light text-secondary border px-2.5 py-1"
                                    style={{ fontSize: "11px", fontWeight: 600, flexShrink: 0 }}
                                  >
                                    {q.marks || 1} Mark{(q.marks || 1) > 1 ? "s" : ""}
                                  </span>
                                </div>

                                {q.questionType === "mcq" && q.options?.length > 0 ? (
                                  <div className="d-flex flex-column gap-2 mt-2">
                                    {q.options.map((opt: string, optIdx: number) => {
                                      const isSelected = curAns?.selectedOption === opt;
                                      const optionLetter = String.fromCharCode(65 + optIdx);

                                      return (
                                        <div
                                          key={optIdx}
                                          onClick={() => handleOptionSelect(idx, opt)}
                                          className="d-flex align-items-center justify-content-between p-3 rounded-3"
                                          style={{
                                            cursor: "pointer",
                                            border: isSelected ? "2px solid #6366f1" : "1.5px solid #e2e8f0",
                                            backgroundColor: isSelected ? "rgba(99, 102, 241, 0.06)" : "#ffffff",
                                            transition: "all 0.15s ease-in-out",
                                            boxShadow: isSelected ? "0 2px 8px rgba(99, 102, 241, 0.12)" : "none",
                                          }}
                                          onMouseEnter={(e) => {
                                            if (!isSelected) {
                                              e.currentTarget.style.borderColor = "#94a3b8";
                                              e.currentTarget.style.backgroundColor = "#f8fafc";
                                            }
                                          }}
                                          onMouseLeave={(e) => {
                                            if (!isSelected) {
                                              e.currentTarget.style.borderColor = "#e2e8f0";
                                              e.currentTarget.style.backgroundColor = "#ffffff";
                                            }
                                          }}
                                        >
                                          <div className="d-flex align-items-center gap-3">
                                            {/* Choice Letter Circle */}
                                            <span
                                              className="d-inline-flex align-items-center justify-content-center rounded-circle fw-bold"
                                              style={{
                                                width: "32px",
                                                height: "32px",
                                                fontSize: "13px",
                                                backgroundColor: isSelected ? "#6366f1" : "#f1f5f9",
                                                color: isSelected ? "#ffffff" : "#475569",
                                                border: isSelected ? "none" : "1px solid #cbd5e1",
                                                flexShrink: 0,
                                              }}
                                            >
                                              {optionLetter}
                                            </span>

                                            {/* Option Label */}
                                            <span
                                              style={{
                                                fontSize: "14px",
                                                fontWeight: isSelected ? "600" : "400",
                                                color: isSelected ? "#312e81" : "#1e293b",
                                                wordBreak: "break-word",
                                              }}
                                            >
                                              {opt}
                                            </span>
                                          </div>

                                          {/* Custom Radio Circle Check */}
                                          <div
                                            className="d-flex align-items-center justify-content-center rounded-circle"
                                            style={{
                                              width: "22px",
                                              height: "22px",
                                              border: isSelected ? "2px solid #6366f1" : "2px solid #cbd5e1",
                                              backgroundColor: isSelected ? "#6366f1" : "transparent",
                                              flexShrink: 0,
                                              marginLeft: "12px",
                                            }}
                                          >
                                            {isSelected && (
                                              <i className="fas fa-check text-white" style={{ fontSize: "10px" }}></i>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <div className="mt-2">
                                    <textarea
                                      className="form-control"
                                      rows={4}
                                      placeholder="Type your explanation or response in detail here..."
                                      value={curAns?.textAnswer || ""}
                                      onChange={(e) => handleTextAnswerChange(idx, e.target.value)}
                                      style={{
                                        borderRadius: "10px",
                                        borderColor: "#cbd5e1",
                                        fontSize: "14px",
                                        padding: "12px",
                                      }}
                                    ></textarea>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                    {/* ============ HOMEWORK SUBMISSION FIELDS ============ */}
                    {selectedAssignment.type === "homework" && (
                      <div className="space-y-4 mb-4">
                        <div className="mb-3">
                          <label className="form-label small fw-bold text-dark">
                            <i className="fas fa-pencil-alt text-primary me-1"></i> Your Written Response / Solution:
                          </label>
                          <textarea
                            className="form-control"
                            rows={6}
                            placeholder="Type your homework answers, explanations, or project links here..."
                            value={homeworkText}
                            onChange={(e) => setHomeworkText(e.target.value)}
                            style={{
                              borderRadius: "10px",
                              borderColor: "#cbd5e1",
                              fontSize: "14px",
                              padding: "12px",
                            }}
                          ></textarea>
                        </div>

                        <div className="mb-3">
                          <label className="form-label small fw-bold text-dark d-block mb-1">
                            <i className="fas fa-upload text-primary me-1"></i> Upload Solution Documents (PDF, Word, Images, Zip):
                          </label>
                          <input
                            type="file"
                            className="form-control form-control-sm"
                            onChange={handleFileUpload}
                            disabled={uploadingFile}
                            accept=".pdf,.doc,.docx,.txt,.zip,.png,.jpg,.jpeg"
                            style={{ borderRadius: "8px", padding: "8px" }}
                          />
                          {uploadingFile && (
                            <div className="d-flex align-items-center gap-2 mt-2 text-primary small">
                              <span className="spinner-border spinner-border-sm"></span>
                              <span>Uploading file...</span>
                            </div>
                          )}

                          {homeworkAttachments.length > 0 && (
                            <div className="d-flex gap-2 flex-wrap mt-3">
                              {homeworkAttachments.map((f, i) => (
                                <span
                                  key={i}
                                  className="badge bg-light text-dark border p-2 d-flex align-items-center gap-2"
                                  style={{ borderRadius: "8px", fontSize: "12px" }}
                                >
                                  <i className="fas fa-file-alt text-primary"></i>
                                  <span>{f.name}</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setHomeworkAttachments(homeworkAttachments.filter((_, idx) => idx !== i))
                                    }
                                    className="btn-close btn-close-sm"
                                    aria-label="Remove"
                                  ></button>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    <div
                      className="modal-footer border-top p-3 d-flex justify-content-between align-items-center"
                      style={{
                        backgroundColor: "#f8fafc",
                        borderRadius: "0 0 14px 14px",
                        margin: "-1.5rem -1.5rem -1.5rem -1.5rem",
                        marginTop: "1.5rem",
                      }}
                    >
                      <button
                        type="button"
                        style={{
                          borderRadius: "8px",
                          fontWeight: 500,
                          fontSize: "14px",
                          padding: "8px 18px",
                          border: "1px solid #cbd5e1",
                          backgroundColor: "#ffffff",
                          color: "#475569",
                          cursor: "pointer",
                          boxShadow: "none",
                        }}
                        onClick={() => setIsModalOpen(false)}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="px-4 py-2 text-white d-flex align-items-center gap-2"
                        style={{
                          borderRadius: "8px",
                          fontWeight: 600,
                          fontSize: "14px",
                          background: selectedAssignment.type === "test"
                            ? "linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)"
                            : "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
                          border: "none",
                          cursor: "pointer",
                          boxShadow: "0 2px 8px rgba(99, 102, 241, 0.25)",
                        }}
                      >
                        {isSubmitting ? (
                          <>
                            <span className="spinner-border spinner-border-sm"></span>
                            <span>Submitting...</span>
                          </>
                        ) : (
                          <>
                            <i className="fas fa-paper-plane"></i>
                            <span>{selectedAssignment.type === "test" ? "Submit Test" : "Submit Homework"}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= BEAUTIFUL CONFIRMATION POPUP MODAL ================= */}
      {showConfirmModal && (
        <div
          className="modal fade show d-block"
          tabIndex={-1}
          style={{
            backgroundColor: "rgba(15, 23, 42, 0.72)",
            backdropFilter: "blur(6px)",
            WebkitBackdropFilter: "blur(6px)",
            zIndex: 1070,
          }}
        >
          <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: "440px" }}>
            <div
              className="modal-content border-0 p-4 text-center"
              style={{
                borderRadius: "20px",
                backgroundColor: "#ffffff",
                boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
              }}
            >
              {/* Animated / styled Icon */}
              <div
                className="mx-auto mb-3 d-flex align-items-center justify-content-center rounded-circle"
                style={{
                  width: "68px",
                  height: "68px",
                  backgroundColor: selectedAssignment?.type === "test" ? "#ede9fe" : "#e0f2fe",
                  color: selectedAssignment?.type === "test" ? "#7c3aed" : "#0284c7",
                  boxShadow: selectedAssignment?.type === "test"
                    ? "0 0 0 8px rgba(124, 58, 237, 0.1)"
                    : "0 0 0 8px rgba(2, 132, 199, 0.1)",
                }}
              >
                <i
                  className={selectedAssignment?.type === "test" ? "fas fa-flag-checkered fa-2x" : "fas fa-paper-plane fa-2x"}
                ></i>
              </div>

              {/* Title */}
              <h4 className="fw-bold mb-2 text-dark" style={{ fontSize: "20px" }}>
                {selectedAssignment?.type === "test" ? "Submit Test Assessment?" : "Submit Homework?"}
              </h4>

              {/* Dynamic Summary info */}
              {selectedAssignment?.type === "test" && (
                <div
                  className="p-3 rounded-3 mb-3 text-start w-100"
                  style={{ backgroundColor: "#f8fafc", border: "1px solid #e2e8f0" }}
                >
                  <div className="d-flex justify-content-between small text-muted mb-1">
                    <span>Questions Answered:</span>
                    <strong className="text-dark">
                      {testAnswers.filter((a) => a.selectedOption || a.textAnswer?.trim()).length} of {modalDetails?.assignment?.questions?.length || 0}
                    </strong>
                  </div>
                  {timeRemaining !== null && (
                    <div className="d-flex justify-content-between small text-muted">
                      <span>Time Remaining:</span>
                      <strong className="text-primary">{formatTimer(timeRemaining)}</strong>
                    </div>
                  )}
                </div>
              )}

              {/* Description / Notice */}
              <p className="text-secondary small mb-4" style={{ lineHeight: "1.5" }}>
                Are you sure you want to finalize and submit your work?{" "}
                <span className="text-danger fw-semibold d-block mt-1">
                  Once submitted, your answers cannot be edited or retaken.
                </span>
              </p>

              {/* Buttons */}
              <div className="d-flex gap-2 justify-content-center">
                <button
                  type="button"
                  disabled={isSubmitting}
                  className="px-4 py-2"
                  style={{
                    borderRadius: "10px",
                    fontWeight: 600,
                    fontSize: "14px",
                    border: "1px solid #cbd5e1",
                    backgroundColor: "#f8fafc",
                    color: "#475569",
                    cursor: "pointer",
                    boxShadow: "none",
                  }}
                  onClick={() => setShowConfirmModal(false)}
                >
                  Review Answers
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-white d-flex align-items-center gap-2"
                  style={{
                    borderRadius: "10px",
                    fontWeight: 600,
                    fontSize: "14px",
                    background: selectedAssignment?.type === "test"
                      ? "linear-gradient(135deg, #7c3aed 0%, #6366f1 100%)"
                      : "linear-gradient(135deg, #0284c7 0%, #2563eb 100%)",
                    border: "none",
                    cursor: "pointer",
                    boxShadow: "0 4px 14px rgba(99, 102, 241, 0.35)",
                  }}
                  onClick={executeSubmitAttempt}
                >
                  {isSubmitting ? (
                    <>
                      <span className="spinner-border spinner-border-sm"></span>
                      <span>Submitting...</span>
                    </>
                  ) : (
                    <>
                      <i className="fas fa-check"></i>
                      <span>Yes, Submit Now</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default StudentAssignmentsArea;
