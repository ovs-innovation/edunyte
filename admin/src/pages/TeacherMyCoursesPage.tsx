import { useEffect, useMemo, useState } from 'react';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Button } from '@/components/ui/button';
import { BookOpen, CheckCircle2, XCircle, Clock, Plus, Video, ExternalLink, LogOut, Edit, Play, Upload, Loader2, Trash2, Film } from 'lucide-react';
import { TeacherCourseJoinAPI, ApiTeacherCourse, CategoriesAPI, ApiCategory } from '@/lib/api';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { getLanguageValue } from '@/lib/languageHelper';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Check, ChevronsUpDown } from 'lucide-react';
import { getCurrencies, getLanguages as getLibraryLanguages } from '@/utils/countryData';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { useRole } from '@/contexts/RoleContext';
import { useNavigate } from 'react-router-dom';
import { useConfirmDialog } from '@/hooks/use-confirm-dialog';

// Proficiency levels (kept in sync with backend schema)
const PROFICIENCY_LEVELS = [
  { value: 'native', label: 'Native' },
  { value: 'c2', label: 'Proficient C2' },
  { value: 'c1', label: 'Advanced C1' },
  { value: 'b2', label: 'Upper Intermediate B2' },
  { value: 'b1', label: 'Intermediate B1' },
  { value: 'a2', label: 'Elementary A2' },
  { value: 'a1', label: 'Beginner A1' },
] as const;

type ProficiencyLevel = typeof PROFICIENCY_LEVELS[number]['value'];

const PROFICIENCY_LABELS: Record<ProficiencyLevel, string> = PROFICIENCY_LEVELS.reduce(
  (acc, level) => {
    acc[level.value] = level.label;
    return acc;
  },
  {} as Record<ProficiencyLevel, string>
);

const getProficiencyLabel = (value?: string) => {
  if (!value) return '';
  const key = value.toLowerCase() as ProficiencyLevel;
  return PROFICIENCY_LABELS[key] || value.toUpperCase();
};

interface LanguageWithProficiency {
  code: string;
  proficiency: ProficiencyLevel;
}

