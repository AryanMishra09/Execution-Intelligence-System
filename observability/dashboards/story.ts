/** The words of the demonstration page. The steps of Scenarios A to E are those of the brief, in the same order. */
export type StoredEvent = { type: string; meeting_id: string | null; actor: string; evidence: string | null; new_state: string | null; error: string | null; status: string; occurred_at: Date; mode: string; source_system: string; model: string | null; prompt_version: string | null; skill_version: string | null; task_id: string | null; seq: string };
export const STAGES = ['Observe', 'Contextualise', 'Evaluate', 'Decide', 'Orchestrate', 'Act', 'Verify', 'Learn'] as const;
export type Stage = (typeof STAGES)[number];
type Match = (e: StoredEvent) => boolean;
const on = (type: string, meeting?: string, also: Match = () => true): Match => (e) => e.type === type && (!meeting || e.meeting_id === meeting) && also(e);

export const STORY: Record<string, { title: string; proves: string; steps: [string, Match][] }> = {
  a: { title: 'Stand-up to finished task', proves: 'One conversation becomes a decision, a document change, a task and an accepted result.', steps: [
    ['Four people attend a stand-up', on('meeting_completed', 'MTG-001')], ['The system reads the transcript', on('report_generated', 'MTG-001')], ['It finds a technical dependency', on('intelligence_extracted', 'MTG-001')],
    ['It sees that a separate discussion is needed', on('follow_up_identified')], ['It names the architect for it', on('follow_up_identified')], ['It checks the calendars', on('availability_checked')], ['It books the meeting after everyone accepted', on('meeting_scheduled')],
    ['The meeting takes place', on('meeting_completed', 'MTG-002')], ['Its transcript becomes an English report', on('report_generated', 'MTG-002')], ['The technical decision is extracted', on('intelligence_extracted', 'MTG-002')],
    ['A requirements document is found to be outdated', on('document_change_proposed')], ['The correction is proposed as a pull request', on('document_change_proposed')], ['The task is created', on('task_created')], ['It gets an owner and a date', on('task_assigned')], ['It appears in the task platform', on('task_assigned')],
    ['The work is followed', on('progress_reported')], ['The result is submitted', on('deliverable_submitted')], ['A reviewer checks it', on('task_accepted')], ['The task is closed', on('task_closed')], ['The complete trace is kept', on('task_closed')]] },
  b: { title: 'A missing answer is noticed', proves: 'Silence is found in the minute it becomes late, and the cause is recorded.', steps: [
    ['A task is assigned to a developer', on('task_assigned')], ['The developer does not answer', on('threshold_exceeded')], ['The system notices it', on('threshold_exceeded')], ['It sends one reminder with the context', on('reminder_sent')], ['The developer reports a blocker', on('dependency_raised')],
    ['The system finds who can resolve it', on('dependency_raised')], ['The people concerned are told', on('dependency_owner_notified')], ['The blocker is resolved', on('dependency_resolved')], ['The work continues', on('work_resumed')], ['The delay is measured and reported', on('work_resumed')]] },
  c: { title: 'A decision corrects a document', proves: 'Approved knowledge changes only when a person approves and merges the exact text.', steps: [
    ['A technical discussion takes place', on('meeting_completed')], ['The report contains a new decision', on('report_generated')], ['The documents are searched', on('document_change_proposed')], ['An outdated requirements document is found', on('document_change_proposed')], ['The exact sections are named', on('document_change_proposed')],
    ['A new version is proposed', on('document_change_proposed')], ['The document owner reviews it', on('document_change_reviewed')], ['A person merges it', on('document_change_merged')], ['Task and meeting records are updated', on('task_record_updated', undefined, (e) => e.actor === 'Project Management')]] },
  d: { title: 'Feedback becomes a tested change', proves: 'A complaint is checked, a pattern leads to a proposal, and nothing is released without a test and a person.', steps: [
    ['A user says that a report misses something', on('feedback_received')], ['The system asks what exactly', on('feedback_received')], ['The user gives an example', on('feedback_checked')], ['The prompt and skill version of that report are found', on('feedback_checked')],
    ['A second case makes it a pattern', on('improvement_logged', undefined, (e) => (e.evidence ?? '').includes('Recurring'))], ['An improvement is proposed', on('improvement_logged', undefined, (e) => (e.evidence ?? '').includes('Recurring'))], ['The prompt is revised by a person', on('revision_received')], ['Old and new version run on the same test set', on('improvement_tested')],
    ['A person approves the new version', on('improvement_decided', undefined, (e) => (e.evidence ?? '').startsWith('Released'))], ['Its effect is watched after the release', on('release_measured')]] },
  e: { title: 'A failure and its recovery', proves: 'A missing transcript is noticed, fetched again and never creates a task twice.', steps: [
    ['A meeting ends, and no transcript arrives', on('meeting_completed')], ['The processing cannot continue', on('expected_event_missing')], ['The system notices the missing event', on('expected_event_missing')], ['It names the service that failed', on('expected_event_missing')], ['It tries again', on('retry_started')], ['The failure is recorded', on('expected_event_missing')],
    ['A second delivery creates no second task', on('duplicate_ignored')], ['The recovery is verified', on('recovery_verified')], ['The normal work continues', on('working_document_saved')], ['The incident goes to the improvement list', on('improvement_logged')]] },
  f: { title: 'Live meeting, handoff and rework', proves: 'The assistant helps during a meeting, and work can change hands, move its date and fail a review.', steps: [
    ['The organiser switches the assistant on', on('meeting_started')], ['It recognises the kind of meeting', on('meeting_classified')], ['For each signal it decides: speak, write privately, wait or stay silent', on('moderation_decided')], ['The confirmed action becomes a task', on('task_assigned')], ['"Will finish soon" gets a question', on('update_requested')], ['A specific update is accepted', on('progress_reported')],
    ['A complete handoff is offered', on('handoff_initiated')], ['The receiver accepts and becomes the owner', on('handoff_accepted')], ['A new date needs the approval of the lead', on('task_changed')], ['The review finds a mistake', on('validation_failed')], ['The corrected work is accepted', on('task_accepted')], ['The task that waited is released', on('task_closed')]] },
};

