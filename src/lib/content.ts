/**
 * The home page's words. Each claim is something Kanchi 2.1.0 does; README.md lists the file in
 * the Kanchi repository that backs each one. Names match the app's own: task, worker, rerun,
 * orphaned, workflow, resolved.
 */

export const HEADLINE = "See every Celery task. Rerun the failed ones.";

export const INTRO =
  "Kanchi reads the events your Celery workers send and shows every task and worker as it runs. Failed tasks, and tasks lost when a worker stops, wait on the dashboard. Open one, check its arguments and run it again.";

export interface Step {
  id: string;
  /** A few words for the list beside the steps. */
  nav: string;
  title: string;
  text: string;
  /** Screenshot name in src/assets/shots (without the theme). */
  shot: string;
  alt: string;
}

export const HERO_SHOT = {
  shot: "dashboard",
  alt: "The dashboard: workers, three failed tasks from the last three days, and one orphaned task, each with its worker and runtime.",
};

export const STEPS: Step[] = [
  {
    id: "task",
    nav: "Open the task",
    title: "Open the task, not the logs",
    text: "Each task has its own page: arguments, result, traceback, events, and the retries and reruns that came from it. With the kanchi-sdk package, a long task reports its progress and steps.",
    shot: "task",
    alt: "A running task's page: progress at 64%, four steps, and its worker, queue and retries.",
  },
  {
    id: "rerun",
    nav: "Rerun it",
    title: "Rerun with the inputs in front of you",
    text: "Rerun one task or up to 100 at once. Kanchi checks each payload first: you fix values that were cut off, skip tasks that must not run again, and send the rest.",
    shot: "rerun-review",
    alt: "Review rerun inputs: a payment task needs input because one keyword argument was truncated.",
  },
  {
    id: "record",
    nav: "Keep the record",
    title: "Every rerun is on record",
    text: "Kanchi keeps each action: which tasks were sent as they were, sent after a repair or skipped, and the task each rerun created. Mark a failure resolved when it needs nothing more.",
    shot: "rerun-history",
    alt: "Rerun history: four tasks, two sent, one skipped with a note, and one blocked because its name is unknown.",
  },
  {
    id: "automate",
    nav: "Automate it",
    title: "Repeat failures handle themselves",
    text: "A workflow waits for an event, such as a failed or orphaned task, checks its conditions, then posts to Slack or retries the task. A circuit breaker and an hourly limit stop it from repeating itself.",
    shot: "workflow-guardrails",
    alt: "A workflow's circuit breaker: at most three runs in 15 minutes for each task chain.",
  },
  {
    id: "retention",
    nav: "Keep what matters",
    title: "Keep failures longer than successes",
    text: "Set how many days to keep successful tasks, failed tasks and logs. Preview a cleanup before it deletes anything, or let it run hourly, daily, weekly or monthly.",
    shot: "retention",
    alt: "Data retention: 7 days for successful tasks, 45 for failed ones, 14 for logs, and a daily cleanup at 02:15 UTC.",
  },
];

/** "Runs beside your workers": the whole setup, one line each. */
export const SETUP = {
  title: "Runs beside your workers.",
  text: "Kanchi is one container. It listens to the broker your workers already use and keeps what it sees in its own database.",
  /** Written as HTML for the two code names. */
  rule: "Celery does not send task events by default. Start your workers with <code>-E</code>, or set <code>worker_send_task_events</code>.",
  lines: [
    { code: "celery -A app worker -E", text: "Your workers send task events" },
    {
      code: "CELERY_BROKER_URL=redis://redis:6379/0",
      text: "Kanchi reads the same broker",
    },
    { code: "docker compose up -d", text: "One container, getkanchi/kanchi" },
    { code: "http://localhost:8765/ui", text: "The dashboard" },
  ],
};

export const FACTS: { term: string; text: string }[] = [
  {
    term: "Brokers",
    text: "RabbitMQ or Redis, the one your workers already use. Kanchi sends a task to it only when you or a workflow rerun one.",
  },
  {
    term: "Storage",
    text: "SQLite by default, or PostgreSQL or MySQL. Kanchi runs its own migrations when it starts.",
  },
  {
    term: "Licence",
    text: "Open source under MIT. Kanchi runs on your servers, and your task data stays in your database.",
  },
];

export const CLOSING = "The next failed task will be waiting for you.";
