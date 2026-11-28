/**
 * The home page's words. Each claim is something Kanchi 2.1.0 does; README.md lists the file in
 * the Kanchi repository that backs each one. Names match the app's own: task, worker, rerun,
 * orphaned, workflow, resolved, and Celery's event names.
 */

export const HEADLINE = "See every Celery task. Rerun the failed ones.";

export const INTRO =
  "Kanchi reads the events your Celery workers send and shows every task and worker as it runs. Failed tasks, and tasks lost when a worker stops, wait on the dashboard. Open one, check its arguments and run it again.";

/** A state named on the page gets the app's colour for it. */
export type State = "failed" | "orphaned" | "succeeded" | "plain" | "action";

export interface Event {
  time: string;
  /** Celery's event name, or Kanchi's own "rerun". */
  event: string;
  state: State;
  /** Task name, or the worker for a worker event. */
  subject: string;
  /** The first eight characters of the task ID. */
  id?: string;
  detail?: string;
}

/**
 * The hero: an example of what Kanchi keeps. A task fails and is rerun after review; a worker stops
 * and the task it was running is marked orphaned. Event names are Celery's and Kanchi's
 * (agent/constants.py); "rerun" is the action Kanchi records when you send a task again.
 */
export const EVENTS: Event[] = [
  {
    time: "14:02:11.083",
    event: "task-received",
    state: "plain",
    subject: "billing.invoices.capture_payment",
    id: "3f9a2c1e",
    detail: "celery@worker-payments-01",
  },
  {
    time: "14:02:11.090",
    event: "task-started",
    state: "plain",
    subject: "billing.invoices.capture_payment",
    id: "3f9a2c1e",
  },
  {
    time: "14:02:48.317",
    event: "task-failed",
    state: "failed",
    subject: "billing.invoices.capture_payment",
    id: "3f9a2c1e",
    detail: "GatewayTimeout: processor did not answer",
  },
  {
    time: "14:05:30.552",
    event: "worker-offline",
    state: "orphaned",
    subject: "celery@worker-inventory-03",
  },
  {
    time: "14:05:30.561",
    event: "task-orphaned",
    state: "orphaned",
    subject: "inventory.reserve_stock",
    id: "b71e0d44",
    detail: "its worker went offline",
  },
  {
    time: "14:31:09.904",
    event: "rerun",
    state: "action",
    subject: "billing.invoices.capture_payment",
    id: "9c04e7b2",
    detail: "rerun of 3f9a2c1e, one argument edited in review",
  },
  {
    time: "14:31:46.220",
    event: "task-succeeded",
    state: "succeeded",
    subject: "billing.invoices.capture_payment",
    id: "9c04e7b2",
    detail: "37.2 s",
  },
];

export const EVENTS_CAPTION =
  "An example of what Kanchi keeps: a payment task that failed and ran again after review, and a task lost when its worker stopped.";

export interface Question {
  id: string;
  /** The question someone on call asks. */
  question: string;
  text: string;
  /** Screenshot name in src/assets/shots (without the theme). */
  shot: string;
  alt: string;
  /** The screen's name in the app. */
  caption: string;
}

export const QUESTIONS: Question[] = [
  {
    id: "failing",
    question: "What is failing?",
    text: "Failed tasks, and tasks lost when a worker stops, wait on the dashboard with their worker, runtime and time. Mark a failure resolved when it needs nothing more.",
    shot: "dashboard",
    alt: "The dashboard: workers, three failed tasks from the last three days, and one orphaned task, each with its worker and runtime.",
    caption: "Dashboard",
  },
  {
    id: "task",
    question: "What happened to it?",
    text: "Each task has its own page: arguments, result, traceback, events, and the retries and reruns that came from it. With the kanchi-sdk package, a long task reports its progress and steps.",
    shot: "task",
    alt: "A running task's page: progress at 64%, four steps, and its worker, queue and retries.",
    caption: "Task page",
  },
  {
    id: "rerun",
    question: "Can I run it again safely?",
    text: "Rerun one task or up to 100 at once. Kanchi checks each payload first: you fix values that were cut off, skip tasks that must not run again, and send the rest.",
    shot: "rerun-review",
    alt: "Review rerun inputs: a payment task needs input because one keyword argument was truncated.",
    caption: "Review rerun inputs",
  },
  {
    id: "record",
    question: "Who already dealt with it?",
    text: "Kanchi keeps each action: which tasks were sent as they were, sent after a repair or skipped, and the task each rerun created.",
    shot: "rerun-history",
    alt: "Rerun history: four tasks, two sent, one skipped with a note, and one blocked because its name is unknown.",
    caption: "Rerun history",
  },
  {
    id: "again",
    question: "What if it happens again?",
    text: "A workflow waits for an event, such as a failed or orphaned task, checks its conditions, then posts to Slack or retries the task. A circuit breaker and an hourly limit stop it from repeating itself.",
    shot: "workflow-guardrails",
    alt: "A workflow's circuit breaker: at most three runs in 15 minutes for each task chain.",
    caption: "Workflow editor",
  },
];

/** "Run it": the setup as the terminal session it is. Mirrors the Start page of the docs. */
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
    text: "Set how many days to keep successful tasks, failed tasks and logs. Preview a cleanup before it deletes anything, or let it run on a schedule.",
  },
  {
    term: "Licence",
    text: "Open source under MIT. Kanchi runs on your servers, and your task data stays in your database.",
  },
];