/** For each event: the stage of the lifecycle, what happened in plain words, and the rule behind it. */
export const EXPLAIN: Record<string, [Stage, string, string]> = {
  meeting_started: ['Observe', 'The assistant listens to the meeting', 'It listens only because the organiser asked for it and everyone agreed to the recording.'],
  meeting_classified: ['Contextualise', 'The kind of meeting is recognised', 'A stand-up needs other help than an incident. The kind decides which rules apply.'],
  moderation_decided: ['Decide', 'The assistant decides whether to speak', 'The model only reports a signal. A fixed table in the code decides what happens with it.'],
  meeting_completed: ['Observe', 'A meeting has ended', 'From now on the system expects a transcript within 15 minutes.'],
  transcript_received: ['Observe', 'The transcript has arrived', 'Consent is checked and credentials are removed before anything is stored.'],
  transcript_processing_started: ['Contextualise', 'The model reads the transcript', 'It gets the transcript, the team list and the document list, and nothing else.'],
  report_generated: ['Evaluate', 'The report is ready', 'The code checked every quote: it must exist at that time and come from that speaker.'],
  intelligence_extracted: ['Contextualise', 'Decisions, actions and questions are extracted', 'All of it is only proposed. A summary is not a decision.'],
  working_document_saved: ['Act', 'A working document is saved in Drive', 'It is marked as proposed. Approved documents live in GitHub.'],
  follow_up_identified: ['Evaluate', 'A follow-up meeting is needed', 'The meeting itself asked for it. Two people with a ten-minute question are asked to write a message instead.'],
  availability_checked: ['Contextualise', 'The calendars are checked', 'The first time that is free for everyone, after they had time to answer.'],
  meeting_proposed: ['Orchestrate', 'A time is proposed to each person', 'No answer is not a yes. Without all answers, nothing is booked.'],
  proposal_answered: ['Decide', 'A person answered the proposal', 'Each required person answers for themselves.'],
  meeting_scheduled: ['Act', 'The meeting is booked', 'Everyone accepted, and the calendars were checked once more just before.'],
  meeting_cancelled: ['Act', 'A meeting was cancelled', 'The organiser may cancel it, and each participant may ask for another time. Everybody is told.'],
  extraction_confirmed: ['Decide', 'The Technical Lead confirmed the items', 'Until this moment, every task was only a draft.'],
  action_queued_for_approval: ['Decide', 'The agent waits for a person', 'This action commits somebody or changes approved knowledge, so an agent may not do it alone.'],
  approval_recorded: ['Decide', 'A person decided', 'The approval counts for this one action on this one thing, and only once.'],
  task_created: ['Act', 'A draft task exists', 'Its key is made from the meeting and the action, so the same action never gets two tasks.'],
  task_assigned: ['Act', 'The task has an owner', 'All mandatory fields are filled, and the owner is not the reviewer. The clock for the answer starts now.'],
  task_acknowledged: ['Observe', 'The owner accepted the task', 'Being assigned is not the same as having agreed.'],
  work_started: ['Observe', 'The work has started', 'The status comes from what the owner wrote.'],
  progress_reported: ['Evaluate', 'A useful update arrived', 'It names a result, what is left or a date, so nobody has to ask again.'],
  update_requested: ['Evaluate', 'The update said nothing new', '"Almost done" is not progress. The system asks what is finished and what is left.'],
  deliverable_submitted: ['Observe', 'The work was submitted', 'Submitted is not finished. The reviewer has to accept it.'],
  validation_initiated: ['Verify', 'The reviewer is asked to check the work', 'The reviewer gets the acceptance criteria and the work, and has a time limit too.'],
  validation_failed: ['Verify', 'The review found a problem', 'The task goes back to the owner with the reason. It is the same task, not a new one.'],
  task_accepted: ['Verify', 'The reviewer accepted the work', 'Only the named reviewer can do this.'],
  task_closed: ['Verify', 'The task is closed', 'Work, review and result are linked. Tasks that waited for it are released.'],
  document_change_proposed: ['Act', 'A document change is proposed on GitHub', 'The decision contradicts the document. Each edit names the decision behind it, and the approved text stays untouched.'],
  document_change_reviewed: ['Decide', 'The document owner reviewed the text', 'The approval counts for exactly this text. If one word changes, the owner is asked again.'],
  document_change_merged: ['Decide', 'A person merged the change', 'The system has no merge function. It only notices that a person did it.'],
  document_change_rejected: ['Decide', 'The change was not accepted', 'The document stays as it was.'],
  knowledge_approved: ['Learn', 'The decision is approved knowledge', 'Proposed, reviewed, approved: the last step needs a merge by a person.'],
  task_record_updated: ['Act', 'The task now names the new document', 'The owner should not work with the old text.'],
  threshold_exceeded: ['Evaluate', 'An answer is late', 'The limit depends on the priority and counts working time only.'],
  reminder_sent: ['Act', 'One reminder is sent', 'It names the task, the date and the meeting. After it comes the next level, not a second reminder.'],
  escalation_sent: ['Act', 'The next person is told', 'The reminder brought no answer, so the lead can help.'],
  dependency_raised: ['Contextualise', 'Something blocks the work', 'From now on the delay belongs to the blocker, not to the owner of the task.'],
  dependency_owner_notified: ['Act', 'The person who can help is told', 'The lead hears about it as well.'],
  dependency_scheduled: ['Decide', 'There is a date for the blocker', 'Until that date, waiting is expected. After it, the person is asked again.'],
  question_asked: ['Orchestrate', 'The owner asked a question', 'The lead gets it with the name of the owner. Until there is an answer, the owner is not reminded.'],
  question_answered: ['Observe', 'A question was answered', 'The answer goes to the person who asked and stays in the record.'],
  transcript_not_kept: ['Evaluate', 'A private transcript was not kept', 'A one-to-one belongs to two people. Nothing was read or stored.'],
  dependency_resolved: ['Observe', 'The blocker is gone', 'The waiting time is now known and measured.'],
  work_resumed: ['Orchestrate', 'The work continues', 'The task goes back to the state it had before.'],
  handoff_initiated: ['Orchestrate', 'The task is offered to another person', 'All eight parts of the handoff are there. Without them, it would not have been sent.'],
  handoff_accepted: ['Decide', 'The receiver took over', 'Until this moment, the sender was still the owner.'],
  handoff_rejected: ['Decide', 'The receiver said what is missing', 'The sender stays the owner.'],
  task_change_requested: ['Decide', 'Somebody asks for a change of the task', 'A date or an owner needs the Technical Lead, a scope needs the Product Manager.'],
  task_changed: ['Act', 'The task was changed', 'People who rely on the old commitment are told.'],
  status_synchronised: ['Orchestrate', 'A change from the task platform was taken over', 'The platform owns this information. The system only keeps a copy.'],
  anomaly_found: ['Evaluate', 'The regular check found a problem', 'It is reported once, and again only if it went away and came back.'],
  expected_event_missing: ['Evaluate', 'Something that should have happened did not', 'The system knows what comes next, so it can notice when nothing comes.'],
  retry_started: ['Orchestrate', 'The step is tried again', 'At most three times. After that a person is told.'],
  recovery_verified: ['Verify', 'The recovery is checked', 'Not only "no error", but the expected result exists.'],
  duplicate_ignored: ['Orchestrate', 'The same delivery came twice', 'The content was recognised. The stored result is used, and no task is added.'],
  step_failed: ['Evaluate', 'A step failed', 'The error is recorded, and the step is tried again or a person is told.'],
  improvement_logged: ['Learn', 'An improvement is written down', 'One case is watched. Two cases in different meetings are a pattern.'],
  feedback_received: ['Learn', 'A user gave feedback', 'The system asks for the exact line, because a feeling cannot be tested.'],
  feedback_checked: ['Evaluate', 'The complaint is checked against the stored report', 'The version of the prompt and the skill comes from the record of that report.'],
  revision_received: ['Learn', 'A person wrote a new version of the prompt', 'The system does not rewrite its own instructions.'],
  improvement_tested: ['Verify', 'Old and new version ran on the same meetings', 'The five checks were written before the test, so nobody can explain a bad result away.'],
  improvement_decided: ['Decide', 'The Product Manager decided about the version', 'A failed check can be accepted, but only openly and with a reason.'],
  release_measured: ['Learn', 'The effect of the release is measured', 'With fewer than five reports, the system says that it does not know yet.'],
};
/** The explanation of one event. The answer of a person to a request also changes the task record, and needs its own words. */
export const explain = (e: StoredEvent): [Stage, string, string] =>
  e.type === 'status_synchronised' && e.evidence?.startsWith('Not taken over') ? ['Verify', 'A change in the task platform was set back', 'Work counts as submitted or accepted only with the work itself and the answer of the reviewer.'] :
  e.type === 'task_record_updated' && e.actor !== 'Project Management' ? ['Act', 'An answer is now part of the task', 'The next person finds it where the work is.'] : EXPLAIN[e.type]!;

