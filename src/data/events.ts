import type { AgeGroup, EventId, GroupDefinition, SportEventDefinition } from '../types/sports';

export const SPORTS_EVENTS: Record<EventId, SportEventDefinition> = {
  '50m': {
    id: '50m',
    nameEn: '50 Metre',
    nameBn: '৫০ মিটার দৌড়',
    categoryEn: 'Track',
    categoryBn: 'দৌড়',
  },
  '75m': {
    id: '75m',
    nameEn: '75 Metre',
    nameBn: '৭৫ মিটার দৌড়',
    categoryEn: 'Track',
    categoryBn: 'দৌড়',
  },
  '100m': {
    id: '100m',
    nameEn: '100 Metre',
    nameBn: '১০০ মিটার দৌড়',
    categoryEn: 'Track',
    categoryBn: 'দৌড়',
  },
  '200m': {
    id: '200m',
    nameEn: '200 Metre',
    nameBn: '২০০ মিটার দৌড়',
    categoryEn: 'Track',
    categoryBn: 'দৌড়',
  },
  shuttle_race: {
    id: 'shuttle_race',
    nameEn: 'Shuttle Race',
    nameBn: 'শাটল রেস',
    categoryEn: 'Track',
    categoryBn: 'দৌড়',
  },
  long_jump: {
    id: 'long_jump',
    nameEn: 'Long Jump',
    nameBn: 'লং জাম্প',
    categoryEn: 'Field',
    categoryBn: 'মাঠ ইভেন্ট',
  },
  high_jump: {
    id: 'high_jump',
    nameEn: 'High Jump',
    nameBn: 'হাই জাম্প',
    categoryEn: 'Field',
    categoryBn: 'মাঠ ইভেন্ট',
  },
  ball_throwing: {
    id: 'ball_throwing',
    nameEn: 'Ball Throwing',
    nameBn: 'বল ছোড়া',
    categoryEn: 'Field',
    categoryBn: 'মাঠ ইভেন্ট',
  },
  yoga: {
    id: 'yoga',
    nameEn: 'Yoga',
    nameBn: 'যোগাসন',
    categoryEn: 'Exclusive',
    categoryBn: 'একক ইভেন্ট',
    exclusive: true,
  },
  gymnastics: {
    id: 'gymnastics',
    nameEn: 'Gymnastics',
    nameBn: 'জিমন্যাস্টিক্স',
    categoryEn: 'Exclusive',
    categoryBn: 'একক ইভেন্ট',
    exclusive: true,
  },
};

export const EXCLUSIVE_EVENTS: ReadonlySet<EventId> = new Set<EventId>(['yoga', 'gymnastics']);

export const MAX_TRACK_FIELD_EVENTS_PER_STUDENT = 2;

export function checkStudentEventRuleConflict(
  existingEvents: Iterable<EventId>,
  candidateEvent: EventId,
): string | null {
  const existingSet = new Set<EventId>(existingEvents);
  if (candidateEvent === 'yoga') {
    for (const ev of existingSet) {
      if (ev !== 'yoga') {
        return 'Rule violation: A student participating in Yoga cannot participate in any other event.';
      }
    }
  }
  if (candidateEvent === 'gymnastics') {
    for (const ev of existingSet) {
      if (ev !== 'gymnastics') {
        return 'Rule violation: A student participating in Gymnastics cannot participate in any other event.';
      }
    }
  }
  if (existingSet.has('yoga') && candidateEvent !== 'yoga') {
    return 'Rule violation: A student participating in Yoga cannot participate in any other event.';
  }
  if (existingSet.has('gymnastics') && candidateEvent !== 'gymnastics') {
    return 'Rule violation: A student participating in Gymnastics cannot participate in any other event.';
  }

  const combined = new Set<EventId>(existingSet);
  combined.add(candidateEvent);
  if (combined.size > MAX_TRACK_FIELD_EVENTS_PER_STUDENT) {
    return `Rule violation: A participant can participate in a maximum of ${MAX_TRACK_FIELD_EVENTS_PER_STUDENT} Track/Field events.`;
  }

  return null;
}