const TeacherMyCoursesPage = () => {
  const { currentRole } = useRole();
  const navigate = useNavigate();
  const [teacherCourses, setTeacherCourses] = useState<ApiTeacherCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [exitingId, setExitingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [languages, setLanguages] = useState<any[]>([]);
  const [languagesOpen, setLanguagesOpen] = useState(false);
  const [currencies] = useState(() => getCurrencies());
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [formData, setFormData] = useState({
    courseName: '',
    category: '',
    languages: [] as LanguageWithProficiency[],
    price: '',
    currency: 'INR',
    introductionVideo: '',
    experience: '',
    bio: '',
    aboutCourse: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [proficiencyDialogOpen, setProficiencyDialogOpen] = useState(false);
  const [selectedLanguageForProficiency, setSelectedLanguageForProficiency] = useState<string | null>(null);
  const [videoUploading, setVideoUploading] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(null);
  const [videoPreviewOpen, setVideoPreviewOpen] = useState(false);
  const { toast } = useToast();
  const { confirm, ConfirmDialog } = useConfirmDialog();

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('video/')) {
      toast({
        title: 'Invalid File',
        description: 'Please select a valid video file (.mp4, .webm, .mov, etc.)',
        variant: 'destructive',
      });
      return;
    }

    if (file.size > 300 * 1024 * 1024) {
      toast({
        title: 'File Too Large',
        description: 'Video file size must be less than 300MB.',
        variant: 'destructive',
      });
      return;
    }

    try {
      setVideoUploading(true);
      setVideoProgress(5);
      const res = await TeacherCourseJoinAPI.uploadIntroVideo(
        file,
        editingId || undefined,
        (percent) => setVideoProgress(percent)
      );
      setFormData((prev) => ({ ...prev, introductionVideo: res.videoUrl }));
      toast({
        title: 'Video Uploaded',
        description: 'Course introduction video has been uploaded successfully.',
      });
    } catch (err: any) {
      toast({
        title: 'Upload Failed',
        description: err?.message || 'Failed to upload video.',
        variant: 'destructive',
      });
    } finally {
      setVideoUploading(false);
      setVideoProgress(0);
      e.target.value = '';
    }
  };

  const loadCategories = async () => {
    try {
      const data = await CategoriesAPI.list('active');
      setCategories(data.categories || []);
    } catch (err: any) {
      console.error('Failed to load categories:', err);
    }
  };

  useEffect(() => {
    if (currentRole !== 'teacher') {
      navigate('/');
      return;
    }
    setLanguages(getLibraryLanguages());
    loadMyCourses();
    loadCategories();
  }, [currentRole, filterStatus]);

  const loadMyCourses = async () => {
    setLoading(true);
    try {
      const status = filterStatus !== 'all' ? filterStatus : undefined;
      const data = await TeacherCourseJoinAPI.getMyCourses(status);
      const list = data.teacherCourses || [];
      setTeacherCourses(list);
    } catch (err: any) {
      toast({ title: 'Failed to load courses', description: err?.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const getCourseName = (course: ApiTeacherCourse['courseId']) => {
    if (typeof course === 'string') return 'Unknown';
    return getLanguageValue(course.name) || 'Unknown';
  };

  const getLanguageNames = (languagesArr: ApiTeacherCourse['languageIds']) => {
    if (!Array.isArray(languagesArr)) return 'Unknown';
    return languagesArr
      .map((lang) => {
      if (typeof lang === 'string') return 'Unknown';
        const code = lang.code || '';
        const lib = code
          ? libraryLanguageByCode.get(code) ||
            libraryLanguageByCode.get(code.toLowerCase()) ||
            libraryLanguageByCode.get(code.toUpperCase())
          : null;
        if (lib) {
          return getLanguageValue(lib.name) || code || 'Unknown';
        }
        return getLanguageValue(lang.name) || code || 'Unknown';
      })
      .join(', ');
  };

  const statusStyles: Record<string, string> = {
    pending: 'bg-warning/20 text-warning border-warning/30',
    approved: 'bg-success/20 text-success border-success/30',
    rejected: 'bg-destructive/20 text-destructive border-destructive/30',
  };

  const statusIcons: Record<string, any> = {
    pending: Clock,
    approved: CheckCircle2,
    rejected: XCircle,
  };

  const handleEditCourse = (request: ApiTeacherCourse) => {
    setEditingId(request._id);
    const existingLanguages = Array.isArray((request as any).languages) ? (request as any).languages : [];
    const languagesWithProf: LanguageWithProficiency[] =
      existingLanguages.length > 0
        ? existingLanguages
            .map((lang: any) => ({
              code: (lang?.code || '').toString(),
              proficiency: (lang?.proficiency || 'native') as ProficiencyLevel,
            }))
            .filter((l) => !!l.code)
        : Array.isArray(request.languageProficiencies) && request.languageProficiencies.length > 0
          ? request.languageProficiencies
              .map((lp) => ({
                code: (lp?.code || '').toString(),
                proficiency: (lp?.proficiency || 'native') as ProficiencyLevel,
              }))
              .filter((l) => !!l.code)
          : Array.isArray(request.languageIds)
            ? request.languageIds
                .map((lang: any) =>
                  typeof lang === 'object' && lang.code
                    ? ({ code: lang.code, proficiency: 'native' as ProficiencyLevel })
                    : null
                )
                .filter(Boolean) as LanguageWithProficiency[]
            : [];
    
    const course = typeof request.courseId === 'string' ? null : request.courseId;
    const currentCategory = course?.category || '';
    const existsInList = categories.some((c) => getLanguageValue(c.name).toLowerCase() === currentCategory.toLowerCase());
    setIsCustomCategory(Boolean(currentCategory && !existsInList));

    setFormData({
      courseName: getCourseName(request.courseId) || '',
      category: currentCategory,
      languages: languagesWithProf,
      // Teacher input pricing (not student-converted)
      price: (typeof request?.pricing?.teacherPrice === 'number' ? request.pricing.teacherPrice : 0)?.toString() || '',
      currency: (request?.pricing?.teacherCurrency || 'USD'),
      introductionVideo: request.introductionVideo || '',
      experience: getLanguageValue(request.experience) || '',
      bio: getLanguageValue(request.bio) || '',
      aboutCourse: getLanguageValue(request.aboutCourse) || '',
    });
    setEditDialogOpen(true);
  };

  const handleUpdateCourse = async () => {
    if (!editingId) return;

    if (!formData.courseName || !formData.courseName.trim()) {
      toast({
        title: 'Validation Error',
        description: 'Please enter a course name',
        variant: 'destructive',
      });
      return;
    }

    if (formData.languages.length === 0) {
      toast({
        title: 'Validation Error',
        description: 'Please select at least one language',
        variant: 'destructive',
      });
      return;
    }

    if (!formData.price || parseFloat(formData.price) < 0) {
      toast({
        title: 'Validation Error',
        description: 'Please enter a valid price',
        variant: 'destructive',
      });
      return;
    }

    setSubmitting(true);
    try {
      const payloadLanguages = formData.languages.map((l) => {
        const lib = languages.find((x) => x.code === l.code);
        return {
          ...l,
          name: lib?.name,
          nativeName: lib?.nativeName,
        };
      });

      await TeacherCourseJoinAPI.updateCourse(editingId, {
        courseName: formData.courseName.trim(),
        category: formData.category?.trim() || '',
        languageCodes: formData.languages.map((l) => l.code),
        languages: payloadLanguages,
        teacherPrice: parseFloat(formData.price),
        teacherCurrency: formData.currency,
        introductionVideo: formData.introductionVideo,
        experience: formData.experience,
        bio: formData.bio,
        aboutCourse: formData.aboutCourse,
      });
      toast({
        title: 'Success',
        description: 'Course updated successfully',
      });
      setEditDialogOpen(false);
      setEditingId(null);
      loadMyCourses();
      loadCategories();
    } catch (err: any) {
      toast({
        title: 'Failed to update course',
        description: err?.message,
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const libraryLanguageByCode = useMemo(() => {
    const map = new Map<string, any>();
    languages.forEach((l) => {
      if (l?.code) {
        const code = String(l.code);
        map.set(code, l);
        map.set(code.toLowerCase(), l);
        map.set(code.toUpperCase(), l);
      }
    });
    return map;
  }, [languages]);

  const selectedLanguageLabel = useMemo(() => {
    if (formData.languages.length === 0) return "Select languages...";
    const names = formData.languages
      .map((l) => {
        const lang = libraryLanguageByCode.get(l.code);
        return lang ? getLanguageValue(lang.name) : l.code;
      })
      .filter(Boolean);

    if (names.length <= 2) return names.join(", ");
    return `${names.slice(0, 2).join(", ")} +${names.length - 2} more`;
  }, [formData.languages, libraryLanguageByCode]);

  const handleExitCourse = async (id: string) => {
    const confirmed = await confirm({
      title: 'Exit Course',
      description: 'Are you sure you want to exit from this course? This action cannot be undone.',
      confirmText: 'Exit',
      cancelText: 'Cancel',
      variant: 'destructive',
    });

    if (!confirmed) {
      return;
    }

    setExitingId(id);
    try {
      await TeacherCourseJoinAPI.exitCourse(id);
      toast({ 
        title: 'Success', 
        description: 'Successfully exited from the course' 
      });
      loadMyCourses();
      loadCategories(); // Reload the list
    } catch (err: any) {
      toast({ 
        title: 'Failed to exit course', 
        description: err?.message, 
        variant: 'destructive' 
      });
    } finally {
      setExitingId(null);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between animate-fade-in">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground">My Course Requests</h1>
            <p className="mt-1 text-muted-foreground">
              View the status of your course join requests.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Select value={filterStatus} onValueChange={(value) => setFilterStatus(value as any)}>
              <SelectTrigger className="w-[150px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={() => navigate('/teacher/join-course')}>
              <Plus className="h-4 w-4 mr-2" />
              Join New Course
            </Button>
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <Card>
            <CardContent className="p-6">
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-3">
                    <Skeleton className="h-16 w-16 sm:h-20 sm:w-20 rounded-lg" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-48" />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ) : teacherCourses.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <BookOpen className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground mb-4">No course requests found</p>
              <Button onClick={() => navigate('/teacher/join-course')}>
                <Plus className="h-4 w-4 mr-2" />
                Join a Course
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="rounded-xl border border-border bg-card overflow-hidden animate-slide-up">
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="text-muted-foreground">Course</TableHead>
                  <TableHead className="text-muted-foreground">Languages</TableHead>
                  <TableHead className="text-muted-foreground">Price</TableHead>
                  <TableHead className="text-muted-foreground">Status</TableHead>
                  <TableHead className="text-muted-foreground">Requested</TableHead>
                  <TableHead className="text-muted-foreground">Reviewed</TableHead>
                  <TableHead className="text-muted-foreground">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {teacherCourses.map((request) => {
                  const StatusIcon = statusIcons[request.status] || Clock;
                  const course = typeof request.courseId === 'string' ? null : request.courseId;
                  return (
                    <TableRow key={request._id} className="border-border transition-colors hover:bg-muted/30">
                      <TableCell>
                        <div className="flex items-center gap-3">
                          {course?.image && (
                            <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-lg overflow-hidden flex-shrink-0 bg-muted">
                              <img
                                src={course.image}
                                alt={getCourseName(request.courseId)}
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-foreground">{getCourseName(request.courseId)}</p>
                            {request.bio && (
                              <p className="text-sm text-muted-foreground line-clamp-1 mt-1">{getLanguageValue(request.bio)}</p>
                            )}
                            {request.introductionVideo ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setPreviewVideoUrl(request.introductionVideo!);
                                  setVideoPreviewOpen(true);
                                }}
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium bg-primary/10 text-primary hover:bg-primary/20 transition-colors mt-1.5 w-fit"
                              >
                                <Play className="h-3 w-3 fill-current" />
                                Watch Intro Video
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleEditCourse(request)}
                                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary transition-colors mt-1.5 w-fit"
                              >
                                <Plus className="h-3 w-3" />
                                Add Intro Video
                              </button>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {Array.isArray((request as any).languages) && (request as any).languages.length > 0 ? (
                            (request as any).languages.map(
                              (
                                lang: {
                                  code?: string;
                                  name?: string;
                                  proficiency?: string;
                                },
                                idx: number
                              ) => {
                                const displayName = lang.name || lang.code || 'Unknown';
                                const profLabel = getProficiencyLabel(lang.proficiency);
                                return (
                                  <Badge key={idx} variant="outline">
                                    {displayName}
                                    {profLabel ? ` (${profLabel})` : ''}
                                  </Badge>
                                );
                              }
                            )
                          ) : Array.isArray(request.languageIds) ? (
                            request.languageIds.map((lang, idx) => {
                              const langName =
                                typeof lang === 'string'
                                  ? 'Unknown'
                                  : getLanguageValue(lang.name) || lang.code || 'Unknown';
                              return (
                                <Badge key={idx} variant="outline">
                                  {langName}
                                </Badge>
                              );
                            })
                          ) : (
                            <Badge variant="outline">Unknown</Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="font-medium">
                          {request?.pricing?.teacherCurrency || 'USD'}{' '}
                          {typeof request?.pricing?.teacherPrice === 'number'
                            ? request.pricing.teacherPrice.toFixed(2)
                            : '0.00'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn('border capitalize flex items-center gap-1 w-fit', statusStyles[request.status] || 'bg-muted')}
                        >
                          <StatusIcon className="h-3 w-3" />
                          {request.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {request.createdAt ? new Date(request.createdAt).toLocaleDateString() : '-'}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {request.reviewedAt ? (
                          <div>
                            <div>{new Date(request.reviewedAt).toLocaleDateString()}</div>
                            {request.rejectionReason && (
                              <div className="text-xs text-destructive mt-1 italic">
                                {request.rejectionReason}
                              </div>
                            )}
                          </div>
                        ) : (
                          '-'
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleEditCourse(request)}
                            disabled={editingId === request._id}
                            className="text-primary hover:text-primary hover:bg-primary/10"
                          >
                            <Edit className="h-4 w-4 mr-1" />
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleExitCourse(request._id)}
                            disabled={exitingId === request._id}
                            className="text-destructive hover:text-destructive hover:bg-destructive/10"
                          >
                            <LogOut className="h-4 w-4 mr-1" />
                            {exitingId === request._id ? 'Exiting...' : 'Exit'}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
      <ConfirmDialog />

      {/* Edit Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Course</DialogTitle>
            <DialogDescription>
              Update your course name, price, languages, and course details.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            {/* Course Name */}
            <div className="space-y-2">
              <Label htmlFor="courseName">Course Name *</Label>
              <Input
                id="courseName"
                value={formData.courseName}
                onChange={(e) => setFormData({ ...formData, courseName: e.target.value })}
                placeholder="Enter course name..."
              />
            </div>

            {/* Category */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="category">Category</Label>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto p-0 text-xs text-primary font-normal hover:underline"
                  onClick={() => setIsCustomCategory(!isCustomCategory)}
                >
                  {isCustomCategory ? '← Choose from existing' : '+ Write new category'}
                </Button>
              </div>

              {isCustomCategory ? (
                <div className="space-y-1.5">
                  <Input
                    id="category"
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    placeholder="Type category name (e.g., Graphic Design, Web Development, etc.)..."
                  />
                  <p className="text-xs text-muted-foreground">
                    Type any category name. It will be updated and saved automatically.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Select
                    value={formData.category}
                    onValueChange={(value) => {
                      if (value === '__add_new__') {
                        setIsCustomCategory(true);
                        setFormData({ ...formData, category: '' });
                      } else {
                        setFormData({ ...formData, category: value });
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a category..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__add_new__" className="text-primary font-medium">
                        + Write / Add New Category...
                      </SelectItem>
                      {categories.map((category) => {
                        const categoryName = getLanguageValue(category.name);
                        return (
                          <SelectItem key={category._id} value={categoryName}>
                            {categoryName}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {formData.category && (
                <div className="flex items-center gap-2 pt-1">
                  <Badge variant="outline">{formData.category}</Badge>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setFormData({ ...formData, category: '' })}
                    className="h-6 px-2 text-xs"
                  >
                    Clear
                  </Button>
                </div>
              )}
            </div>
            {/* Languages */}
            <div className="space-y-2">
              <Label>Languages *</Label>
              <Popover open={languagesOpen} onOpenChange={setLanguagesOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    className="w-full justify-between"
                  >
                    <span className="truncate">{selectedLanguageLabel}</span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-full p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Search languages..." />
                    <CommandList>
                      <CommandEmpty>No language found.</CommandEmpty>
                      <CommandGroup>
                        {languages.map((lang) => {
                          const code = lang.code || '';
                          const isSelected = formData.languages.some((l) => l.code === code);
                          return (
                            <CommandItem
                              key={code}
                              value={code}
                              onSelect={() => {
                                if (isSelected) {
                                  setFormData({
                                    ...formData,
                                    languages: formData.languages.filter((l) => l.code !== code),
                                  });
                                } else {
                                  setFormData({
                                    ...formData,
                                    languages: [...formData.languages, { code, proficiency: 'native' }],
                                  });
                                  setSelectedLanguageForProficiency(code);
                                  setProficiencyDialogOpen(true);
                                }
                              }}
                            >
                              <input
                                type="checkbox"
                                className="mr-2 h-4 w-4"
                                checked={isSelected}
                                readOnly
                              />
                              <span className="truncate">{getLanguageValue(lang.name)}</span>
                              <span className="ml-2 text-xs text-muted-foreground">({lang.code})</span>
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              {formData.languages.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {formData.languages.map((lw) => {
                    const lang = libraryLanguageByCode.get(lw.code);
                    if (!lang) return null;
                    const prof = PROFICIENCY_LEVELS.find((p) => p.value === lw.proficiency);
                    return (
                      <Badge key={lw.code} variant="secondary" className="flex items-center gap-1">
                        {getLanguageValue(lang.name)}
                        <button
                          type="button"
                          className="ml-1 text-xs underline underline-offset-2 opacity-80 hover:opacity-100"
                          onClick={() => {
                            setSelectedLanguageForProficiency(lw.code);
                            setProficiencyDialogOpen(true);
                          }}
                        >
                          {prof?.label || 'Native'}
                        </button>
                        <button
                          className="ml-1 hover:text-destructive"
                          onClick={() => {
                            setFormData({
                              ...formData,
                              languages: formData.languages.filter((l) => l.code !== lw.code),
                            });
                          }}
                        >
                          ×
                        </button>
                      </Badge>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Price and Currency */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Price (INR) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.price}
                  onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                  placeholder="0.00"
                />
              </div>
              <div className="space-y-2">
                <Label>Currency</Label>
                <Popover open={currencyOpen} onOpenChange={setCurrencyOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      className="w-full justify-between"
                    >
                      {formData.currency || "Select currency..."}
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-full p-0" align="start">
                    <Command>
                      <CommandInput placeholder="Search currency..." />
                      <CommandList>
                        <CommandEmpty>No currency found.</CommandEmpty>
                        <CommandGroup>
                          {currencies.map((curr) => (
                            <CommandItem
                              key={curr.code}
                              value={curr.code}
                              onSelect={() => {
                                setFormData({ ...formData, currency: curr.code });
                                setCurrencyOpen(false);
                              }}
                            >
                              <Check
                                className={cn(
                                  "mr-2 h-4 w-4",
                                  formData.currency === curr.code ? "opacity-100" : "opacity-0"
                                )}
                              />
                              {curr.code} - {curr.name}
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {/* Introduction Video */}
            <div className="space-y-3 p-4 rounded-xl border bg-muted/20">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-semibold flex items-center gap-1.5">
                  <Film className="h-4 w-4 text-primary" />
                  Course Introduction Video
                </Label>
                {formData.introductionVideo && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setFormData({ ...formData, introductionVideo: '' })}
                    className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-3 w-3 mr-1" />
                    Remove
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Upload a short video or paste a link introducing yourself and the course so students can preview before enrolling.
              </p>

              {/* Video Player Preview */}
              {formData.introductionVideo && (
                <div className="relative rounded-lg overflow-hidden border bg-black aspect-video max-h-48 flex items-center justify-center">
                  {formData.introductionVideo.includes('youtube.com') || formData.introductionVideo.includes('youtu.be') ? (
                    <iframe
                      src={
                        formData.introductionVideo.includes('watch?v=')
                          ? formData.introductionVideo.replace('watch?v=', 'embed/')
                          : formData.introductionVideo
                      }
                      title="Intro Video Preview"
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : (
                    <video
                      src={formData.introductionVideo}
                      controls
                      playsInline
                      className="w-full h-full object-contain"
                    />
                  )}
                </div>
              )}

              {/* Upload Dropzone / Button */}
              <div className="space-y-2">
                <label className="block">
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/ogg,video/quicktime"
                    className="hidden"
                    onChange={handleVideoUpload}
                    disabled={videoUploading}
                  />
                  <div className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-dashed border-primary/40 bg-primary/5 hover:bg-primary/10 cursor-pointer transition-colors text-sm font-medium text-primary">
                    {videoUploading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Uploading Video ({videoProgress}%)...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="h-4 w-4" />
                        <span>{formData.introductionVideo ? 'Replace Video File' : 'Upload Video File (MP4, WebM, MOV)'}</span>
                      </>
                    )}
                  </div>
                </label>

                {videoUploading && (
                  <div className="space-y-1">
                    <Progress value={videoProgress} className="h-2" />
                    <p className="text-[11px] text-muted-foreground text-right">{videoProgress}% uploaded</p>
                  </div>
                )}
              </div>

              {/* Or paste link */}
              <div className="space-y-1.5 pt-1">
                <Label className="text-xs text-muted-foreground">Or paste YouTube, Vimeo, or Video URL</Label>
                <Input
                  type="url"
                  value={formData.introductionVideo}
                  onChange={(e) => setFormData({ ...formData, introductionVideo: e.target.value })}
                  placeholder="https://youtube.com/watch?v=... or https://res.cloudinary.com/..."
                  className="text-xs h-9"
                />
              </div>
            </div>

            {/* Experience */}
            <div className="space-y-2">
              <Label>Experience</Label>
              <Textarea
                value={formData.experience}
                onChange={(e) => setFormData({ ...formData, experience: e.target.value })}
                placeholder="Describe your teaching experience..."
                rows={3}
              />
            </div>

            {/* Bio */}
            <div className="space-y-2">
              <Label>Bio</Label>
              <Textarea
                value={formData.bio}
                onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                placeholder="Tell students about yourself..."
                rows={4}
              />
            </div>

            {/* About Course */}
            <div className="space-y-2">
              <Label>About Course</Label>
              <Textarea
                value={formData.aboutCourse}
                onChange={(e) => setFormData({ ...formData, aboutCourse: e.target.value })}
                placeholder="Describe what you'll teach in this course..."
                rows={4}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setEditDialogOpen(false);
                setEditingId(null);
              }}
            >
              Cancel
            </Button>
            <Button onClick={handleUpdateCourse} disabled={submitting}>
              {submitting ? 'Updating...' : 'Update Request'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Proficiency Selection Dialog */}
      <Dialog open={proficiencyDialogOpen} onOpenChange={setProficiencyDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Select Proficiency</DialogTitle>
            <DialogDescription>
              Choose your proficiency level for the selected language.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-4">
            {PROFICIENCY_LEVELS.map((level) => (
              <button
                key={level.value}
                type="button"
                className="w-full text-left px-3 py-2 rounded-md border hover:bg-muted transition-colors"
                onClick={() => {
                  if (!selectedLanguageForProficiency) return;
                  setFormData((prev) => ({
                    ...prev,
                    languages: prev.languages.map((l) =>
                      l.code === selectedLanguageForProficiency ? { ...l, proficiency: level.value } : l
                    ),
                  }));
                  setProficiencyDialogOpen(false);
                }}
              >
                {level.label}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Intro Video Preview Dialog */}
      <Dialog open={videoPreviewOpen} onOpenChange={setVideoPreviewOpen}>
        <DialogContent className="max-w-3xl p-0 overflow-hidden bg-black/95 border-border/40">
          <DialogHeader className="p-4 bg-background border-b flex flex-row items-center justify-between">
            <DialogTitle className="text-base flex items-center gap-2">
              <Film className="h-4 w-4 text-primary" />
              Course Introduction Video
            </DialogTitle>
          </DialogHeader>
          <div className="relative aspect-video w-full bg-black flex items-center justify-center">
            {previewVideoUrl && (
              previewVideoUrl.includes('youtube.com') || previewVideoUrl.includes('youtu.be') ? (
                <iframe
                  src={
                    previewVideoUrl.includes('watch?v=')
                      ? previewVideoUrl.replace('watch?v=', 'embed/')
                      : previewVideoUrl
                  }
                  title="Intro Video"
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <video
                  src={previewVideoUrl}
                  controls
                  autoPlay
                  playsInline
                  className="w-full h-full object-contain"
                />
              )
            )}
          </div>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
};

export default TeacherMyCoursesPage;


