import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Plus,
  BookOpen,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  HelpCircle,
  Users,
  Trash2,
  Edit,
  UploadCloud,
  FileCheck,
  Search,
  ExternalLink,
  Award,
  ChevronRight,
  X,
  Eye,
} from "lucide-react";
import {
  AssignmentsAPI,
  AssignmentItem,
  AssignmentQuestion,
  AssignmentSubmissionItem,
  TeacherCourseAPI,
  TeacherCourseJoinAPI,
  BookingAPI,
} from "@/lib/api";
import { getLanguageValue } from "@/lib/languageHelper";
import { useToast } from "@/hooks/use-toast";
import { useConfirmDialog } from "@/hooks/use-confirm-dialog";
import { cn } from "@/lib/utils";

export default function TeacherAssignmentsPage() {
  const { toast } = useToast();
  const { confirm, ConfirmDialog } = useConfirmDialog();
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [selectedCourseFilter, setSelectedCourseFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "homework" | "test">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);

  // Create / Edit modal state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formType, setFormType] = useState<"homework" | "test">("homework");
  const [formCourseId, setFormCourseId] = useState("");
  const [formAssignedTo, setFormAssignedTo] = useState<"all" | "specific">("all");
  const [formAssignedStudentIds, setFormAssignedStudentIds] = useState<string[]>([]);
  const [enrolledStudents, setEnrolledStudents] = useState<any[]>([]);
  const [formDueDate, setFormDueDate] = useState("");
  const [formTotalMarks, setFormTotalMarks] = useState<number>(100);
  const [formPassingMarks, setFormPassingMarks] = useState<number>(40);
  const [formDuration, setFormDuration] = useState<number>(30);
  const [formQuestions, setFormQuestions] = useState<AssignmentQuestion[]>([]);
  const [formAttachments, setFormAttachments] = useState<{ name: string; url: string; size?: number }[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);

  // Submissions Modal State
  const [submissionsModalOpen, setSubmissionsModalOpen] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState<AssignmentItem | null>(null);
  const [submissionsList, setSubmissionsList] = useState<AssignmentSubmissionItem[]>([]);
  const [pendingStudentsList, setPendingStudentsList] = useState<any[]>([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);
  const [inspectingSubmission, setInspectingSubmission] = useState<AssignmentSubmissionItem | null>(null);

  // Grading form state
  const [gradingScore, setGradingScore] = useState<number>(0);
  const [gradingFeedback, setGradingFeedback] = useState("");
  const [gradingQuestionScores, setGradingQuestionScores] = useState<{ questionIndex: number; marksObtained: number }[]>([]);
  const [savingGrade, setSavingGrade] = useState(false);

  useEffect(() => {
    loadCoursesAndAssignments();
  }, []);

  const loadCoursesAndAssignments = async () => {
    setLoading(true);
    try {
      let fetchedCourses: Array<{ _id: string; name: string; enrolledCount?: number; type?: string; sessions?: any[] }> = [];

      // 1. Try dedicated teacher courses and sessions endpoint
      try {
        const res = await AssignmentsAPI.getTeacherCourses();
        if (res.courses && res.courses.length > 0) {
          fetchedCourses = res.courses;
        }
      } catch (e) {
        console.warn("AssignmentsAPI.getTeacherCourses fallback:", e);
      }

      // 2. Fallbacks if needed
      if (fetchedCourses.length === 0) {
        const [approvedRes, allCoursesRes, bookingsRes] = await Promise.all([
          TeacherCourseJoinAPI.getMyCourses("approved").catch(() => ({ teacherCourses: [] })),
          TeacherCourseJoinAPI.getMyCourses().catch(() => ({ teacherCourses: [] })),
          BookingAPI.getTeacherBookings().catch(() => ({ bookings: [] })),
        ]);

        const courseMap = new Map<string, { _id: string; name: string; enrolledCount?: number; type?: string }>();

        const addTc = (tc: any) => {
          if (!tc?.courseId) return;
          const cid = typeof tc.courseId === "object" ? tc.courseId._id : tc.courseId;
          const rawName = typeof tc.courseId === "object" ? tc.courseId.name : null;
          const cname = getLanguageValue(rawName) || (typeof rawName === "string" ? rawName : "Course");
          if (cid && !courseMap.has(cid)) {
            courseMap.set(cid, { _id: cid, name: cname, enrolledCount: 0, type: "course" });
          }
        };

        (approvedRes.teacherCourses || []).forEach(addTc);
        (allCoursesRes.teacherCourses || []).forEach(addTc);

        (bookingsRes.bookings || []).forEach((b: any) => {
          if (!b?.courseId) return;
          const cid = typeof b.courseId === "object" ? b.courseId._id : b.courseId;
          const rawName = typeof b.courseId === "object" ? b.courseId.name : null;
          const cname = getLanguageValue(rawName) || (typeof rawName === "string" ? rawName : "Course Session");
          if (cid && !courseMap.has(cid)) {
            courseMap.set(cid, { _id: cid, name: cname, enrolledCount: 1, type: "session" });
          }
        });

        fetchedCourses = Array.from(courseMap.values());
      }

      // 3. Fallback to available courses if still empty so user is never blocked
      if (fetchedCourses.length === 0) {
        try {
          const availRes = await TeacherCourseJoinAPI.getAvailableCourses();
          if (availRes.courses && availRes.courses.length > 0) {
            fetchedCourses = availRes.courses.map((c: any) => ({
              _id: c._id,
              name: getLanguageValue(c.name) || (typeof c.name === "string" ? c.name : "Course"),
              enrolledCount: 0,
              type: "course",
            }));
          }
        } catch {
          // ignore
        }
      }

      setCourses(fetchedCourses);

      const assignmentsRes = await AssignmentsAPI.list().catch(() => ({ assignments: [] }));
      setAssignments(assignmentsRes.assignments || []);
    } catch (err: any) {
      toast({ title: "Failed to load assignments", description: err?.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCreateModal = () => {
    setEditingId(null);
    setFormTitle("");
    setFormDescription("");
    setFormType("homework");
    const defaultCourseId = courses[0]?._id || "";
    setFormCourseId(defaultCourseId);
    setFormAssignedTo("all");
    setFormAssignedStudentIds([]);
    setFormDueDate("");
    setFormTotalMarks(100);
    setFormPassingMarks(40);
    setFormDuration(30);
    setFormQuestions([]);
    setFormAttachments([]);
    setDialogOpen(true);

    if (defaultCourseId) {
      loadEnrolledStudentsForCourse(defaultCourseId);
    }
  };

  const handleCourseChange = (courseId: string) => {
    setFormCourseId(courseId);
    loadEnrolledStudentsForCourse(courseId);
  };

  const loadEnrolledStudentsForCourse = async (courseId: string) => {
    try {
      const res = await AssignmentsAPI.getEnrolledStudents(courseId);
      setEnrolledStudents(res.students || []);
    } catch {
      setEnrolledStudents([]);
    }
  };

  const handleAddQuestion = () => {
    setFormQuestions([
      ...formQuestions,
      {
        questionText: "",
        questionType: "mcq",
        options: ["", "", "", ""],
        correctAnswer: "",
        marks: 5,
      },
    ]);
  };

  const handleUpdateQuestion = (index: number, field: keyof AssignmentQuestion, value: any) => {
    const updated = [...formQuestions];
    updated[index] = { ...updated[index], [field]: value };
    setFormQuestions(updated);

    // Auto-update total marks
    const sum = updated.reduce((acc, q) => acc + (Number(q.marks) || 0), 0);
    if (sum > 0) {
      setFormTotalMarks(sum);
      setFormPassingMarks(Math.round(sum * 0.4));
    }
  };

  const handleUpdateOption = (qIdx: number, optIdx: number, val: string) => {
    const updated = [...formQuestions];
    const opts = [...(updated[qIdx].options || [])];
    opts[optIdx] = val;
    updated[qIdx].options = opts;
    setFormQuestions(updated);
  };

  const handleRemoveQuestion = (index: number) => {
    const updated = formQuestions.filter((_, i) => i !== index);
    setFormQuestions(updated);
    const sum = updated.reduce((acc, q) => acc + (Number(q.marks) || 0), 0);
    if (sum > 0) {
      setFormTotalMarks(sum);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    try {
      const uploaded = await AssignmentsAPI.uploadFile(file);
      setFormAttachments([...formAttachments, uploaded]);
      toast({ title: "Attachment uploaded successfully" });
    } catch (err: any) {
      toast({ title: "Upload failed", description: err?.message, variant: "destructive" });
    } finally {
      setUploadingFile(false);
      e.target.value = "";
    }
  };

  const handleRemoveAttachment = (index: number) => {
    setFormAttachments(formAttachments.filter((_, i) => i !== index));
  };

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      toast({ title: "Please enter a title", variant: "destructive" });
      return;
    }
    if (!formCourseId) {
      toast({ title: "Please select a course", variant: "destructive" });
      return;
    }

    setSubmitting(true);
    try {
      const payload: any = {
        title: formTitle.trim(),
        description: formDescription.trim(),
        type: formType,
        courseId: formCourseId,
        assignedTo: formAssignedTo,
        assignedStudentIds: formAssignedTo === "specific" ? formAssignedStudentIds : [],
        dueDate: formDueDate ? new Date(formDueDate).toISOString() : null,
        totalMarks: Number(formTotalMarks) || 100,
        passingMarks: Number(formPassingMarks) || 40,
        duration: formType === "test" ? Number(formDuration) || 0 : 0,
        questions: formQuestions,
        attachments: formAttachments,
        status: "published",
      };

      if (editingId) {
        await AssignmentsAPI.update(editingId, payload);
        toast({ title: "Assignment updated successfully!" });
      } else {
        await AssignmentsAPI.create(payload);
        toast({ title: `${formType === "test" ? "Test" : "Homework"} created & assigned to students!` });
      }

      setDialogOpen(false);
      loadCoursesAndAssignments();
    } catch (err: any) {
      toast({ title: "Failed to save assignment", description: err?.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenEdit = async (item: AssignmentItem) => {
    setEditingId(item._id);
    setFormTitle(item.title);
    setFormDescription(item.description || "");
    setFormType(item.type);
    const cId = typeof item.courseId === "object" ? item.courseId?._id : item.courseId;
    setFormCourseId(cId || "");
    setFormAssignedTo(item.assignedTo || "all");
    setFormAssignedStudentIds(item.assignedStudentIds?.map((s) => (typeof s === "object" ? s._id : s)) || []);
    setFormDueDate(item.dueDate ? new Date(item.dueDate).toISOString().slice(0, 16) : "");
    setFormTotalMarks(item.totalMarks || 100);
    setFormPassingMarks(item.passingMarks || 40);
    setFormDuration(item.duration || 30);
    setFormQuestions(item.questions || []);
    setFormAttachments(item.attachments || []);
    setDialogOpen(true);

    if (cId) {
      loadEnrolledStudentsForCourse(cId);
    }
  };

  const handleDeleteAssignment = async (id: string) => {
    const ok = await confirm({
      title: "Delete Assignment?",
      description: "Are you sure you want to delete this assignment and all its submissions? This action cannot be undone.",
      confirmText: "Delete",
      variant: "destructive",
    });
    if (!ok) return;
    try {
      await AssignmentsAPI.delete(id);
      toast({ title: "Assignment deleted" });
      setAssignments(assignments.filter((a) => a._id !== id));
    } catch (err: any) {
      toast({ title: "Delete failed", description: err?.message, variant: "destructive" });
    }
  };

  const handleViewSubmissions = async (item: AssignmentItem) => {
    setSelectedAssignment(item);
    setInspectingSubmission(null);
    setSubmissionsModalOpen(true);
    setSubmissionsLoading(true);
    try {
      const res = await AssignmentsAPI.getSubmissions(item._id);
      setSubmissionsList(res.submissions || []);
      setPendingStudentsList(res.pendingStudents || []);
    } catch (err: any) {
      toast({ title: "Failed to load submissions", description: err?.message, variant: "destructive" });
    } finally {
      setSubmissionsLoading(false);
    }
  };

  const handleInspectSubmission = (sub: AssignmentSubmissionItem) => {
    setInspectingSubmission(sub);
    setGradingScore(sub.totalScore || 0);
    setGradingFeedback(sub.feedback || "");
    const qScores = (sub.answers || []).map((a) => ({
      questionIndex: a.questionIndex,
      marksObtained: a.marksObtained || 0,
    }));
    setGradingQuestionScores(qScores);
  };

  const handleSaveGrade = async () => {
    if (!inspectingSubmission) return;
    setSavingGrade(true);
    try {
      const res = await AssignmentsAPI.gradeSubmission(inspectingSubmission._id, {
        totalScore: gradingScore,
        questionScores: gradingQuestionScores,
        feedback: gradingFeedback,
      });

      toast({ title: "Grade and feedback saved!" });
      // Update local state
      setSubmissionsList(
        submissionsList.map((s) => (s._id === inspectingSubmission._id ? res.submission : s))
      );
      setInspectingSubmission(res.submission);
    } catch (err: any) {
      toast({ title: "Grading failed", description: err?.message, variant: "destructive" });
    } finally {
      setSavingGrade(false);
    }
  };

  // Filtered list
  const filteredAssignments = assignments.filter((a) => {
    const courseId = typeof a.courseId === "object" ? a.courseId?._id : a.courseId;
    if (selectedCourseFilter !== "all" && courseId !== selectedCourseFilter) return false;
    if (typeFilter !== "all" && a.type !== typeFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const courseName = typeof a.courseId?.name === "string" ? a.courseId.name : a.courseId?.name?.en || "";
      return a.title.toLowerCase().includes(q) || courseName.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col gap-3 sm:gap-4 sm:flex-row sm:items-center sm:justify-between animate-fade-in">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground flex items-center gap-2">
              <FileCheck className="h-7 w-7 text-primary" />
              <span>Assignments &amp; Tests</span>
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-muted-foreground">
              Create and assign homework, quizzes, and tests to enrolled students in your courses.
            </p>
          </div>
          <Button
            onClick={handleOpenCreateModal}
            className="gradient-primary text-primary-foreground font-semibold shadow hover:opacity-90 h-9 sm:h-10 text-xs sm:text-sm gap-2"
          >
            <Plus className="h-4 w-4" />
            <span>Assign Test / Homework</span>
          </Button>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Card className="p-4 sm:p-5 border-border bg-card shadow-xs">
            <div className="flex items-center justify-between">
              <div className="rounded-lg p-2.5 bg-primary/10 text-primary">
                <FileText className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-bold text-foreground">{assignments.length}</p>
            <p className="text-xs text-muted-foreground">Total Assigned Work</p>
          </Card>
          <Card className="p-4 sm:p-5 border-border bg-card shadow-xs">
            <div className="flex items-center justify-between">
              <div className="rounded-lg p-2.5 bg-blue-500/10 text-blue-500">
                <BookOpen className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-bold text-foreground">
              {assignments.filter((a) => a.type === "homework").length}
            </p>
            <p className="text-xs text-muted-foreground">Homework Tasks</p>
          </Card>
          <Card className="p-4 sm:p-5 border-border bg-card shadow-xs">
            <div className="flex items-center justify-between">
              <div className="rounded-lg p-2.5 bg-purple-500/10 text-purple-500">
                <HelpCircle className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-bold text-foreground">
              {assignments.filter((a) => a.type === "test").length}
            </p>
            <p className="text-xs text-muted-foreground">Tests &amp; Quizzes</p>
          </Card>
          <Card className="p-4 sm:p-5 border-border bg-card shadow-xs">
            <div className="flex items-center justify-between">
              <div className="rounded-lg p-2.5 bg-amber-500/10 text-amber-500">
                <Award className="h-5 w-5" />
              </div>
            </div>
            <p className="mt-3 text-2xl font-bold text-foreground">
              {assignments.reduce((sum, a) => sum + (a.stats?.pendingEvaluation || 0), 0)}
            </p>
            <p className="text-xs text-muted-foreground">To Evaluate</p>
          </Card>
        </div>

        {/* Filter Toolbar */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-card p-3 rounded-lg border border-border">
          <div className="flex flex-wrap items-center gap-2">
            <Tabs value={typeFilter} onValueChange={(val: any) => setTypeFilter(val)} className="w-auto">
              <TabsList className="h-8">
                <TabsTrigger value="all" className="text-xs px-3">All</TabsTrigger>
                <TabsTrigger value="homework" className="text-xs px-3">Homework</TabsTrigger>
                <TabsTrigger value="test" className="text-xs px-3">Tests</TabsTrigger>
              </TabsList>
            </Tabs>

            <Select value={selectedCourseFilter} onValueChange={setSelectedCourseFilter}>
              <SelectTrigger className="h-8 text-xs w-[180px]">
                <SelectValue placeholder="All Courses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Courses</SelectItem>
                {courses.map((c) => (
                  <SelectItem key={c._id} value={c._id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="relative max-w-xs w-full">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search assignments..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 pl-8 text-xs bg-muted/30"
            />
          </div>
        </div>

        {/* Assignments List */}
        {loading ? (
          <div className="py-16 text-center text-muted-foreground text-sm">
            Loading assignments and tests...
          </div>
        ) : filteredAssignments.length === 0 ? (
          <Card className="p-8 text-center border-dashed border-2 border-border bg-card/50">
            <FileText className="h-10 w-10 text-muted-foreground mx-auto mb-3 opacity-50" />
            <h3 className="font-semibold text-foreground text-base">No assignments or tests found</h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
              {searchQuery || selectedCourseFilter !== "all" || typeFilter !== "all"
                ? "Try adjusting your filters or search terms."
                : "You haven't assigned any tests or homework yet. Click below to create your first one."}
            </p>
            <Button onClick={handleOpenCreateModal} className="mt-4 gradient-primary text-xs h-8">
              <Plus className="h-3.5 w-3.5 mr-1.5" />
              Create Assignment
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredAssignments.map((item) => {
              const courseName = typeof item.courseId?.name === "string" ? item.courseId.name : item.courseId?.name?.en || "Course";
              const isTest = item.type === "test";
              const submittedCount = item.stats?.totalSubmissions || 0;
              const assignedCount = item.stats?.totalAssigned || 0;
              const pendingEval = item.stats?.pendingEvaluation || 0;

              return (
                <Card
                  key={item._id}
                  className="flex flex-col justify-between border-border bg-card hover:border-primary/40 transition-all p-5 shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[11px] font-semibold uppercase tracking-wider",
                          isTest
                            ? "bg-purple-500/10 text-purple-400 border-purple-500/30"
                            : "bg-blue-500/10 text-blue-400 border-blue-500/30"
                        )}
                      >
                        {isTest ? "Test / Quiz" : "Homework"}
                      </Badge>
                      <Badge variant="outline" className="text-xs font-normal text-muted-foreground">
                        {item.totalMarks} Marks
                      </Badge>
                    </div>

                    <h3 className="font-bold text-foreground text-base line-clamp-1 mt-1">{item.title}</h3>
                    <p className="text-xs font-medium text-primary line-clamp-1 mt-0.5">{courseName}</p>

                    {item.description && (
                      <p className="text-xs text-muted-foreground line-clamp-2 mt-2 leading-relaxed">
                        {item.description}
                      </p>
                    )}

                    <div className="mt-4 pt-3 border-t border-border/60 space-y-2 text-xs text-muted-foreground">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Due Date:</span>
                        </span>
                        <span className="font-medium text-foreground">
                          {item.dueDate ? new Date(item.dueDate).toLocaleDateString() : "No deadline"}
                        </span>
                      </div>

                      {isTest && (
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                            <span>Duration:</span>
                          </span>
                          <span className="font-medium text-foreground">
                            {item.duration ? `${item.duration} mins` : "Untimed"}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>Submissions:</span>
                        </span>
                        <span className="font-semibold text-foreground">
                          {submittedCount} {assignedCount > 0 ? `/ ${assignedCount}` : "submitted"}
                        </span>
                      </div>

                      {pendingEval > 0 && (
                        <div className="flex items-center justify-between text-amber-400 font-medium pt-1">
                          <span className="flex items-center gap-1.5">
                            <AlertCircle className="h-3.5 w-3.5" />
                            <span>Needs Evaluation:</span>
                          </span>
                          <span>{pendingEval} student{pendingEval > 1 ? "s" : ""}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="mt-5 pt-3 border-t border-border flex items-center justify-between gap-2">
                    <Button
                      size="sm"
                      onClick={() => handleViewSubmissions(item)}
                      className={cn(
                        "flex-1 text-xs h-8 font-medium gap-1.5",
                        pendingEval > 0 ? "gradient-primary text-primary-foreground" : "bg-muted text-foreground hover:bg-muted/80"
                      )}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>View Submissions ({submittedCount})</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleOpenEdit(item)}
                      className="h-8 w-8 text-muted-foreground hover:text-foreground"
                    >
                      <Edit className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDeleteAssignment(item._id)}
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {/* ---------------- CREATE / EDIT ASSIGNMENT DIALOG ---------------- */}
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold flex items-center gap-2">
                <FileCheck className="h-5 w-5 text-primary" />
                <span>{editingId ? "Edit Assignment / Test" : "Create & Assign Work"}</span>
              </DialogTitle>
              <DialogDescription className="text-xs">
                Configure details, due date, questions, or solution attachments for enrolled students.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSaveAssignment} className="space-y-4 pt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold">Course or Session *</Label>
                    {courses.length > 0 && (
                      <span className="text-[11px] text-muted-foreground">
                        {courses.length} available
                      </span>
                    )}
                  </div>
                  <Select value={formCourseId} onValueChange={handleCourseChange} required>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder={courses.length === 0 ? "No courses available" : "Select course or session"} />
                    </SelectTrigger>
                    <SelectContent>
                      {courses.length === 0 ? (
                        <div className="p-3 text-center text-xs text-muted-foreground">
                          No courses or sessions found. Please join a course first.
                        </div>
                      ) : (
                        courses.map((c) => (
                          <SelectItem key={c._id} value={c._id} className="text-xs">
                            <span className="font-medium">{c.name}</span>
                            {c.enrolledCount !== undefined && c.enrolledCount > 0 ? (
                              <span className="text-[10px] text-primary ml-1.5 font-normal">
                                ({c.enrolledCount} enrolled)
                              </span>
                            ) : null}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  {courses.length === 0 && (
                    <p className="text-[11px] text-amber-500">
                      No courses found. Go to "Join Course" in the sidebar to join courses or schedule sessions.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Assignment Type *</Label>
                  <Select
                    value={formType}
                    onValueChange={(val: any) => setFormType(val)}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="homework">Homework / Project Assignment</SelectItem>
                      <SelectItem value="test">Test / Quiz Assessment</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Title *</Label>
                <Input
                  placeholder={formType === "test" ? "e.g. React Hooks Quiz - Chapter 2" : "e.g. Build a Responsive Landing Page"}
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="h-9 text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Instructions / Description</Label>
                <Textarea
                  placeholder="Provide instructions, requirements, guidelines, or homework questions..."
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="text-xs min-h-[80px]"
                />
              </div>

              {/* Target Students */}
              <div className="p-3 bg-muted/40 rounded-lg border border-border/80 space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold">Assign To</Label>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant={formAssignedTo === "all" ? "default" : "outline"}
                      size="sm"
                      onClick={() => setFormAssignedTo("all")}
                      className="h-7 text-xs px-2.5"
                    >
                      All Enrolled Students
                    </Button>
                    <Button
                      type="button"
                      variant={formAssignedTo === "specific" ? "default" : "outline"}
                      size="sm"
                      onClick={() => setFormAssignedTo("specific")}
                      className="h-7 text-xs px-2.5"
                    >
                      Specific Students
                    </Button>
                  </div>
                </div>

                {formAssignedTo === "specific" && (
                  <div className="pt-2">
                    <p className="text-[11px] text-muted-foreground mb-1.5">
                      Select enrolled students who should attempt this work:
                    </p>
                    {enrolledStudents.length === 0 ? (
                      <p className="text-xs text-amber-400">No enrolled students found for this course yet.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto p-2 bg-background rounded border border-border text-xs">
                        {enrolledStudents.map((st) => {
                          const isSelected = formAssignedStudentIds.includes(st._id);
                          return (
                            <label
                              key={st._id}
                              className="flex items-center gap-2 p-1.5 rounded hover:bg-muted cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setFormAssignedStudentIds([...formAssignedStudentIds, st._id]);
                                  } else {
                                    setFormAssignedStudentIds(formAssignedStudentIds.filter((id) => id !== st._id));
                                  }
                                }}
                                className="rounded text-primary"
                              />
                              <span className="font-medium truncate">{st.name || st.email}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Due Date & Marks */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Due Date &amp; Time</Label>
                  <Input
                    type="datetime-local"
                    value={formDueDate}
                    onChange={(e) => setFormDueDate(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Total Marks</Label>
                  <Input
                    type="number"
                    min={1}
                    value={formTotalMarks}
                    onChange={(e) => setFormTotalMarks(Number(e.target.value))}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Passing Marks</Label>
                  <Input
                    type="number"
                    min={0}
                    value={formPassingMarks}
                    onChange={(e) => setFormPassingMarks(Number(e.target.value))}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              {/* Test Specific: Duration */}
              {formType === "test" && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold flex items-center justify-between">
                    <span>Test Duration (Minutes)</span>
                    <span className="text-[11px] text-muted-foreground font-normal">Set 0 for untimed test</span>
                  </Label>
                  <Input
                    type="number"
                    min={0}
                    value={formDuration}
                    onChange={(e) => setFormDuration(Number(e.target.value))}
                    className="h-9 text-xs"
                  />
                </div>
              )}

              {/* Questions Builder (Especially for Tests/Quizzes or Structured Homework) */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-xs font-semibold">Questions ({formQuestions.length})</Label>
                    <p className="text-[11px] text-muted-foreground">
                      {formType === "test" ? "Add multiple-choice or written questions for students to answer." : "Optional: Structured questions for homework."}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddQuestion}
                    className="h-8 text-xs gap-1.5"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Question
                  </Button>
                </div>

                {formQuestions.length > 0 && (
                  <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                    {formQuestions.map((q, qIdx) => (
                      <div
                        key={qIdx}
                        className="p-3 bg-muted/40 rounded-lg border border-border space-y-2 text-xs relative"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-primary">Question {qIdx + 1}</span>
                          <div className="flex items-center gap-2">
                            <Select
                              value={q.questionType}
                              onValueChange={(val: any) => handleUpdateQuestion(qIdx, "questionType", val)}
                            >
                              <SelectTrigger className="h-7 text-[11px] w-[130px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="mcq">MCQ (Auto-grade)</SelectItem>
                                <SelectItem value="text">Written Answer</SelectItem>
                                <SelectItem value="file_upload">File Upload</SelectItem>
                              </SelectContent>
                            </Select>

                            <div className="flex items-center gap-1">
                              <span className="text-[11px] text-muted-foreground">Marks:</span>
                              <Input
                                type="number"
                                min={1}
                                value={q.marks}
                                onChange={(e) => handleUpdateQuestion(qIdx, "marks", Number(e.target.value))}
                                className="h-7 w-14 text-center text-xs"
                              />
                            </div>

                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleRemoveQuestion(qIdx)}
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>

                        <Input
                          placeholder="Type question text here..."
                          value={q.questionText}
                          onChange={(e) => handleUpdateQuestion(qIdx, "questionText", e.target.value)}
                          className="h-8 text-xs bg-background"
                          required
                        />

                        {/* MCQ Options */}
                        {q.questionType === "mcq" && (
                          <div className="space-y-1.5 pl-2 pt-1">
                            <p className="text-[11px] text-muted-foreground">Options (select radio for correct answer):</p>
                            {(q.options || []).map((opt, optIdx) => (
                              <div key={optIdx} className="flex items-center gap-2">
                                <input
                                  type="radio"
                                  name={`correct-${qIdx}`}
                                  checked={q.correctAnswer === opt && opt !== ""}
                                  onChange={() => handleUpdateQuestion(qIdx, "correctAnswer", opt)}
                                  className="text-primary"
                                  title="Mark as correct answer"
                                />
                                <Input
                                  placeholder={`Option ${optIdx + 1}`}
                                  value={opt}
                                  onChange={(e) => handleUpdateOption(qIdx, optIdx, e.target.value)}
                                  className="h-7 text-xs bg-background"
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Attachments */}
              <div className="space-y-2 pt-2">
                <Label className="text-xs font-semibold">Teacher Attachments (PDFs, Reference Files)</Label>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-input bg-background hover:bg-muted cursor-pointer text-xs font-medium text-foreground">
                    <UploadCloud className="h-4 w-4 text-primary" />
                    <span>{uploadingFile ? "Uploading..." : "Upload File / PDF"}</span>
                    <input
                      type="file"
                      onChange={handleFileUpload}
                      disabled={uploadingFile}
                      className="hidden"
                      accept=".pdf,.doc,.docx,.txt,.zip,.png,.jpg,.jpeg"
                    />
                  </label>
                </div>

                {formAttachments.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {formAttachments.map((att, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-1.5 px-2.5 py-1 bg-muted/60 rounded border border-border text-xs text-foreground"
                      >
                        <FileText className="h-3.5 w-3.5 text-primary" />
                        <span className="truncate max-w-[180px]">{att.name || "Attachment"}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(idx)}
                          className="text-muted-foreground hover:text-destructive ml-1"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <DialogFooter className="pt-4 border-t border-border">
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} className="text-xs h-9">
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting} className="gradient-primary text-xs h-9 font-semibold">
                  {submitting ? "Saving..." : editingId ? "Save Changes" : "Assign to Students"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* ---------------- SUBMISSIONS & GRADING DIALOG ---------------- */}
        <Dialog open={submissionsModalOpen} onOpenChange={setSubmissionsModalOpen}>
          <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold flex items-center justify-between">
                <span>Submissions: {selectedAssignment?.title}</span>
                <Badge variant="outline" className="text-xs">
                  {selectedAssignment?.type === "test" ? "Test Assessment" : "Homework Task"}
                </Badge>
              </DialogTitle>
              <DialogDescription className="text-xs">
                Review student answers, view uploaded solution files, and provide marks &amp; feedback.
              </DialogDescription>
            </DialogHeader>

            {submissionsLoading ? (
              <div className="py-12 text-center text-xs text-muted-foreground">Loading submissions...</div>
            ) : inspectingSubmission ? (
              /* Single Submission Inspection & Grading View */
              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between pb-3 border-b border-border">
                  <div className="flex items-center gap-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setInspectingSubmission(null)}
                      className="h-8 text-xs"
                    >
                      &larr; Back to all submissions
                    </Button>
                    <div>
                      <h4 className="font-bold text-sm text-foreground">
                        {inspectingSubmission.studentId?.name || "Student"}
                      </h4>
                      <p className="text-[11px] text-muted-foreground">{inspectingSubmission.studentId?.email}</p>
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-xs",
                      inspectingSubmission.status === "graded"
                        ? "bg-green-500/10 text-green-400 border-green-500/30"
                        : "bg-amber-500/10 text-amber-400 border-amber-500/30"
                    )}
                  >
                    {inspectingSubmission.status === "graded" ? `Graded (${inspectingSubmission.totalScore}/${inspectingSubmission.totalMarks})` : "Pending Evaluation"}
                  </Badge>
                </div>

                {/* Homework submission text */}
                {inspectingSubmission.submissionText && (
                  <div className="p-3 bg-muted/40 rounded-lg border border-border">
                    <p className="text-xs font-semibold text-muted-foreground mb-1">Student Notes / Written Solution:</p>
                    <p className="text-xs text-foreground whitespace-pre-wrap">{inspectingSubmission.submissionText}</p>
                  </div>
                )}

                {/* Uploaded student attachments */}
                {inspectingSubmission.attachments && inspectingSubmission.attachments.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-muted-foreground">Uploaded Solution Files:</p>
                    <div className="flex flex-wrap gap-2">
                      {inspectingSubmission.attachments.map((file, idx) => (
                        <a
                          key={idx}
                          href={file.url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-2 px-3 py-1.5 bg-card hover:bg-muted rounded-md border border-border text-xs text-primary font-medium"
                        >
                          <FileText className="h-4 w-4" />
                          <span>{file.name || "Solution Document"}</span>
                          <ExternalLink className="h-3 w-3 text-muted-foreground" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Question Answers (for Tests or structured assignments) */}
                {inspectingSubmission.answers && inspectingSubmission.answers.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <p className="text-xs font-semibold text-foreground">Questions &amp; Student Responses:</p>
                    <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                      {inspectingSubmission.answers.map((ans, idx) => (
                        <div
                          key={idx}
                          className={cn(
                            "p-3 rounded-lg border text-xs space-y-1.5",
                            ans.isCorrect === true
                              ? "bg-green-500/5 border-green-500/30"
                              : ans.isCorrect === false
                              ? "bg-destructive/5 border-destructive/30"
                              : "bg-muted/40 border-border"
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-foreground">
                              Q{idx + 1}: {ans.questionText}
                            </span>
                            <span className="text-[11px] font-medium text-muted-foreground">
                              {ans.marksObtained !== undefined ? ans.marksObtained : 0} / {ans.maxMarks || 1} Marks
                            </span>
                          </div>

                          {ans.questionType === "mcq" ? (
                            <div className="text-[11px] space-y-0.5">
                              <p>
                                <span className="text-muted-foreground">Student Selected:</span>{" "}
                                <strong className={ans.isCorrect ? "text-green-400" : "text-destructive"}>
                                  {ans.selectedOption || "No option selected"}
                                </strong>
                              </p>
                            </div>
                          ) : (
                            <div className="text-[11px]">
                              <p className="text-muted-foreground">Student Answer:</p>
                              <p className="p-2 bg-background rounded border border-border/80 mt-1 whitespace-pre-wrap">
                                {ans.textAnswer || "No text answer provided"}
                              </p>
                            </div>
                          )}

                          {ans.fileUrl && (
                            <a
                              href={ans.fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 text-primary text-[11px] hover:underline"
                            >
                              <ExternalLink className="h-3 w-3" /> View attached answer file
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Grading Panel */}
                <div className="p-4 bg-card rounded-lg border border-primary/30 space-y-3 pt-3">
                  <h4 className="font-bold text-xs text-foreground flex items-center gap-1.5">
                    <Award className="h-4 w-4 text-primary" />
                    <span>Grading &amp; Teacher Feedback</span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">
                        Total Marks (out of {inspectingSubmission.totalMarks || selectedAssignment?.totalMarks || 100})
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        max={inspectingSubmission.totalMarks || selectedAssignment?.totalMarks || 100}
                        value={gradingScore}
                        onChange={(e) => setGradingScore(Number(e.target.value))}
                        className="h-8 text-xs font-bold"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Teacher Remarks &amp; Feedback</Label>
                    <Textarea
                      placeholder="Add helpful feedback, strengths, and areas to improve..."
                      value={gradingFeedback}
                      onChange={(e) => setGradingFeedback(e.target.value)}
                      className="text-xs min-h-[70px]"
                    />
                  </div>

                  <div className="flex justify-end pt-2">
                    <Button
                      onClick={handleSaveGrade}
                      disabled={savingGrade}
                      className="gradient-primary text-xs h-8 font-semibold"
                    >
                      {savingGrade ? "Saving Grade..." : "Save Grade & Notify Student"}
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              /* Submissions Summary / List View */
              <div className="space-y-4 pt-2">
                <Tabs defaultValue="submitted">
                  <TabsList className="h-8">
                    <TabsTrigger value="submitted" className="text-xs px-3">
                      Submitted ({submissionsList.length})
                    </TabsTrigger>
                    <TabsTrigger value="pending" className="text-xs px-3">
                      Not Submitted Yet ({pendingStudentsList.length})
                    </TabsTrigger>
                  </TabsList>

                  {/* Submitted List */}
                  <div className="mt-3">
                    {submissionsList.length === 0 ? (
                      <p className="text-xs text-muted-foreground py-8 text-center">
                        No submissions received from students yet.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {submissionsList.map((sub) => (
                          <div
                            key={sub._id}
                            className="flex items-center justify-between p-3 rounded-lg border border-border bg-card hover:border-primary/40 transition-colors text-xs"
                          >
                            <div className="flex items-center gap-3">
                              <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                                {sub.studentId?.name?.charAt(0) || "S"}
                              </div>
                              <div>
                                <p className="font-semibold text-foreground">{sub.studentId?.name || "Student"}</p>
                                <p className="text-[11px] text-muted-foreground">{sub.studentId?.email}</p>
                              </div>
                            </div>

                            <div className="flex items-center gap-4">
                              <div className="text-right hidden sm:block">
                                <p className="text-muted-foreground text-[11px]">
                                  Submitted: {new Date(sub.submittedAt).toLocaleDateString()}
                                </p>
                                {sub.status === "graded" ? (
                                  <p className="font-bold text-green-400">
                                    Score: {sub.totalScore} / {sub.totalMarks} ({sub.percentage}%)
                                  </p>
                                ) : (
                                  <Badge variant="outline" className="bg-amber-500/10 text-amber-400 border-amber-500/30 text-[10px]">
                                    Needs Grading
                                  </Badge>
                                )}
                              </div>

                              <Button
                                size="sm"
                                onClick={() => handleInspectSubmission(sub)}
                                className="h-7 text-xs px-3 gradient-primary"
                              >
                                {sub.status === "graded" ? "Review Grade" : "Evaluate & Grade"}
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </Tabs>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* In-app confirmation dialog */}
        <ConfirmDialog />
      </div>
    </AdminLayout>
  );
}
