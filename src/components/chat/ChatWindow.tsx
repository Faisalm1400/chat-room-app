import type { User } from "@/types/auth";
import type { Conversation } from "@/types/conversation";

import { ChatConversation } from "./ChatConversation";

interface ChatWindowProps {
  conversation: Conversation;
  user: User;
  onBack?: () => void;
}

export function ChatWindow({
  conversation,
  user,
  onBack,
}: ChatWindowProps) {
  const otherMember =
    conversation.type === "DIRECT"
      ? conversation.members?.find((member) => member.userId !== user.id)
      : undefined;

  const conversationName =
    conversation.name ??
    otherMember?.user?.profile?.displayName ??
    otherMember?.user?.username ??
    "Chat";

  const avatarUrl =
    conversation.avatarUrl ?? otherMember?.user?.profile?.avatarUrl ?? null;

  return (
    <ChatConversation
      key={conversation.id}
      conversationId={conversation.id}
      conversationName={conversationName}
      conversationType={conversation.type}
      avatarUrl={avatarUrl}
      receiverId={otherMember?.userId ?? ""}
      user={user}
      onBack={onBack}
    />
  );
}
