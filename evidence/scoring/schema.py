"""Shared obligation schema for gold labels, extraction output and scoring."""

# What the approval holder must do.
ACTIONS = [
    "limit",            # must not exceed / must not do (clearing cap, extraction cap, no adverse effect)
    "notify",           # tell the department/Minister something
    "submit",           # send a document/plan/data to the department
    "publish",          # put something on the website
    "retain",           # keep records or published documents for a period
    "implement",        # carry out a plan, program, measures or Minister's directions
    "monitor",          # establish/run monitoring, audits
    "prepare",          # prepare a plan/report or include required content in one
    "comply_external",  # comply with conditions of another instrument (e.g. State consent)
    "other",
]

# When it is due.
TIMINGS = [
    "ongoing",               # applies at all times
    "before_commencement",   # before the Action (or a stage) starts
    "after_event",           # within a period after a trigger event
    "before_event",          # a period before an event (e.g. 60 days before expiry)
    "periodic",              # every year/quarter/etc.
    "on_request",            # when the department asks
]

# Who receives it.
RECIPIENTS = ["department", "minister", "website", "none"]

FIELDS = ["ref", "sub", "action", "timing", "period", "trigger_event", "recipient", "conditional", "summary"]
