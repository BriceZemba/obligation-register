// Values the register accepts for an obligation, shared by the extraction, the review table and the tests.
export const ACTIONS = ['limit', 'notify', 'submit', 'publish', 'retain', 'implement', 'monitor', 'prepare', 'comply_external', 'other'];
export const TIMINGS = ['ongoing', 'before_commencement', 'after_event', 'before_event', 'periodic', 'on_request'];
export const RECIPIENTS = ['department', 'minister', 'website', 'none'];

export const ACTION_LABEL = {
  limit: 'limit: a limit or a prohibition to keep',
  notify: 'notify: tell someone that something happened',
  submit: 'submit: send a document for review or approval',
  publish: 'publish: put a document on the website',
  retain: 'retain: keep records',
  implement: 'implement: carry out a plan or measure',
  monitor: 'monitor: measure, survey or audit',
  prepare: 'prepare: write a plan or report',
  comply_external: 'comply_external: comply with another law or approval',
  other: 'other',
};

export const RECIPIENT_LABEL = {
  department: 'department',
  minister: 'minister',
  website: 'website (published)',
  none: 'nobody (no recipient)',
};

export const ACTION_CHOICES = ACTIONS.map((value) => ({ value, label: ACTION_LABEL[value] }));
export const RECIPIENT_CHOICES = RECIPIENTS.map((value) => ({ value, label: RECIPIENT_LABEL[value] }));
