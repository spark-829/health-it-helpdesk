export type Role = "agent" | "supervisor" | "facility";
export type FacilityType = "RHU" | "Health Center" | "BHS" | "Hospital";
export type EmrStatus = "Not started" | "Installed" | "Trained" | "Live";
export type System = "iClinicSys" | "iHOMIS" | "eFHSIS" | "Network" | "Hardware" | "Other";
export type Category =
  | "Login and account" | "Data entry" | "Sync and upload" | "Installation"
  | "Report generation" | "Hardware and network" | "Training request" | "Other";
export type Channel = "Phone" | "Walk-in" | "Email" | "Portal" | "Site visit" | "Facebook page";
export type Priority = "Low" | "Normal" | "High" | "Urgent";
export type TicketStatus = "New" | "Open" | "Pending" | "Solved" | "Closed";
export type VisitType = "Installation" | "Training" | "Troubleshooting" | "Monitoring" | "Readiness assessment";
export type AccountSystem = "iClinicSys" | "iHOMIS" | "eFHSIS";
export type AccountRequestType = "Add account" | "Edit information" | "Delete/disable account" | "Password reset";
export type EmploymentStatus = "Regular" | "Contractual" | "Job Order" | "Coterminous" | "Consultant" | "Others";
export type ArtaClass = "Simple" | "Complex" | "Highly technical";
export type AccountStatus = "Submitted" | "Validated" | "Endorsed to KMITS" | "Issued" | "Returned";
export type ReportStatus = "Draft" | "For approval" | "Approved";

export const SYSTEMS: System[] = ["iClinicSys", "iHOMIS", "eFHSIS", "Network", "Hardware", "Other"];
export const CATEGORIES: Category[] = [
  "Login and account", "Data entry", "Sync and upload", "Installation",
  "Report generation", "Hardware and network", "Training request", "Other",
];
export const CHANNELS: Channel[] = ["Phone", "Walk-in", "Email", "Portal", "Site visit", "Facebook page"];
export const PRIORITIES: Priority[] = ["Low", "Normal", "High", "Urgent"];
export const VISIT_TYPES: VisitType[] = ["Installation", "Training", "Troubleshooting", "Monitoring", "Readiness assessment"];
export const ACCOUNT_SYSTEMS: AccountSystem[] = ["iClinicSys", "iHOMIS", "eFHSIS"];
export const ACCOUNT_TYPES: AccountRequestType[] = ["Add account", "Edit information", "Delete/disable account", "Password reset"];
export const EMPLOYMENT_STATUSES: EmploymentStatus[] = ["Regular", "Contractual", "Job Order", "Coterminous", "Consultant", "Others"];
export const ARTA_CLASSES: ArtaClass[] = ["Simple", "Complex", "Highly technical"];
export const EMR_STATUSES: EmrStatus[] = ["Not started", "Installed", "Trained", "Live"];

export interface Facility {
  id: string;
  code: string;
  name: string;
  type: FacilityType;
  province: string;
  municipality: string;
  systems: string[];
  emr_status: EmrStatus;
  nhfr_code: string | null;
  readiness: Record<string, boolean>;
  readiness_updated_at: string | null;
  contact_person: string | null;
  phone: string | null;
}

export interface Profile {
  id: string;
  full_name: string;
  title: string | null;
  role: Role;
  facility_id: string | null;
  is_active: boolean;
}

export interface Faq {
  id: number;
  question: string;
  answer: string;
  system: System;
  is_published: boolean;
  views: number;
  source_ticket_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface Ticket {
  id: number;
  facility_id: string;
  requester_id: string | null;
  requester_name: string;
  channel: Channel;
  system: System;
  category: Category;
  subject: string;
  description: string;
  priority: Priority;
  status: TicketStatus;
  assignee_id: string | null;
  faq_id: number | null;
  created_at: string;
  updated_at: string;
  first_response_due: string | null;
  resolve_due: string | null;
  first_response_at: string | null;
  solved_at: string | null;
  arta_class: ArtaClass;
  acknowledged_at: string | null;
  endorsed_unit: string | null;
  endorsed_at: string | null;
}

export interface TicketComment {
  id: number;
  ticket_id: number;
  author_id: string;
  body: string;
  is_internal: boolean;
  created_at: string;
}

export interface Visit {
  id: number;
  facility_id: string;
  visit_date: string;
  visit_type: VisitType;
  systems: string[];
  purpose: string;
  findings: string | null;
  actions_taken: string | null;
  persons_trained: number;
  ticket_id: number | null;
  staff_id: string | null;
  created_at: string;
}

export interface AccountRequest {
  id: number;
  facility_id: string;
  system: AccountSystem;
  request_type: AccountRequestType;
  applicant_name: string;
  position: string;
  email: string | null;
  employee_id_masked: string | null;
  employment_status: EmploymentStatus | null;
  head_name: string | null;
  head_approved_on: string | null;
  check_employment: boolean;
  check_head_approval: boolean;
  check_training: boolean;
  status: AccountStatus;
  remarks: string | null;
  requested_by: string | null;
  validated_by: string | null;
  validated_at: string | null;
  endorsed_at: string | null;
  issued_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CsmResponse {
  ticket_id: number;
  sqd_time: number;
  sqd_communication: number;
  sqd_courtesy: number;
  sqd_outcome: number;
  comment: string | null;
  created_at: string;
}

export interface EfhsisSubmission {
  id: number;
  facility_id: string;
  period: string;
  form: "M1" | "M2";
  submitted_on: string;
  remarks: string | null;
}

export interface MonthlyReportRow {
  id: number;
  period: string;
  status: ReportStatus;
  summary: unknown;
  remarks: string | null;
  prepared_by: string | null;
  prepared_at: string;
  approved_by: string | null;
  approved_at: string | null;
}

export interface AuditRow {
  id: number;
  table_name: string;
  row_id: string;
  action: string;
  actor: string | null;
  changes: Record<string, [unknown, unknown]> | null;
  at: string;
}

/** Mirrors the SQL hd_is_delegated(): eFHSIS accounts are issued by the region, others go to KMITS. */
export function isDelegated(system: string): boolean {
  return system === "eFHSIS";
}
