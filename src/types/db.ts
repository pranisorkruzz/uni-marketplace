export const COLLEGE_STATUSES = ["PENDING", "ACTIVE", "REJECTED", "SUSPENDED"] as const;
export type CollegeStatus = (typeof COLLEGE_STATUSES)[number];

export const USER_ROLES = ["PLATFORM_ADMIN", "COLLEGE_ADMIN", "MEMBER"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ["PENDING", "ACTIVE", "REJECTED", "SUSPENDED", "REMOVED"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const LISTING_CONDITIONS = ["NEW", "LIKE_NEW", "GOOD", "FAIR"] as const;
export type ListingCondition = (typeof LISTING_CONDITIONS)[number];

export const LISTING_STATUSES = ["PENDING", "AVAILABLE", "RESERVED", "SOLD", "REJECTED", "SUSPENDED", "REMOVED"] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const CONVERSATION_SAFETY_STATUSES = ["NONE", "FLAGGED", "REPORTED", "DISMISSED"] as const;
export type ConversationSafetyStatus = (typeof CONVERSATION_SAFETY_STATUSES)[number];

export const MESSAGE_SAFETY_CATEGORIES = [
  "OFF_PLATFORM_CONTACT",
  "ABUSIVE_LANGUAGE",
  "OFF_CAMPUS_MEETUP",
  "SCAM_UNSAFE_REQUEST",
  "USER_REPORTED",
] as const;
export type MessageSafetyCategory = (typeof MESSAGE_SAFETY_CATEGORIES)[number];