export const GROUP_DEFINITIONS: GroupDefinition[] = [
  {
    id: 'A',
    labelEn: 'Group A',
    labelBn: 'গ্রুপ A',
    events: ['75m', 'shuttle_race', 'long_jump', 'yoga'],
    ruleNoteEn:
      'Maximum 2 Track/Field events per participant. A student participating in Yoga cannot participate in any other event.',
    ruleNoteBn:
      'প্রতি অংশগ্রহণকারী সর্বোচ্চ ২টি ট্র্যাক/ফিল্ড ইভেন্টে অংশ নিতে পারবে। যে শিক্ষার্থী যোগাসনে অংশগ্রহণ করবে, সে অন্য কোনো ইভেন্টে অংশগ্রহণ করতে পারবে না।',
  },
  {
    id: 'B',
    labelEn: 'Group B',
    labelBn: 'গ্রুপ B',
    events: ['100m', '200m', 'long_jump', 'high_jump', 'yoga', 'gymnastics'],
    ruleNoteEn:
      'Maximum 2 Track/Field events per participant. A student participating in Yoga or Gymnastics cannot participate in any other event.',
    ruleNoteBn:
      'প্রতি অংশগ্রহণকারী সর্বোচ্চ ২টি ট্র্যাক/ফিল্ড ইভেন্টে অংশ নিতে পারবে। যে শিক্ষার্থী যোগাসন বা জিমন্যাস্টিক্সে অংশগ্রহণ করবে, সে অন্য কোনো ইভেন্টে অংশগ্রহণ করতে পারবে না।',
  },
  {
    id: 'C',
    labelEn: 'Group C',
    labelBn: 'গ্রুপ C',
    events: ['100m', '200m', 'long_jump', 'high_jump', 'yoga', 'gymnastics'],
    ruleNoteEn:
      'Maximum 2 Track/Field events per participant. A student participating in Yoga or Gymnastics cannot participate in any other event.',
    ruleNoteBn:
      'প্রতি অংশগ্রহণকারী সর্বোচ্চ ২টি ট্র্যাক/ফিল্ড ইভেন্টে অংশ নিতে পারবে। যে শিক্ষার্থী যোগাসন বা জিমন্যাস্টিক্সে অংশগ্রহণ করবে, সে অন্য কোনো ইভেন্টে অংশগ্রহণ করতে পারবে না।',
  },
  {
    id: 'D',
    labelEn: 'Group D',
    labelBn: 'গ্রুপ D',
    events: ['50m', 'ball_throwing'],
    ruleNoteEn: 'Maximum 2 Track/Field events per participant.',
    ruleNoteBn: 'প্রতি অংশগ্রহণকারী সর্বোচ্চ ২টি ট্র্যাক/ফিল্ড ইভেন্টে অংশ নিতে পারবে।',
  },
  {
    id: 'E',
    labelEn: 'Group E',
    labelBn: 'গ্রুপ E',
    events: ['50m', 'ball_throwing'],
    ruleNoteEn: 'Maximum 2 Track/Field events per participant.',
    ruleNoteBn: 'প্রতি অংশগ্রহণকারী সর্বোচ্চ ২টি ট্র্যাক/ফিল্ড ইভেন্টে অংশ নিতে পারবে।',
  },
];

export const ALL_GROUPS: AgeGroup[] = ['A', 'B', 'C', 'D', 'E'];

export function getGroupDefinition(group: AgeGroup): GroupDefinition {
  return GROUP_DEFINITIONS.find((item) => item.id === group) ?? GROUP_DEFINITIONS[0];
}

export interface EventValidationResult {
  valid: boolean;
  errorKey?: 'noEvents' | 'invalidEventForGroup' | 'yogaExclusive' | 'maxTwoEvents';
}

/**
 * Validates selected events against group eligibility, max 2 Track/Field events,
 * and Yoga / Gymnastics exclusivity.
 * Kept synchronized with firestore.rules isValidEventsList().
 */
export function validateParticipantEvents(
  group: AgeGroup,
  selectedEvents: EventId[],
): EventValidationResult {
  if (selectedEvents.length === 0) {
    return { valid: false, errorKey: 'noEvents' };
  }
  const groupDef = getGroupDefinition(group);
  const allowed = new Set<EventId>(groupDef.events);

  for (const eventId of selectedEvents) {
    if (!allowed.has(eventId)) {
      return { valid: false, errorKey: 'invalidEventForGroup' };
    }
  }

  if (
    (selectedEvents.includes('yoga') || selectedEvents.includes('gymnastics')) &&
    selectedEvents.length > 1
  ) {
    return { valid: false, errorKey: 'yogaExclusive' };
  }

  if (selectedEvents.length > MAX_TRACK_FIELD_EVENTS_PER_STUDENT) {
    return { valid: false, errorKey: 'maxTwoEvents' };
  }

  return { valid: true };
}
