export type Language = 'en' | 'bn';

export type CompetitionLevel = 'circle' | 'gp';

export type AgeGroup = 'A' | 'B' | 'C' | 'D' | 'E';

export type Gender = 'boys' | 'girls';

export type AppRoute =
  | 'home'
  | 'entry'
  | 'admin-login'
  | 'admin-dashboard';

export type EntrySection = 'overview' | 'excel-entry' | 'events';

export type AdminSection =
  | 'overview'
  | 'participants'
  | 'events'
  | 'excel'
  | 'results'
  | 'certificates'
  | 'admin-panel';

export type EventId =
  | '50m'
  | '75m'
  | '100m'
  | '200m'
  | 'shuttle_race'
  | 'long_jump'
  | 'high_jump'
  | 'ball_throwing'
  | 'yoga'
  | 'gymnastics';

export interface SportEventDefinition {
  id: EventId;
  nameEn: string;
  nameBn: string;
  categoryEn: string;
  categoryBn: string;
  exclusive?: boolean;
}

export interface GroupDefinition {
  id: AgeGroup;
  labelEn: string;
  labelBn: string;
  events: EventId[];
  ruleNoteEn?: string;
  ruleNoteBn?: string;
}

export interface SubmissionRecord {
  id: string;
  level: CompetitionLevel;
  submittedByUid: string;
  unitName: string;
  udiseCode: string;
  participantCount: number;
  status: 'draft' | 'submitted' | 'updated' | 'verified';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ParticipantRecord {
  id: string;
  level: CompetitionLevel;
  submissionId: string;
  submittedByUid: string;
  chestNo: number;
  studentKey: string;
  studentName: string;
  fatherName: string;
  dob: string;
  studentClass: string;
  schoolName: string;
  udiseCode: string;
  group: AgeGroup;
  gender: Gender;
  events: EventId[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type EventPositionKey =
  | 'first'
  | 'second'
  | 'third'
  | 'fourth'
  | 'fifth'
  | 'sixth'
  | 'seventh';

export interface EventResultRecord {
  id: string;
  level: CompetitionLevel;
  group: AgeGroup;
  gender: Gender;
  eventId: EventId;
  firstParticipantId: string;
  secondParticipantId: string;
  thirdParticipantId: string;
  submittedFirstId: string;
  submittedSecondId: string;
  submittedThirdId: string;
  fourthParticipantId: string;
  fifthParticipantId: string;
  sixthParticipantId: string;
  seventhParticipantId: string;
  officialSaved: boolean;
  updatedByUid: string;
  updatedAt?: unknown;
}

export interface CompetitionConfig {
  seasonYear: string;
  certificateVenue: string;
  certificateDate: string;
  circleEntryOpen: boolean;
  gpEntryOpen: boolean;
  updatedAt?: unknown;
}
