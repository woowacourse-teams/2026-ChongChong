-- Find reminders by parent for list progress, parent deletion cascades, and reminder locks.
CREATE INDEX idx_assignment_reminders_assignment_id ON assignment_reminders (assignment_id);
CREATE INDEX idx_notice_reminders_notice_id ON notice_reminders (notice_id);
