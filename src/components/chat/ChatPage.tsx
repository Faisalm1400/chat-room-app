import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, useRouter } from "expo-router";
import { Home, LogOut, User as UserIcon, Users } from "lucide-react-native";

import { ChatWindow } from "./ChatWindow";
import { ConversationSidebar } from "./ConversationSidebar";
import { EmptyChat } from "./EmptyChat";
import { FriendsPanel } from "./FriendsPanel";
import { NavigationSidebar, type ChatNavTab } from "./NavigationSidebar";
import { ProfilePanel } from "./ProfilePanel";

import { useAuth } from "@/providers/AuthProvider";
import { createDirectConversation } from "@/lib/conversations-api";
import type { Conversation } from "@/types/conversation";

export function ChatPage() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 768;

  const [activeTab, setActiveTab] = useState<ChatNavTab>("home");
  const [selectedConversation, setSelectedConversation] =
    useState<Conversation | null>(null);

  const { user, loading: authLoading, logout } = useAuth();

  /**
   * Logout
   */
  const handleLogout = async () => {
    try {
      await logout();
      router.replace("/login");
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  /**
   * Create direct conversation
   */
  const handleCreateConversation = async (
    userId: string,
    addConversation?: (conversation: Conversation) => void,
  ) => {
    try {
      const conversation = await createDirectConversation(userId);
      addConversation?.(conversation);
      setSelectedConversation(conversation);
      setActiveTab("home");
    } catch (error) {
      console.error("Failed to create conversation:", error);
      throw error;
    }
  };

  /**
   * Wait for authentication restoration
   */
  if (authLoading) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-[#070508]">
        <View className="items-center gap-3">
          <ActivityIndicator size="large" color="#E51937" />
          <Text className="text-sm text-zinc-400">Loading Chat Room...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!user) {
    return <Redirect href="/login" />;
  }

  const showMobileBottomNav =
    !isDesktop && !(activeTab === "home" && selectedConversation);

  return (
    <SafeAreaView className="flex-1 bg-[#070508]">
      <View className={`flex-1 ${isDesktop ? "flex-row" : "flex-col"}`}>
        {/* Desktop / Tablet Navigation Sidebar */}
        {isDesktop && (
          <NavigationSidebar
            activeTab={activeTab}
            onTabChange={setActiveTab}
            onLogout={() => void handleLogout()}
          />
        )}

        {/* Main Content Area */}
        <View className="flex-1 flex-row overflow-hidden">
          {activeTab === "home" && (
            <>
              {(isDesktop || !selectedConversation) && (
                <ConversationSidebar
                  selectedConversationId={selectedConversation?.id ?? null}
                  onSelect={setSelectedConversation}
                  currentUserId={user.id}
                  onCreateConversation={handleCreateConversation}
                />
              )}

              {(isDesktop || selectedConversation) && (
                <View className="flex-1">
                  {!selectedConversation ? (
                    <EmptyChat />
                  ) : (
                    <ChatWindow
                      conversation={selectedConversation}
                      user={user}
                      onBack={() => setSelectedConversation(null)}
                    />
                  )}
                </View>
              )}
            </>
          )}

          {activeTab === "friends" && (
            <FriendsPanel
              currentUserId={user.id}
              onStartConversation={(userId) => handleCreateConversation(userId)}
            />
          )}

          {activeTab === "profile" && (
            <ProfilePanel user={user} onLogout={() => void handleLogout()} />
          )}
        </View>

        {/* Mobile Bottom Navigation */}
        {showMobileBottomNav && (
          <View className="flex-row items-center justify-around border-t border-white/10 bg-[#0a070a] px-2 py-2">
            <Pressable
              onPress={() => setActiveTab("home")}
              className={`items-center gap-1 rounded-xl px-4 py-1.5 ${
                activeTab === "home" ? "bg-[#E51937]/20" : "bg-transparent"
              }`}
            >
              <Home
                size={16}
                color={activeTab === "home" ? "#ffffff" : "#a1a1aa"}
              />
              <Text
                className={`text-[11px] font-medium ${
                  activeTab === "home" ? "text-white" : "text-zinc-400"
                }`}
              >
                Home
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setActiveTab("friends")}
              className={`items-center gap-1 rounded-xl px-4 py-1.5 ${
                activeTab === "friends" ? "bg-[#E51937]/20" : "bg-transparent"
              }`}
            >
              <Users
                size={16}
                color={activeTab === "friends" ? "#ffffff" : "#a1a1aa"}
              />
              <Text
                className={`text-[11px] font-medium ${
                  activeTab === "friends" ? "text-white" : "text-zinc-400"
                }`}
              >
                Friends
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setActiveTab("profile")}
              className={`items-center gap-1 rounded-xl px-4 py-1.5 ${
                activeTab === "profile" ? "bg-[#E51937]/20" : "bg-transparent"
              }`}
            >
              <UserIcon
                size={16}
                color={activeTab === "profile" ? "#ffffff" : "#a1a1aa"}
              />
              <Text
                className={`text-[11px] font-medium ${
                  activeTab === "profile" ? "text-white" : "text-zinc-400"
                }`}
              >
                Profile
              </Text>
            </Pressable>

            <Pressable
              onPress={() => void handleLogout()}
              className="items-center gap-1 rounded-xl px-4 py-1.5"
            >
              <LogOut size={16} color="#a1a1aa" />
              <Text className="text-[11px] font-medium text-zinc-400">
                Logout
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}
