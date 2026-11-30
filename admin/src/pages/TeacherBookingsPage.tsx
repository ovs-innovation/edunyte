import { useEffect, useState } from 'react';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { Button } from '@/components/ui/button';
import { Calendar, Clock, Video, User, CheckCircle2, XCircle, ExternalLink, Play, Upload, Loader2, Film, Trash2, Info } from 'lucide-react';
import { BookingAPI, ApiBooking } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { getLanguageValue } from '@/lib/languageHelper';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useRole } from '@/contexts/RoleContext';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';

const TeacherBookingsPage = () => {
  const { currentRole } = useRole();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<ApiBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<'all' | 'scheduled' | 'completed' | 'cancelled' | 'no_show'>('all');
  const [meetingDialogOpen, setMeetingDialogOpen] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<ApiBooking | null>(null);
  const [meetingFormData, setMeetingFormData] = useState({
    meetingType: 'zoom' as 'zoom' | 'google_meet' | 'teams' | 'custom',
    meetingUrl: '',
    meetingId: '',
    meetingPassword: '',
  });

  // Recording management states
  const [recordingDialogOpen, setRecordingDialogOpen] = useState(false);
  const [recordingBooking, setRecordingBooking] = useState<ApiBooking | null>(null);
  const [recordingFormData, setRecordingFormData] = useState({
    recordingUrl: '',
    recordingDuration: 0,
    recordingNotes: '',
  });
  const [recordingUploading, setRecordingUploading] = useState(false);
  const [recordingProgress, setRecordingProgress] = useState(0);
  const [savingRecording, setSavingRecording] = useState(false);
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string | null>(null);
  const [videoPreviewOpen, setVideoPreviewOpen] = useState(false);
  const { toast } = useToast();

  const getEmbedUrl = (url: string) => {
    if (!url) return '';
    const driveMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (driveMatch) {
      return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
    }
    const ytMatch = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
    if (ytMatch) {
      return `https://www.youtube.com/embed/${ytMatch[1]}`;
    }
    return url;
  };

  const isDirectVideo = (url: string) => {
    if (!url) return false;
    return (
      url.includes('res.cloudinary.com') ||
      url.endsWith('.mp4') ||
      url.endsWith('.webm') ||
      url.endsWith('.mov') ||
      url.includes('/video/upload/')
    );
  };

  const handleOpenRecordingDialog = (booking: ApiBooking) => {
    setRecordingBooking(booking);
    setRecordingFormData({
      recordingUrl: booking.recordingUrl || '',
      recordingDuration: booking.recordingDuration || booking.duration || 60,
      recordingNotes: booking.recordingNotes || '',
    });
    setRecordingDialogOpen(true);
  };

  const handleSaveRecording = async () => {
    if (!recordingBooking) return;
    try {
      setSavingRecording(true);
      const res = await BookingAPI.updateMeetingDetails(recordingBooking._id, {
        recordingUrl: recordingFormData.recordingUrl,
        recordingDuration: Number(recordingFormData.recordingDuration) || 0,
        recordingNotes: recordingFormData.recordingNotes,
      });
      toast({
        title: 'Recording Saved',
        description: 'Class recording has been successfully attached for student access.',
      });
      setBookings((prev) =>
        prev.map((b) => (b._id === recordingBooking._id ? { ...b, ...res.booking } : b))
      );
      setRecordingDialogOpen(false);
    } catch (err: any) {
      toast({
        title: 'Failed to Save Recording',
        description: err?.message || 'Error updating recording details',
        variant: 'destructive',
      });
    } finally {
      setSavingRecording(false);
    }
  };

  const handleRecordingFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !recordingBooking) return;

    if (!file.type.startsWith('video/')) {
      toast({
        title: 'Invalid File',
        description: 'Please select a valid video file (.mp4, .webm, .mov, etc.)',
        variant: 'destructive',
      });
      return;
    }

    try {
      setRecordingUploading(true);
      setRecordingProgress(5);
      const res = await BookingAPI.uploadRecording(
        recordingBooking._id,
        file,
        false,
        (percent) => setRecordingProgress(percent)
      );
      setRecordingFormData((prev) => ({
        ...prev,
        recordingUrl: res.recordingUrl,
        recordingDuration: res.recordingDuration || prev.recordingDuration,
      }));
      setBookings((prev) =>
        prev.map((b) => (b._id === recordingBooking._id ? { ...b, ...res.booking } : b))
      );
      toast({
        title: 'Video Uploaded',
        description: 'Recording uploaded and attached successfully.',
      });
    } catch (err: any) {
      toast({
        title: 'Upload Failed',
        description: err?.message || 'Failed to upload recording file.',
        variant: 'destructive',
      });
    } finally {
      setRecordingUploading(false);
      setRecordingProgress(0);
      e.target.value = '';
    }
  };

  useEffect(() => {
    if (currentRole !== 'teacher') {
      navigate('/');
      return;
    }
    loadBookings();
  }, [currentRole, filterStatus]);

  const loadBookings = async () => {
    setLoading(true);
    try {
      const status = filterStatus !== 'all' ? filterStatus : undefined;
      const data = await BookingAPI.getTeacherBookings({ status });
      setBookings(data.bookings || []);
    } catch (err: any) {
      toast({ title: 'Failed to load bookings', description: err?.message, variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenMeetingDialog = (booking: ApiBooking) => {
    setSelectedBooking(booking);
    setMeetingFormData({
      meetingType: booking.meetingType || 'zoom',
      meetingUrl: booking.meetingUrl || '',
      meetingId: booking.meetingId || '',
      meetingPassword: booking.meetingPassword || '',
    });
    setMeetingDialogOpen(true);
  };

  const handleUpdateMeeting = async () => {
    if (!selectedBooking) return;
    try {
      await BookingAPI.updateMeetingDetails(selectedBooking._id, meetingFormData);
      toast({ title: 'Meeting details updated successfully' });
      setMeetingDialogOpen(false);
      setSelectedBooking(null);
      loadBookings();
    } catch (err: any) {
      toast({ title: 'Update failed', description: err?.message, variant: 'destructive' });
    }
  };

  const handleUpdateStatus = async (id: string, status: 'completed' | 'cancelled' | 'no_show') => {
    try {
      await BookingAPI.updateTeacherStatus(id, { status, teacherNotes: '' });
      toast({ title: 'Booking status updated successfully' });
      loadBookings();
    } catch (err: any) {
      toast({ title: 'Update failed', description: err?.message, variant: 'destructive' });
    }
  };

  const getStudentName = (student: ApiBooking['studentId']) => {
    if (typeof student === 'string') return 'Unknown';
    return student.name || student.email || 'Unknown';
  };

  const getCourseName = (course: ApiBooking['courseId']) => {
    if (typeof course === 'string') return 'Unknown';
    return getLanguageValue(course.name) || 'Unknown';
  };

  const statusStyles: Record<string, string> = {
    scheduled: 'bg-primary/20 text-primary border-primary/30',
    completed: 'bg-success/20 text-success border-success/30',
    cancelled: 'bg-destructive/20 text-destructive border-destructive/30',
    no_show: 'bg-warning/20 text-warning border-warning/30',
  };

  const paymentStatusStyles: Record<string, string> = {
    pending: 'bg-warning/20 text-warning border-warning/30',
    paid: 'bg-success/20 text-success border-success/30',
    failed: 'bg-destructive/20 text-destructive border-destructive/30',
    refunded: 'bg-muted text-muted-foreground border-muted',
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between animate-fade-in">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground">My Bookings</h1>
            <p className="mt-1 text-muted-foreground">
              Manage your scheduled sessions with students.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Select value={filterStatus} onValueChange={(value) => setFilterStatus(value as any)}>
              <SelectTrigger className="w-[150px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="scheduled">Scheduled</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
                <SelectItem value="no_show">No Show</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Bookings Table */}
        {loading ? (
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead><Skeleton className="h-4 w-24" /></TableHead>
                  <TableHead><Skeleton className="h-4 w-24" /></TableHead>
                  <TableHead><Skeleton className="h-4 w-24" /></TableHead>
                  <TableHead><Skeleton className="h-4 w-24" /></TableHead>
                  <TableHead><Skeleton className="h-4 w-24" /></TableHead>
                </TableRow>
              </TableHeader>
            </Table>
          </div>
        ) : bookings.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-12 text-center">
            <Calendar className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
            <p className="text-muted-foreground">No bookings found</p>
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card overflow-hidden animate-slide-up">
            <Table>
              <TableHeader>
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="text-muted-foreground">Student</TableHead>
                  <TableHead className="text-muted-foreground">Course</TableHead>
                  <TableHead className="text-muted-foreground">Date & Time</TableHead>
                  <TableHead className="text-muted-foreground">Students</TableHead>
                  <TableHead className="text-muted-foreground">Status</TableHead>
                  <TableHead className="text-muted-foreground">Payment</TableHead>
                  <TableHead className="text-muted-foreground">Meeting</TableHead>
                  <TableHead className="text-muted-foreground">Recording</TableHead>
                  <TableHead className="text-muted-foreground text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bookings.map((booking) => (
                  <TableRow key={booking._id} className="border-border transition-colors hover:bg-muted/30">
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium">{getStudentName(booking.studentId)}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{getCourseName(booking.courseId)}</p>
                        <p className="text-xs text-muted-foreground">{booking.duration} mins</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div>
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-muted-foreground" />
                          <span className="text-sm">
                            {format(new Date(booking.sessionDate), 'MMM d, yyyy')}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 mt-1">
                          <Clock className="h-3 w-3 text-muted-foreground" />
                          <span className="text-xs text-muted-foreground">
                            {booking.startTime} - {booking.endTime} ({booking.timezone})
                          </span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <User className="h-3 w-3 text-muted-foreground" />
                        <span className="font-semibold">{(booking as any).studentCount || 1}</span>
                        <span className="text-xs text-muted-foreground">
                          {(booking as any).studentCount === 1 ? 'student' : 'students'}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn('border capitalize', statusStyles[booking.status] || 'bg-muted')}
                      >
                        {booking.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn('border capitalize', paymentStatusStyles[booking.paymentStatus] || 'bg-muted')}
                      >
                        {booking.paymentStatus}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {booking.meeting?.joinUrlTeacher ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => window.open(booking.meeting?.joinUrlTeacher, '_blank')}
                          className="gap-2"
                        >
                          <Video className="h-4 w-4" />
                          <ExternalLink className="h-3 w-3" />
                          Join Meeting
                        </Button>
                      ) : booking.meetingUrl ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => window.open(booking.meetingUrl, '_blank')}
                          className="gap-2"
                        >
                          <Video className="h-4 w-4" />
                          Join
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenMeetingDialog(booking)}
                        >
                          <Video className="h-4 w-4 mr-2" />
                          Add Link
                        </Button>
                      )}
                    </TableCell>
                    <TableCell>
                      {booking.recordingUrl ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setPreviewVideoUrl(booking.recordingUrl || '');
                              setVideoPreviewOpen(true);
                            }}
                            className="gap-1.5 h-8 bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 dark:text-blue-400"
                          >
                            <Play className="h-3.5 w-3.5 fill-current" />
                            Watch
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-foreground"
                            title="Edit Recording"
                            onClick={() => handleOpenRecordingDialog(booking)}
                          >
                            <Film className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleOpenRecordingDialog(booking)}
                          className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          Attach
                        </Button>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        {booking.status === 'scheduled' && (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              className="gap-2 text-success"
                              onClick={() => handleUpdateStatus(booking._id, 'completed')}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              Complete
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="gap-2 text-destructive"
                              onClick={() => handleUpdateStatus(booking._id, 'cancelled')}
                            >
                              <XCircle className="h-4 w-4" />
                              Cancel
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Meeting Details Dialog */}
      <Dialog open={meetingDialogOpen} onOpenChange={setMeetingDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Update Meeting Details</DialogTitle>
            <DialogDescription>
              Add or update meeting link for this session.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="meetingType">Meeting Type</Label>
              <Select
                value={meetingFormData.meetingType}
                onValueChange={(value) => setMeetingFormData({ ...meetingFormData, meetingType: value as any })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="zoom">Zoom</SelectItem>
                  <SelectItem value="google_meet">Google Meet</SelectItem>
                  <SelectItem value="teams">Microsoft Teams</SelectItem>
                  <SelectItem value="custom">Custom URL</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="meetingUrl">Meeting URL *</Label>
              <Input
                id="meetingUrl"
                type="url"
                value={meetingFormData.meetingUrl}
                onChange={(e) => setMeetingFormData({ ...meetingFormData, meetingUrl: e.target.value })}
                placeholder="https://zoom.us/j/..."
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="meetingId">Meeting ID</Label>
                <Input
                  id="meetingId"
                  value={meetingFormData.meetingId}
                  onChange={(e) => setMeetingFormData({ ...meetingFormData, meetingId: e.target.value })}
                  placeholder="123 456 7890"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="meetingPassword">Password</Label>
                <Input
                  id="meetingPassword"
                  value={meetingFormData.meetingPassword}
                  onChange={(e) => setMeetingFormData({ ...meetingFormData, meetingPassword: e.target.value })}
                  placeholder="Optional"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMeetingDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleUpdateMeeting} disabled={!meetingFormData.meetingUrl}>
              Update Meeting
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Session Recording Dialog */}
      <Dialog open={recordingDialogOpen} onOpenChange={setRecordingDialogOpen}>
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Film className="h-5 w-5 text-primary" />
              Class / Session Recording
            </DialogTitle>
            <DialogDescription>
              Attach a recording so students can watch this live session later. Supports Google Meet / Google Drive links, YouTube, or direct video uploads.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            {/* Google Drive / Meet info banner */}
            <div className="rounded-lg bg-blue-500/10 border border-blue-500/20 p-3 text-xs text-blue-600 dark:text-blue-400 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <Info className="h-4 w-4" />
                Using Google Meet Recordings?
              </div>
              <p>
                Google Meet saves recordings in Google Drive under the <strong>Meet Recordings</strong> folder. Copy its share link (set to <em>Anyone with link can view</em>) and paste it below.
              </p>
            </div>

            {/* Direct Link Input */}
            <div className="space-y-2">
              <Label htmlFor="recordingUrl">Recording Link (Google Drive / Meet / YouTube / MP4)</Label>
              <Input
                id="recordingUrl"
                type="url"
                value={recordingFormData.recordingUrl}
                onChange={(e) => setRecordingFormData({ ...recordingFormData, recordingUrl: e.target.value })}
                placeholder="https://drive.google.com/file/d/... or https://..."
              />
            </div>

            {/* Or File Upload */}
            <div className="space-y-2">
              <Label>Or Upload Recording Video File (.mp4, .webm)</Label>
              <div className="border-2 border-dashed border-border rounded-lg p-4 text-center hover:bg-muted/30 transition-colors">
                <input
                  type="file"
                  id="recordingFileInput"
                  accept="video/*"
                  onChange={handleRecordingFileUpload}
                  className="hidden"
                  disabled={recordingUploading}
                />
                <label
                  htmlFor="recordingFileInput"
                  className="cursor-pointer flex flex-col items-center justify-center gap-2 text-sm text-muted-foreground hover:text-foreground"
                >
                  {recordingUploading ? (
                    <div className="w-full space-y-2">
                      <div className="flex items-center justify-center gap-2">
                        <Loader2 className="h-5 w-5 animate-spin text-primary" />
                        <span>Uploading recording... {recordingProgress > 0 && `${recordingProgress}%`}</span>
                      </div>
                      <Progress value={recordingProgress} className="h-2 w-full" />
                    </div>
                  ) : (
                    <>
                      <Upload className="h-6 w-6 text-primary" />
                      <div>
                        <span className="font-medium text-foreground">Click to upload video</span>
                        <p className="text-xs text-muted-foreground mt-0.5">MP4, WebM, MOV up to 500MB</p>
                      </div>
                    </>
                  )}
                </label>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="recDuration">Duration (minutes)</Label>
                <Input
                  id="recDuration"
                  type="number"
                  min="0"
                  value={recordingFormData.recordingDuration}
                  onChange={(e) => setRecordingFormData({ ...recordingFormData, recordingDuration: Number(e.target.value) || 0 })}
                  placeholder="60"
                />
              </div>
              <div className="space-y-2 flex flex-col justify-end">
                {recordingFormData.recordingUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full gap-2 text-blue-600 border-blue-500/30"
                    onClick={() => {
                      setPreviewVideoUrl(recordingFormData.recordingUrl);
                      setVideoPreviewOpen(true);
                    }}
                  >
                    <Play className="h-4 w-4" />
                    Preview Player
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="recordingNotes">Notes for Students (Optional)</Label>
              <Textarea
                id="recordingNotes"
                rows={2}
                value={recordingFormData.recordingNotes}
                onChange={(e) => setRecordingFormData({ ...recordingFormData, recordingNotes: e.target.value })}
                placeholder="Key topics discussed, timestamps, or practice instructions..."
              />
            </div>
          </div>

          <DialogFooter className="flex items-center justify-between sm:justify-between">
            {recordingFormData.recordingUrl ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="gap-1.5"
                onClick={() => {
                  setRecordingFormData((prev) => ({ ...prev, recordingUrl: '' }));
                }}
              >
                <Trash2 className="h-4 w-4" />
                Remove Link
              </Button>
            ) : <div />}
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setRecordingDialogOpen(false)} disabled={savingRecording || recordingUploading}>
                Cancel
              </Button>
              <Button onClick={handleSaveRecording} disabled={savingRecording || recordingUploading}>
                {savingRecording ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save Recording'
                )}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Video Player Modal */}
      <Dialog open={videoPreviewOpen} onOpenChange={setVideoPreviewOpen}>
        <DialogContent className="max-w-4xl p-2 sm:p-4 bg-black/95 text-white border-zinc-800">
          <DialogHeader className="p-2 pb-0 flex flex-row items-center justify-between">
            <DialogTitle className="text-base text-zinc-200 flex items-center gap-2">
              <Play className="h-4 w-4 text-primary" />
              Recording Preview
            </DialogTitle>
          </DialogHeader>
          <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black mt-2">
            {previewVideoUrl ? (
              isDirectVideo(previewVideoUrl) ? (
                <video
                  src={previewVideoUrl}
                  controls
                  autoPlay
                  className="w-full h-full object-contain"
                />
              ) : (
                <iframe
                  src={getEmbedUrl(previewVideoUrl)}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              )
            ) : (
              <div className="flex h-full items-center justify-center text-zinc-500">
                No video URL provided
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
};

export default TeacherBookingsPage;

