# Reviews & Moderation Module

Implements post-completion rating & review submission (strictly verified against owned `COMPLETED` bookings, max one review per booking) and Admin moderation (`APPROVE`, `REJECT`, `HIDE`, `DISMISS_REPORT`) with transactional recalculation of `TrainerProfile.averageRating` and `reviewCount`.
