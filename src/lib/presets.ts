import type { RoutineItem, WorkoutScheduleDay } from '@/types/domain';

export const DEFAULT_WORKOUT_SCHEDULE: WorkoutScheduleDay[] = [
  { dayIndex: 0, label: 'Sun', focus: 'Rest & gentle mobility walk', isRestDay: true },
  { dayIndex: 1, label: 'Mon', focus: 'Beginner Run + Core', isRestDay: false },
  { dayIndex: 2, label: 'Tue', focus: 'Equipment-Free Push & Legs', isRestDay: false },
  { dayIndex: 3, label: 'Wed', focus: 'Easy Run or Brisk Walk', isRestDay: false },
  { dayIndex: 4, label: 'Thu', focus: 'Full-Body Bodyweight Circuit', isRestDay: false },
  { dayIndex: 5, label: 'Fri', focus: 'Intervals Run + Stretching', isRestDay: false },
  { dayIndex: 6, label: 'Sat', focus: 'Long Walk or Easy Jog', isRestDay: false },
];

export const DEFAULT_DAILY_ROUTINE: RoutineItem[] = [
  { id: 'rt_1', time: '06:30', title: 'Outdoor run or home workout', category: 'body' },
  { id: 'rt_2', time: '08:00', title: 'IELTS Listening & Speaking drill', category: 'english' },
  { id: 'rt_3', time: '10:00', title: 'MeroPharma deep coding sprint', category: 'coding' },
  { id: 'rt_4', time: '14:00', title: 'Pharmacy outreach & follow-ups', category: 'sales' },
  { id: 'rt_5', time: '21:00', title: 'Screen-time check-in & evening journal', category: 'discipline' },
];

export interface RunningPlanWeek {
  week: number;
  title: string;
  sessions: string;
  goal: string;
}

export const BEGINNER_RUNNING_PLAN: RunningPlanWeek[] = [
  {
    week: 1,
    title: 'Base Walk-Jog Rhythm',
    sessions: '3x/week: 5m brisk walk + 8x (1m easy jog / 2m walk) + 5m walk',
    goal: 'Build joint tolerance without breathlessness.',
  },
  {
    week: 2,
    title: 'Extending Jog Intervals',
    sessions: '3x/week: 5m walk + 6x (2m easy jog / 2m walk) + 5m walk',
    goal: 'Keep conversational pace — slow enough to speak full sentences.',
  },
  {
    week: 3,
    title: 'Steady 3-Minute Blocks',
    sessions: '3x/week: 5m walk + 5x (3m jog / 90s walk) + 5m walk',
    goal: 'Focus on relaxed shoulders and steady nasal/mouth breathing.',
  },
  {
    week: 4,
    title: 'Continuous 10-Minute Milestone',
    sessions: '3x/week: 5m walk + 2x (10m easy jog / 2m walk) + 5m walk',
    goal: 'First sustained aerobic efforts with controlled heart rate.',
  },
  {
    week: 5,
    title: '15–20 Minute Continuous Run',
    sessions: '3x/week: 5m walk + 18–20m steady jog + 5m walk',
    goal: 'Build mental composure through the middle 10 minutes.',
  },
  {
    week: 6,
    title: 'Building to 5K Endurance',
    sessions: '3x/week: Two 22m easy runs + one 28m slow weekend run',
    goal: 'Consistent weekly mileage without overstriding.',
  },
];

export interface BodyweightWorkout {
  id: string;
  name: string;
  durationMinutes: number;
  level: 'Beginner' | 'Standard' | 'Quick Minimum';
  exercises: string[];
}

export const HOME_BODYWEIGHT_WORKOUTS: BodyweightWorkout[] = [
  {
    id: 'bw_minimum',
    name: '5-Minute Minimum Day Reset',
    durationMinutes: 5,
    level: 'Quick Minimum',
    exercises: ['20 Bodyweight Squats', '10 Incline or Floor Push-ups', '30s Forearm Plank', '20 Jumping Jacks'],
  },
  {
    id: 'bw_full',
    name: '30-Min Equipment-Free Full Body',
    durationMinutes: 30,
    level: 'Standard',
    exercises: [
      'Warm-up: 3m Arm Circles & High Knees',
      '4x12 Push-ups (or knee push-ups)',
      '4x15 Bodyweight Squats',
      '3x12 Reverse Lunges (each leg)',
      '3x15 Glute Bridges',
      '3x45s Plank Hold',
      'Cool-down: 3m Hamstring & Hip Stretch',
    ],
  },
  {
    id: 'bw_upper_core',
    name: '20-Min Upper Body & Core',
    durationMinutes: 20,
    level: 'Beginner',
    exercises: [
      '3x10 Standard Push-ups',
      '3x10 Pike Push-ups (shoulders)',
      '3x12 Chair Tricep Dips',
      '3x15 Superman Back Extensions',
      '3x20 Dead Bugs',
      '2x40s Side Plank (each side)',
    ],
  },
  {
    id: 'bw_legs_mobility',
    name: '20-Min Runner Legs & Mobility',
    durationMinutes: 20,
    level: 'Beginner',
    exercises: [
      '3x15 Slow Tempo Squats',
      '3x10 Split Squats (each side)',
      '3x20 Calf Raises on a step',
      '3x12 Single-Leg Glute Bridges',
      '5m Ankle, Hip Flexor & Calf Stretch',
    ],
  },
];