/** What the next step is, before it happens. */
export const JOBS: Record<string, string> = {
  fetch_transcript: 'Look whether the transcript is there', process_transcript: 'Read the transcript, write the report and draft the tasks', save_working_document: 'Save the report in Drive', save_revision: 'Save the checked version of the report', read_reply: 'Read what the person wrote',
  close_if_complete: 'Look whether an accepted task can close now',
  propose_document: 'Compare the document with the decision and propose a change', assign_task: 'Check the fields of the task and assign it', book_meeting: 'Everyone accepted. Check the calendars again and book', proposal_deadline: 'The time to answer the proposal is over',
  check_acknowledgement: 'The time to accept the task is over. Did the owner answer?', check_due_date: 'The due date is reached. Is the work there?', check_dependency: 'The time to resolve the blocker is over', check_handoff: 'The time to accept the handoff is over', check_validation: 'The time for the review is over',
  check_merge: 'Ask GitHub whether a person merged the change', save_change_record: 'Save a record of the change', update_task_document: 'Tell the task about the new document', test_revision: 'Test the new version on all prepared meetings', measure_release: 'Look whether the new version helped',
  escalate_further: 'It is still open. Tell the next level', cancel_meeting: 'Take the meeting out of the calendar and tell everybody',
  listen: 'Listen to the next minute of the meeting', watch: 'Regular check of all open work', propose_retention: 'Look for old transcripts',
};
const INPUTS: Record<string, string> = {
  meeting_started: 'switches the assistant on', extraction_confirmed: 'confirms the extracted items', task_acknowledged: 'accepts the task', deliverable_submitted: 'submits the work', validation_result: 'gives the result of the review', handoff_started: 'offers a handoff', handoff_answered: 'answers the handoff',
  change_requested: 'asks for a change of the task', change_answered: 'decides about the change', document_reviewed: 'reviews the document change', pull_request_merged: 'merges the pull request on GitHub', feedback_given: 'gives feedback', feedback_answered: 'gives an example', revision_ready: 'hands in a new prompt version', improvement_decided: 'decides about the new version', proposal_response: 'answers the meeting proposal', chat_reply: 'writes a message', meeting_cancelled: 'cancels or moves a meeting', milestone_reached: 'reports a milestone', request_answered: 'answers a request', message_answered: 'answers a message', meeting_requested: 'asks for a meeting', dependency_scheduled: 'gives a date for the blocker', escalation_answered: 'decides whether others may be told', deletion_answered: 'decides about old data', release_reversed: 'takes a prompt version back',
};
export const jobWords = (type: string) => JOBS[type] ?? type.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());
export const inputWords = (kind: string, name?: string) => (name ? `${name} ${INPUTS[kind] ?? kind.replaceAll('_', ' ')}` : { meeting_completed: 'A meeting ends', transcript_available: 'A meeting has ended, and its transcript is ready', transcript_delivered: 'The transcript is delivered once more' }[kind] ?? kind.replaceAll('_', ' '));
