// Landing page copy, taken from content.md (the source of truth). Sections read these arrays as props.
import {
  Repeat, Brain, Building2, Video, Sparkles, MonitorPlay, RefreshCw, BookOpen, ListOrdered, Highlighter,
  ShieldAlert, GraduationCap, UserRound, Package, Printer, Flame,
} from 'lucide-react';

export const DEMO_HREF = './demo/';

export const nav = {
  links: [
    { href: '#how', label: 'How it works' },
    { href: '#who', label: "Who it's for" },
    { href: '#pilot', label: 'Pilot' },
  ],
  cta: { href: DEMO_HREF, label: 'Try the demo' },
};

export const hero = {
  name: 'BenchMate',
  tagline: 'Turning hands-on demonstrations into scalable, interactive training.',
  primary: { href: DEMO_HREF, label: 'Try the demo' },
  secondary: { href: '#how', label: 'How it works' },
  image: {
    src: './landing/frame-solder.jpg', width: 920, height: 517,
    alt: 'A soldering demonstration in BenchMate: hand tracking over the iron and wire, with the caption "Step 5 of 14: Hold wire at a 90-degree angle".',
  },
  tags: ['Chapters', 'Steps', 'Annotations', 'Safety'],
};

export const problem = {
  eyebrow: 'The problem',
  title: 'Training people to operate technical equipment is time-consuming and hard to scale.',
  lead: 'Think 3D printers, laser cutters and soldering tools.',
  items: [
    { icon: Repeat, label: 'For instructors', text: 'Repeated demonstrations consume valuable time and create training bottlenecks.' },
    { icon: Brain, label: 'For learners', text: 'One-time demonstrations are hard to remember, especially on unfamiliar equipment.' },
    { icon: Building2, label: 'For facilities', text: 'Training quality varies between instructors and sessions, and videos and manuals lack step-by-step guidance.' },
  ],
};

export const solution = {
  eyebrow: 'Our solution',
  title: 'Instructor-led demonstrations become structured, interactive video courses.',
  lead: 'Learners follow them independently.',
  motto: [
    { icon: Video, verb: 'Record', rest: 'once.' },
    { icon: Sparkles, verb: 'Enhance', rest: 'automatically.' },
    { icon: MonitorPlay, verb: 'Learn', rest: 'anytime.' },
  ],
};

export const steps = [
  {
    icon: Video,
    title: 'Capture a demonstration',
    text: 'An instructor records a real training session: operating the equipment and completing a technical task.',
  },
  {
    icon: Sparkles,
    title: 'Generate an enhanced training video',
    text: 'BenchMate uses AI to analyze the recording and organize it into:',
    outputs: [
      { icon: BookOpen, label: 'Chapters', text: 'Logical sections of the session' },
      { icon: ListOrdered, label: 'Step-by-step instructions', text: 'Actions labeled along the timeline' },
      { icon: Highlighter, label: 'Visual annotations', text: 'Highlights on important operations' },
      { icon: ShieldAlert, label: 'Safety reminders', text: 'Warnings tied to the relevant steps' },
    ],
    image: {
      src: './landing/sop-frame.jpg', width: 1120, height: 629,
      alt: 'An enhanced Bambu Lab X1 video frame: hand tracking, a "nozzle tip" label, a requirement note and the step caption "Check alignment of nozzle tip".',
    },
  },
  {
    icon: MonitorPlay,
    title: 'Deliver an interactive learning experience',
    text: 'Learners open a guided course where they can:',
    abilities: [
      'Jump straight to any step',
      'Replay demonstrations and annotations',
      'Follow at their own pace',
      'Revisit procedures while practicing',
    ],
    image: {
      src: './landing/guide-web.jpg', width: 920, height: 370,
      alt: 'The BenchMate learner guide on step 6 of 14, "Solder the adjacent pin", with tools needed, a caution note and a clickable list of all 14 steps.',
    },
  },
  {
    icon: RefreshCw,
    title: 'Reuse and improve training',
    text: 'Instructors reuse training content across cohorts instead of repeating the same demonstrations.',
  },
];

export const audiences = {
  eyebrow: "Who it's for",
  title: 'Who benefits?',
  items: [
    { icon: GraduationCap, label: 'Instructors', text: 'Less repetitive teaching and preparation' },
    { icon: UserRound, label: 'Learners', text: 'Self-paced, structured, repeatable learning' },
    { icon: Building2, label: 'Facility managers', text: 'More consistent, scalable training delivery' },
    { icon: Package, label: 'Equipment providers', text: 'Potential to distribute reusable training alongside equipment' },
  ],
};

export const pilot = {
  eyebrow: 'Initial use case & validation',
  title: 'Piloting at Cornell Tech MakerLAB.',
  place: 'Cornell Tech MakerLAB',
  image: {
    src: './landing/learner-benchmate.jpg', width: 640, height: 480,
    alt: 'A learner at a soldering bench following a BenchMate guide on a laptop.',
  },
  tasks: [
    { icon: Printer, label: 'Bambu Lab X1C 3D printing' },
    { icon: Flame, label: 'Soldering' },
  ],
  compare: {
    intro: 'Same training recording, two versions:',
    sides: [
      { label: 'Human-edited video', text: 'Manually structured and annotated by a person.' },
      { label: 'BenchMate-edited video', text: 'Structured and annotated using the product.', highlight: true },
    ],
  },
  measures: [
    'Chapter and step identification accuracy',
    'Instructional errors',
    'Learning time',
    'Instructor preparation time',
    'Learner satisfaction',
  ],
};

export const vision = {
  eyebrow: 'Long-term vision',
  title: 'From university makerspaces to technical workforce development.',
  path: [
    'University makerspaces',
    'Industrial equipment training',
    'Manufacturing',
    'Robotics',
    'Technical workforce development',
  ],
  goal: {
    before: "BenchMate's goal is to make expert hands-on knowledge ",
    highlight: 'reusable, accessible, and scalable',
    after: ', without requiring an expert to teach every session.',
  },
};

export const finalCta = {
  title: 'See a demonstration become a course.',
  primary: { href: DEMO_HREF, label: 'Try the demo' },
};
