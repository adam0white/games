-- When the lab last emailed this tester that a message is waiting on the notes page. One email covers a burst of
-- messages: the next one goes out only after the tester has opened the page again, or about a day later.
ALTER TABLE testers ADD COLUMN notified_at INTEGER;
