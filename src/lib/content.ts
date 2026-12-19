/**
 * The home page's words. Each claim is something Kanchi 3.0 does; README.md lists the file in the
 * Kanchi repository that backs each one. Names match the app's own: task, worker, rerun,
 * orphaned, workflow, resolved. Every section ends in something the reader can do next.
 */

export const HEADLINE = "See every Celery task. Rerun the failed ones.";

export const INTRO =
  "Kanchi reads the events your Celery workers send and shows every task and worker as it runs. Failed tasks, and tasks lost when a worker stops, wait on the dashboard. Open one, check its arguments and run it again.";

export interface Action {
  label: string;
  href: string;
}

export interface Question {
  id: string;
  /** The question someone on call asks. */
  question: string;
  text: string;
  /** Picture name in src/assets/shots (without the theme). */
  shot: string;
  /** The picture is wider than the column beside the question: it goes under it instead. */
  wide?: boolean;
  alt: string;
  /** The next thing to do: the page of the docs that answers it in full. */
  action: Action;
}

export const QUESTIONS: Question[] = [
  {
    id: "failing",
    question: "What is failing?",
    text: "The dashboard lists failed tasks, and tasks lost when a worker stops, by task: the error, how many, and whether that is more than usual. Mark a failure resolved when it needs nothing more.",
    shot: "failing",
    alt: "The Dashboard during an incident: charge_subscription is failing with GatewayTimeout, 102 failures since 08:10, its failure bars red above the usual range; below, a push_order_updates run lost when its worker went offline, and two tasks failing as usual.",
    action: {
      label: "How a task becomes orphaned",
      href: "/docs/workers-and-orphans/#how-a-task-becomes-orphaned",
    },
  },
  {
    id: "task",
    question: "What happened to it?",
    text: "A run opens beside the task list with its error, traceback, arguments, attempts and timeline, what it returned, and the reruns that came from it. Each run also has a page of its own. With the kanchi-sdk package, a long task reports its progress and steps.",
    shot: "task",
    wide: true,
    alt: "The task list with a failed charge_subscription open beside it: GatewayTimeout after 10.0 s, one of 102 failures since 08:10, its arguments (an account, 4900 and timeout 10) and its three attempts of about 10 s each.",
    action: {
      label: "What a run shows",
      href: "/docs/find-a-task/#the-run",
    },
  },
  {
    id: "rerun",
    question: "Can I run it again safely?",
    text: "Rerun one task or up to 100 at once. When Celery cut off the arguments of a task, fill in the missing part on its own run. A bulk rerun leaves such tasks out and says how many.",
    shot: "rerun",
    alt: "The failures of charge_subscription, newest first, six selected: 2 have cut-off arguments and are left out of a rerun, so the bar offers Resolve 6 and Rerun 4.",
    action: {
      label: "Arguments Kanchi cannot send as they are",
      href: "/docs/fix-a-failed-task/#arguments-that-kanchi-cannot-send-as-they-are",
    },
  },
  {
    id: "record",
    question: "Who already dealt with it?",
    text: "Each run says who reran it, when, with which changed values, and whether the rerun worked. Open the rerun from that line. A resolved failure says who resolved it.",
    shot: "record",
    alt: "A failed charge_subscription run: under Rerun, Edit and rerun and Resolve, a line saying it was rerun at 08:50:10 by you with 1 changed value and the rerun worked; below, its arguments with timeout 10.",
    action: {
      label: "Rerun a task",
      href: "/docs/fix-a-failed-task/#rerun-a-task",
    },
  },
  {
    id: "again",
    question: "What if it happens again?",
    text: "A workflow waits for an event, such as a failed or orphaned task, checks its conditions, then posts to Slack or retries the task. A circuit breaker and an hourly limit stop it from repeating itself.",
    shot: "workflows",
    alt: "Four workflows: failed charge_subscription runs to Slack #payments, retry rate-limited syncs after 30 s, offline workers to Slack #ops, and a nightly export check to Slack #data that is switched off, each with its recent runs and the time of its last.",
    action: { label: "Make a workflow", href: "/docs/automate/" },
  },
];

/** "Run it": the setup as the shell session it is. Mirrors the Start page of the docs. */
export const SETUP = {
  title: "Run it next to your workers.",
  text: "Kanchi is one container. It listens to the broker your workers already use and keeps what it sees in its own database.",
  session: [
    {
      note: "Celery sends no task events by default. Turn them on.",
      command: "celery -A proj worker -E",
    },
    {
      note: "Point Kanchi at the broker your workers use.",
      command:
        'echo "CELERY_BROKER_URL=redis://host.docker.internal:6379/0" > .env',
    },
    {
      note: "compose.yaml is on the Start page of the docs.",
      command: "docker compose up -d",
    },
    { note: "Then open http://localhost:8765/ui" },
  ] as { note: string; command?: string }[],
  action: { label: "Read the Start page", href: "/docs/" } as Action,
};

/** What it runs on and what it keeps, one row each. */
export const SPECS: { term: string; text: string }[] = [
  {
    term: "Broker",
    text: "RabbitMQ or Redis, the one your workers already use. Kanchi sends a task to it only when you or a workflow rerun one.",
  },
  {
    term: "Storage",
    text: "SQLite by default, or PostgreSQL or MySQL. Kanchi runs its own migrations when it starts.",
  },
  {
    term: "Retention",
    text: "Set how many days to keep successful runs, failed runs, and worker events and workflow runs. Preview a cleanup before it deletes anything, or let it run on a schedule.",
  },
  {
    term: "Licence",
    text: "Open source under MIT. Kanchi runs on your servers, and your task data stays in your database.",
  },
];

export const SPECS_ACTION: Action = {
  label: "All settings",
  href: "/docs/configuration/",
};
