import { Pressable, Text, View } from "react-native";
import { Home, LogOut, User, Users } from "lucide-react-native";

import { ChatLogo } from "@/components/auth/OtChatLogo";

export type ChatNavTab = "home" | "friends" | "profile";

interface NavigationSidebarProps {
  activeTab: ChatNavTab;
  onTabChange: (tab: ChatNavTab) => void;
  onLogout: () => void;
  pendingFriendRequestsCount?: number;
}

export function NavigationSidebar({
  activeTab,
  onTabChange,
  onLogout,
  pendingFriendRequestsCount = 0,
}: NavigationSidebarProps) {
  const navItems: {
    id: ChatNavTab;
    label: string;
    icon: typeof Home;
    badge?: number;
  }[] = [
    { id: "home", label: "Home", icon: Home },
    {
      id: "friends",
      label: "Friends",
      icon: Users,
      badge: pendingFriendRequestsCount,
    },
    { id: "profile", label: "Profile", icon: User },
  ];

  return (
    <View className="w-52 shrink-0 justify-between border-r border-white/10 bg-[#090609] px-3 py-5">
      <View>
        {/* Brand */}
        <View className="px-2 pb-6">
          <ChatLogo size="sm" isDark />
        </View>

        {/* Navigation Links */}
        <View className="gap-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <Pressable
                key={item.id}
                onPress={() => onTabChange(item.id)}
                className={`relative flex-row items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                  isActive
                    ? "border-[#E51937]/30 bg-[#E51937]/20"
                    : "border-transparent"
                }`}
              >
                {isActive && (
                  <View className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full bg-[#E51937]" />
                )}

                <View className="flex-row items-center gap-3">
                  <Icon size={18} color={isActive ? "#ffffff" : "#a1a1aa"} />
                  <Text
                    className={`text-sm font-medium ${
                      isActive ? "text-white" : "text-zinc-400"
                    }`}
                  >
                    {item.label}
                  </Text>
                </View>

                {item.badge !== undefined && item.badge > 0 && (
                  <View className="h-5 min-w-5 items-center justify-center rounded-full bg-[#E51937] px-1.5">
                    <Text className="text-[11px] font-semibold text-white">
                      {item.badge > 99 ? "99+" : item.badge}
                    </Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Logout button */}
      <View className="pt-4">
        <Pressable
          onPress={onLogout}
          className="flex-row items-center gap-3 rounded-xl px-3.5 py-2.5"
        >
          <LogOut size={18} color="#a1a1aa" />
          <Text className="text-sm font-medium text-zinc-400">Logout</Text>
        </Pressable>
      </View>
    </View>
  );
}
