# Centralized Bookings Module (`modules/bookings`)

Implements the 11-state centralized booking workflow (`APPLICANT -> ADMIN -> TRAINER -> ADMIN -> APPLICANT`) with sequential `MT-YYYY-NNNNN` tracking numbers, immutable audit history (`booking_status_history`), transactional schedule-conflict & batch-capacity prevention, replacement trainer flows, and seat recovery on cancellation.