export interface SpeakingPrompt {
  id: string;
  type: 'ielts_part2' | 'ielts_part3' | 'saas_pitch';
  title: string;
  prompt: string;
  targetSeconds: number;
}

export const SPEAKING_CHALLENGES: SpeakingPrompt[] = [
  {
    id: 'sp_saas_1',
    type: 'saas_pitch',
    title: '60-Second MeroPharma Elevator Pitch',
    prompt:
      'Explain MeroPharma to a busy pharmacy owner in Kathmandu in clear, confident English. Cover the daily pain of stock expiry and billing errors, how MeroPharma solves it, and ask for a 10-minute demo.',
    targetSeconds: 60,
  },
  {
    id: 'sp_saas_2',
    type: 'saas_pitch',
    title: 'Handling Price Objections',
    prompt:
      'A pharmacy owner says "Software is too expensive and my staff is used to notebooks." Respond calmly in English, focusing on ROI from preventing expired medicine losses and faster billing.',
    targetSeconds: 90,
  },
  {
    id: 'sp_saas_3',
    type: 'saas_pitch',
    title: 'Walk Through a Feature Clearly',
    prompt:
      'Describe MeroPharma inventory and expiry-alert tracking as if demonstrating on a laptop. Use clear signposting: first, next, as a result.',
    targetSeconds: 120,
  },
  {
    id: 'sp_ielts_1',
    type: 'ielts_part2',
    title: 'IELTS Part 2: A Skill You Built Through Discipline',
    prompt:
      'Describe a difficult skill you learned recently. Say what it was, why you chose it, what obstacles you faced, and how consistent practice changed your confidence.',
    targetSeconds: 120,
  },
  {
    id: 'sp_ielts_2',
    type: 'ielts_part2',
    title: 'IELTS Part 2: Technology That Improved Local Business',
    prompt:
      'Talk about a software tool or technology that helps small businesses work more efficiently. Explain who uses it, what problems it solves, and whether older owners adapt to it easily.',
    targetSeconds: 120,
  },
  {
    id: 'sp_ielts_3',
    type: 'ielts_part3',
    title: 'IELTS Part 3: Focus in the Age of Short-Form Video',
    prompt:
      'Why do many young adults struggle with attention spans today? What responsibilities do individuals versus technology companies have in encouraging healthier digital habits?',
    targetSeconds: 120,
  },
];

export const REELS_REPLACEMENT_ACTIVITIES: {
  id: string;
  title: string;
  duration: string;
  category: 'body' | 'english' | 'coding' | 'sales' | 'discipline';
  action: string;
}[] = [
  {
    id: 'rep_1',
    title: '10 Push-ups & Glass of Water',
    duration: '2 min',
    category: 'body',
    action: 'Break the dopamine loop with immediate physical movement.',
  },
  {
    id: 'rep_2',
    title: 'Record a 60s Speaking Drill',
    duration: '3 min',
    category: 'english',
    action: 'Answer one IELTS or MeroPharma pitch prompt out loud.',
  },
  {
    id: 'rep_3',
    title: 'Fix One Tiny Bug or TODO',
    duration: '10 min',
    category: 'coding',
    action: 'Open MeroPharma and ship one small commit instead of scrolling.',
  },
  {
    id: 'rep_4',
    title: 'Send 1 Pharmacy Follow-Up',
    duration: '5 min',
    category: 'sales',
    action: 'Message or call one warm lead from your Sales pipeline.',
  },
  {
    id: 'rep_5',
    title: 'Step Outside Without Phone',
    duration: '5 min',
    category: 'discipline',
    action: 'Reset visual fatigue and let boredom pass naturally.',
  },
];

export const COMMON_SCROLLING_TRIGGERS = [
  'Boredom between tasks',
  'After finishing a meal',
  'Avoiding hard coding task',
  'Before sleep in bed',
  'Right after waking up',
  'Stress or sales rejection',
  'Waiting in transit / queue',
];
