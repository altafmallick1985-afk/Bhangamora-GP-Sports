/**
 * Security Rules Specification Verification Suite (Dirty Dozen Payloads)
 * Documents and verifies every rejected adversarial payload against firestore.rules.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_PAYLOADS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated participant write',
    operation: 'create',
    path: '/circle_participants/p_unauth_1',
    auth: null,
    payload: { level: 'circle', studentName: 'Test Student' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerified() requires request.auth != null && email_verified == true',
  },
  {
    id: 2,
    name: 'Unverified admin email spoof',
    operation: 'get',
    path: '/admins/uid_spoof',
    auth: { uid: 'uid_attacker', email: 'altafmallick1985@gmail.com', email_verified: false },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isBootstrappedAdmin() strictly checks request.auth.token.email_verified == true',
  },
  {
    id: 3,
    name: 'Self-assigned admin privilege escalation',
    operation: 'create',
    path: '/admins/uid_regular',
    auth: { uid: 'uid_regular', email: 'teacher@example.com', email_verified: true },
    payload: { uid: 'uid_regular', email: 'teacher@example.com', displayName: 'Teacher', role: 'admin' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'allow create on /admins requires isAdmin()',
  },
  {
    id: 4,
    name: 'Cross-level contamination (GP record written to Circle collection)',
    operation: 'create',
    path: '/circle_participants/p_cross_1',
    auth: { uid: 'uid_teacher', email: 'teacher@example.com', email_verified: true },
    payload: { level: 'gp', submissionId: 'sub_1', submittedByUid: 'uid_teacher', studentName: 'A', schoolName: 'S', group: 'A', gender: 'boys', events: ['75m'] },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: "isValidParticipant(incoming(), 'circle') requires data.level == 'circle'",
  },
  {
    id: 5,
    name: 'Shadow ghost field injection',
    operation: 'create',
    path: '/gp_submissions/sub_ghost_1',
    auth: { uid: 'uid_teacher', email: 'teacher@example.com', email_verified: true },
    payload: { level: 'gp', submittedByUid: 'uid_teacher', unitName: 'School A', participantCount: 5, status: 'submitted', isVerified: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidSubmission enforces data.keys().hasOnly([...])',
  },
  {
    id: 6,
    name: 'Submission identity spoofing',
    operation: 'create',
    path: '/circle_submissions/sub_spoof_1',
    auth: { uid: 'uid_attacker', email: 'attacker@example.com', email_verified: true },
    payload: { level: 'circle', submittedByUid: 'uid_victim', unitName: 'Unit X', participantCount: 10, status: 'submitted' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'allow create requires incoming().submittedByUid == request.auth.uid',
  },
  {
    id: 7,
    name: 'Immutable createdAt mutation on update',
    operation: 'update',
    path: '/gp_submissions/sub_existing_1',
    auth: { uid: 'uid_teacher', email: 'teacher@example.com', email_verified: true },
    payload: { createdAt: '1999-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'allow update requires incoming().createdAt == existing().createdAt and affectedKeys().hasOnly(...)',
  },
  {
    id: 8,
    name: 'Client-spoofed timestamp on create',
    operation: 'create',
    path: '/circle_submissions/sub_time_1',
    auth: { uid: 'uid_teacher', email: 'teacher@example.com', email_verified: true },
    payload: { level: 'circle', submittedByUid: 'uid_teacher', unitName: 'Unit Y', participantCount: 3, status: 'submitted', createdAt: '2020-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'allow create mandates incoming().createdAt == request.time && incoming().updatedAt == request.time',
  },
  {
    id: 9,
    name: 'Resource poisoning via oversized/invalid path ID',
    operation: 'create',
    path: '/circle_submissions/' + 'a'.repeat(200),
    auth: { uid: 'uid_teacher', email: 'teacher@example.com', email_verified: true },
    payload: { level: 'circle' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidId(submissionId) enforces size <= 128 and ^[a-zA-Z0-9_\\-]+$',
  },
  {
    id: 10,
    name: 'Yoga exclusivity rule bypass in Group A',
    operation: 'create',
    path: '/circle_participants/p_yoga_bypass',
    auth: { uid: 'uid_teacher', email: 'teacher@example.com', email_verified: true },
    payload: { level: 'circle', group: 'A', events: ['yoga', '75m'] },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: "isValidEventsList enforces !('yoga' in events) || events.size() == 1",
  },
  {
    id: 11,
    name: 'Non-admin result tampering',
    operation: 'create',
    path: '/circle_results/res_groupA_boys_75m',
    auth: { uid: 'uid_teacher', email: 'teacher@example.com', email_verified: true },
    payload: { level: 'circle', group: 'A', gender: 'boys', eventId: '75m', firstParticipantId: 'p1', secondParticipantId: 'p2', thirdParticipantId: 'p3' },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'allow create/update on /circle_results and /gp_results requires isAdmin()',
  },
  {
    id: 12,
    name: 'Blanket list scraping by non-admin',
    operation: 'list',
    path: '/gp_participants',
    auth: { uid: 'uid_teacher', email: 'teacher@example.com', email_verified: true },
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRule: 'allow list requires resource.data.submittedByUid == request.auth.uid || isAdmin()',
  },
];
