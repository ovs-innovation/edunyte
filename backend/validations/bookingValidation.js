import { z } from "zod";

/**
 * Validation schemas for Booking operations
 */
export const createBookingSchema = z.object({
  availabilityId: z.string().min(1, "Availability ID is required"),
  languageId: z.string().min(1, "Language ID is required"), // Required to identify which language the student wants
  studentNotes: z.string().optional().default(""),
});

export const updateBookingStatusSchema = z.object({
  status: z.enum(["scheduled", "completed", "cancelled", "no_show"]),
  cancellationReason: z.string().optional(),
});

export const updateBookingMeetingSchema = z.object({
  meetingType: z.enum(["zoom", "google_meet", "teams", "custom"]).optional(),
  meetingUrl: z.string().optional(),
  meetingId: z.string().optional(),
  meetingPassword: z.string().optional(),
  recordingUrl: z.string().optional(),
  recordingDuration: z.coerce.number().optional(),
  recordingNotes: z.string().optional(),
});

export const updateBookingRecordingSchema = z.object({
  recordingUrl: z.string().optional().default(""),
  recordingDuration: z.coerce.number().optional().default(0),
  recordingNotes: z.string().optional().default(""),
});

