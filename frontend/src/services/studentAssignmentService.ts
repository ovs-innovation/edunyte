import { getStoredToken } from "./authService";

const API_BASE_URL = "/api";

export interface StudentAssignmentQuestion {
  _id?: string;
  questionText: string;
  questionType: "mcq" | "text" | "file_upload";
  options?: string[];
  marks: number;
}

export interface StudentAssignmentItem {
  _id: string;
  title: string;
  description?: string;
  type: "homework" | "test";
  courseId: {
    _id: string;
    name: string | Record<string, string>;
    image?: string;
    slug?: string;
  };
  teacherId: {
    _id: string;
    name: string;
    email: string;
    profilePicture?: string;
  };
  dueDate?: string;
  totalMarks: number;
  passingMarks: number;
  duration?: number;
  questionsCount?: number;
  questions?: StudentAssignmentQuestion[];
  attachments?: { name: string; url: string; size?: number }[];
  submissionStatus: "pending" | "submitted" | "graded" | "overdue";
  mySubmission?: {
    _id: string;
    status: "submitted" | "graded" | "in_progress";
    totalScore: number;
    totalMarks: number;
    percentage: number;
    passed: boolean;
    submittedAt: string;
    feedback?: string;
    gradedAt?: string;
  };
  createdAt: string;
}

export interface StudentSubmissionDetails {
  _id: string;
  assignmentId: StudentAssignmentItem;
  teacherId: {
    _id: string;
    name: string;
    email: string;
  };
  courseId: {
    _id: string;
    name: string | Record<string, string>;
  };
  submissionType: "homework" | "test";
  answers: {
    questionIndex: number;
    questionText: string;
    questionType: string;
    selectedOption?: string;
    textAnswer?: string;
    fileUrl?: string;
    isCorrect?: boolean;
    marksObtained?: number;
    maxMarks?: number;
  }[];
  submissionText?: string;
  attachments?: { name: string; url: string; size?: number }[];
  status: "submitted" | "graded" | "in_progress";
  totalScore: number;
  totalMarks: number;
  percentage: number;
  passed: boolean;
  feedback?: string;
  timeSpentSeconds?: number;
  submittedAt: string;
  gradedAt?: string;
}

const getHeaders = () => {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  return headers;
};

export const getStudentAssignments = async (params?: {
  type?: string;
  courseId?: string;
  status?: string;
}): Promise<{ assignments: StudentAssignmentItem[]; count: number }> => {
  const query = new URLSearchParams();
  if (params?.type && params.type !== "all") query.append("type", params.type);
  if (params?.courseId && params.courseId !== "all") query.append("courseId", params.courseId);
  if (params?.status && params.status !== "all") query.append("status", params.status);

  const qs = query.toString() ? `?${query.toString()}` : "";
  const res = await fetch(`${API_BASE_URL}/assignments/student${qs}`, {
    headers: getHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Failed to load assignments");
  return data;
};

export const getStudentAssignmentDetails = async (
  id: string
): Promise<{
  assignment: StudentAssignmentItem;
  alreadySubmitted: boolean;
  submission: StudentSubmissionDetails | null;
}> => {
  const res = await fetch(`${API_BASE_URL}/assignments/student/${id}`, {
    headers: getHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Failed to load assignment details");
  return data;
};

export const submitAssignment = async (
  id: string,
  payload: {
    answers?: any[];
    submissionText?: string;
    attachments?: any[];
    timeSpentSeconds?: number;
  }
): Promise<{
  success: boolean;
  message: string;
  submission: StudentSubmissionDetails;
  isFullyAutoGraded?: boolean;
}> => {
  const res = await fetch(`${API_BASE_URL}/assignments/student/${id}/submit`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Failed to submit assignment");
  return data;
};

export const getMySubmission = async (
  id: string
): Promise<{ submission: StudentSubmissionDetails }> => {
  const res = await fetch(`${API_BASE_URL}/assignments/student/${id}/my-submission`, {
    headers: getHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Failed to load submission");
  return data;
};

export const uploadAssignmentAttachment = async (
  file: File
): Promise<{ name: string; url: string; size: number }> => {
  const token = getStoredToken();
  const formData = new FormData();
  formData.append("file", file);

  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE_URL}/assignments/upload`, {
    method: "POST",
    headers,
    body: formData,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Upload failed");
  return data.file;
};
