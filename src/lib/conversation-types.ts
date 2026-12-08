export type ConversationMessage = {
  id: string;
  body: string;
  senderId: string;
  createdAt: string;
  pending?: boolean;
};

export type ConversationDetails = {
  listing: { id: string; title: string };
  otherParticipant: { id: string; name: string };
  currentMemberId: string;
};
