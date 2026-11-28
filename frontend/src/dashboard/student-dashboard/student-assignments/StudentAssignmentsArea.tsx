import React, { useEffect, useState } from "react";
import DashboardBannerTwo from "../../dashboard-common/DashboardBannerTwo";
import DashboardSidebarTwo from "../../dashboard-common/DashboardSidebarTwo";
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

  const handleSubmitAttempt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAssignment) return;

    if (selectedAssignment.type === "homework" && !homeworkText.trim() && homeworkAttachments.length === 0) {
      alert("Please provide a written response or upload a file for your homework.");
      return;
    }

    if (!window.confirm("Are you sure you want to submit your work? You cannot edit it after submitting.")) {
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: any = {
        answers: testAnswers,
        submissionText: homeworkText.trim(),
        attachments: homeworkAttachments,
      };

      const res = await submitAssignment(selectedAssignment._id, payload);
      setSubmissionSuccessMsg(res.message || "Submitted successfully!");

      // Refresh details
      const updatedDetails = await getStudentAssignmentDetails(selectedAssignment._id);
      setModalDetails(updatedDetails);
      loadAssignments();
    } catch (err: any) {
      alert(err.message || "Submission failed");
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
        <DashboardBannerTwo />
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
                <div className="d-flex gap-2 flex-wrap mb-25">
                  {["all", "pending", "submitted", "graded"].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`btn btn-sm ${
                        statusFilter === st ? "btn-primary text-white" : "btn-outline-secondary"
                      }`}
                      style={{ borderRadius: "20px", padding: "4px 14px", fontSize: "13px" }}
                    >
                      {st.charAt(0).toUpperCase() + st.slice(1)}
                    </button>
                  ))}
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
                                className={`btn btn-sm ${
                                  isGraded
                                    ? "btn-outline-success"
                                    : isSubmitted
                                    ? "btn-outline-info"
                                    : isTest
                                    ? "btn-primary"
                                    : "btn-primary"
                                }`}
                                style={{
                                  borderRadius: "6px",
                                  fontSize: "12px",
                                  padding: "6px 14px",
                                  backgroundColor: isPending ? (isTest ? "#8b5cf6" : "#0284c7") : undefined,
                                  borderColor: isPending ? (isTest ? "#8b5cf6" : "#0284c7") : undefined,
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
              <div className="modal-header bg-light border-bottom">
                <div>
                  <span
                    className="badge mb-1 text-white"
                    style={{ backgroundColor: selectedAssignment.type === "test" ? "#8b5cf6" : "#0284c7" }}
                  >
                    {selectedAssignment.type === "test" ? "Test Assessment" : "Homework Task"}
                  </span>
                  <h5 className="modal-title mb-0" style={{ fontWeight: "700" }}>
                    {selectedAssignment.title}
                  </h5>
                  <p className="text-muted small mb-0">Total Marks: {selectedAssignment.totalMarks}</p>
                </div>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Close"
                ></button>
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
                              className="btn btn-sm btn-outline-primary"
                            >
                              <i className="fas fa-paperclip me-1"></i>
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
                      <div className="alert alert-secondary p-3 mb-4">
                        <h6 className="alert-heading small fw-bold mb-1">
                          <i className="fas fa-info-circle me-1"></i> Instructions:
                        </h6>
                        <p className="small mb-0" style={{ whiteSpace: "pre-wrap" }}>
                          {modalDetails.assignment.description}
                        </p>
                      </div>
                    )}

                    {/* Teacher attachments to download */}
                    {modalDetails?.assignment?.attachments?.length > 0 && (
                      <div className="mb-4">
                        <label className="form-label small fw-bold text-muted">
                          Reference Material / Question Paper:
                        </label>
                        <div className="d-flex gap-2 flex-wrap">
                          {modalDetails.assignment.attachments.map((att: any, idx: number) => (
                            <a
                              key={idx}
                              href={att.url}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-sm btn-outline-secondary"
                            >
                              <i className="fas fa-download me-1 text-primary"></i>
                              {att.name || "Download Resource"}
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Test Countdown Timer Header */}
                    {selectedAssignment.type === "test" && timeRemaining !== null && (
                      <div className="p-3 bg-dark text-white rounded-3 d-flex justify-content-between align-items-center mb-4">
                        <span className="small fw-bold">
                          <i className="fas fa-stopwatch me-1 text-warning"></i> Timed Test
                        </span>
                        <span
                          className={`badge ${
                            timeRemaining < 300 ? "bg-danger" : "bg-warning text-dark"
                          }`}
                          style={{ fontSize: "14px", padding: "6px 12px" }}
                        >
                          Time Left: {formatTimer(timeRemaining)}
                        </span>
                      </div>
                    )}

                    {/* ============ TEST QUESTIONS ============ */}
                    {selectedAssignment.type === "test" &&
                      modalDetails?.assignment?.questions?.length > 0 && (
                        <div className="space-y-4 mb-4">
                          <h6 className="fw-bold mb-3">Questions:</h6>
                          {modalDetails.assignment.questions.map((q: any, idx: number) => {
                            const curAns = testAnswers.find((a) => a.questionIndex === idx);

                            return (
                              <div key={idx} className="card p-3 mb-3 border">
                                <div className="d-flex justify-content-between mb-2">
                                  <h6 className="card-subtitle small fw-bold text-dark">
                                    Q{idx + 1}: {q.questionText}
                                  </h6>
                                  <span className="badge bg-light text-dark border">
                                    {q.marks || 1} Mark{(q.marks || 1) > 1 ? "s" : ""}
                                  </span>
                                </div>

                                {q.questionType === "mcq" && q.options?.length > 0 ? (
                                  <div className="mt-2">
                                    {q.options.map((opt: string, optIdx: number) => (
                                      <div key={optIdx} className="form-check mb-1">
                                        <input
                                          className="form-check-input"
                                          type="radio"
                                          name={`q-${idx}`}
                                          id={`q-${idx}-opt-${optIdx}`}
                                          checked={curAns?.selectedOption === opt}
                                          onChange={() => handleOptionSelect(idx, opt)}
                                          required={idx === 0}
                                        />
                                        <label
                                          className="form-check-label small"
                                          htmlFor={`q-${idx}-opt-${optIdx}`}
                                          style={{ cursor: "pointer" }}
                                        >
                                          {opt}
                                        </label>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="mt-2">
                                    <textarea
                                      className="form-control form-control-sm"
                                      rows={3}
                                      placeholder="Write your answer here..."
                                      value={curAns?.textAnswer || ""}
                                      onChange={(e) => handleTextAnswerChange(idx, e.target.value)}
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
                      <div className="space-y-3 mb-4">
                        <div className="mb-3">
                          <label className="form-label small fw-bold">Your Written Response / Solution:</label>
                          <textarea
                            className="form-control"
                            rows={5}
                            placeholder="Type your homework answers, explanations, or links here..."
                            value={homeworkText}
                            onChange={(e) => setHomeworkText(e.target.value)}
                          ></textarea>
                        </div>

                        <div className="mb-3">
                          <label className="form-label small fw-bold d-block">
                            Upload Solution Documents (PDF, Word, Images, Zip):
                          </label>
                          <input
                            type="file"
                            className="form-control form-control-sm"
                            onChange={handleFileUpload}
                            disabled={uploadingFile}
                            accept=".pdf,.doc,.docx,.txt,.zip,.png,.jpg,.jpeg"
                          />
                          {uploadingFile && (
                            <small className="text-primary mt-1 d-block">Uploading file...</small>
                          )}

                          {homeworkAttachments.length > 0 && (
                            <div className="d-flex gap-2 flex-wrap mt-2">
                              {homeworkAttachments.map((f, i) => (
                                <span key={i} className="badge bg-light text-dark border p-2">
                                  <i className="fas fa-file me-1 text-primary"></i>
                                  {f.name}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setHomeworkAttachments(homeworkAttachments.filter((_, idx) => idx !== i))
                                    }
                                    className="btn-close btn-close-sm ms-2"
                                    aria-label="Remove"
                                  ></button>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="modal-footer border-top px-0 pb-0">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setIsModalOpen(false)}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="btn btn-primary btn-sm px-4"
                        style={{
                          backgroundColor: selectedAssignment.type === "test" ? "#8b5cf6" : "#0284c7",
                          borderColor: selectedAssignment.type === "test" ? "#8b5cf6" : "#0284c7",
                        }}
                      >
                        {isSubmitting ? "Submitting..." : selectedAssignment.type === "test" ? "Submit Test" : "Submit Homework"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default StudentAssignmentsArea;
