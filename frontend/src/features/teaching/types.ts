export interface WorkResult {
  status: 'NOT_STARTED' | 'IN_PROGRESS' | 'DONE';
  attempts: number;
  percentage: number | null;
  best_attempt_id: string | null;
  first_submitted_at: string | null;
  late: boolean;
}

export interface Assignment {
  id: string;
  quiz_id: string;
  quiz_title: string;
  quiz_status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  duration_minutes: number;
  max_attempts: number;
  assigned_at: string;
  due_at: string | null;
}

export interface ClassCard {
  id: string;
  name: string;
  description: string | null;
  is_archived: boolean;
  join_code: string;
  created_at: string;
  subject: { id: string; name: string };
  teacher: { id: string; full_name: string } | null;
  member_count: number;
  assignment_count: number;
}

export interface ClassMember {
  id: string;
  full_name: string;
  email: string;
  is_active: boolean;
  joined_at: string;
  results: Record<string, WorkResult>;
}

export interface ClassDetail extends ClassCard {
  assignments: Assignment[];
  members: ClassMember[];
}

export interface MyClass {
  id: string;
  name: string;
  description: string | null;
  subject: { id: string; name: string };
  teacher_name: string | null;
  assignments: (Assignment & { result: WorkResult })[];
}

export interface Teacher {
  id: string;
  full_name: string;
  email: string;
  is_active: boolean;
  subject_ids: string[];
}
