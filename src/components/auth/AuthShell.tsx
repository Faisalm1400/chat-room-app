import { useState, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from "react-native-svg";
import { Moon, Sun } from "lucide-react-native";

import { LoginHero } from "@/components/auth/LoginHero";
import { ChatLogo } from "@/components/auth/OtChatLogo";

interface AuthShellProps {
  children: (isDark: boolean) => ReactNode;
}

export function AuthShell({ children }: AuthShellProps) {
  const [isDark, setIsDark] = useState(true);
  const { width } = useWindowDimensions();
  const isLarge = width >= 1024;

  return (
    <SafeAreaView
      className={`flex-1 ${isDark ? "bg-[#070508]" : "bg-[#faf7f8]"}`}
    >
      {/* Ambient crimson background effects */}
      <View
        pointerEvents="none"
        className="absolute inset-0 overflow-hidden"
      >
        <Svg
          viewBox="0 0 1440 900"
          width="100%"
          height="100%"
          preserveAspectRatio="none"
          fill="none"
        >
          <Defs>
            <RadialGradient
              id="crimson-horizon"
              cx="110"
              cy="880"
              rx="520"
              ry="340"
              gradientUnits="userSpaceOnUse"
            >
              <Stop
                offset="0%"
                stopColor="#FF3B5C"
                stopOpacity={isDark ? "0.45" : "0.22"}
              />
              <Stop
                offset="48%"
                stopColor="#B80D29"
                stopOpacity={isDark ? "0.25" : "0.1"}
              />
              <Stop offset="100%" stopColor="#070508" stopOpacity="0" />
            </RadialGradient>
            <LinearGradient
              id="sweep-line-1"
              x1="0"
              y1="620"
              x2="1380"
              y2="890"
              gradientUnits="userSpaceOnUse"
            >
              <Stop
                offset="0%"
                stopColor="#FF3355"
                stopOpacity={isDark ? "0.85" : "0.4"}
              />
              <Stop
                offset="55%"
                stopColor="#E51937"
                stopOpacity={isDark ? "0.3" : "0.14"}
              />
              <Stop offset="100%" stopColor="#E51937" stopOpacity="0" />
            </LinearGradient>
          </Defs>

          <Circle cx="95" cy="910" r="390" fill="url(#crimson-horizon)" />
          <Path
            d="M-80 610C180 640 310 755 375 930"
            stroke="url(#sweep-line-1)"
            strokeWidth={2.5}
          />
          <Path
            d="M-40 760C320 675 770 725 1380 910"
            stroke="url(#sweep-line-1)"
            strokeWidth={1.5}
            opacity={0.65}
          />
          <Path
            d="M360 -40C520 260 440 620 220 930"
            stroke="#E51937"
            strokeOpacity={isDark ? 0.14 : 0.08}
            strokeWidth={1.2}
          />
        </Svg>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="flex-grow px-6 py-5"
          keyboardShouldPersistTaps="handled"
        >
          <View className="mx-auto w-full max-w-6xl flex-1">
            {/* Top bar */}
            <View className="flex-row items-center justify-between">
              <ChatLogo size="sm" isDark={isDark} />

              <Pressable
                onPress={() => setIsDark((prev) => !prev)}
                accessibilityLabel={
                  isDark ? "Switch to light mode" : "Switch to dark mode"
                }
                className={`h-10 w-10 items-center justify-center rounded-full border ${
                  isDark
                    ? "border-white/15 bg-white/5"
                    : "border-zinc-200 bg-white"
                }`}
              >
                {isDark ? (
                  <Moon size={16} color="#e4e4e7" />
                ) : (
                  <Sun size={16} color="#3f3f46" />
                )}
              </Pressable>
            </View>

            {/* Main content */}
            <View
              className={`my-auto py-8 ${
                isLarge
                  ? "flex-row items-center justify-between gap-10"
                  : "flex-col gap-10"
              }`}
            >
              {isLarge && (
                <View className="flex-1">
                  <LoginHero isDark={isDark} />
                </View>
              )}

              {/* Auth card */}
              <View className={isLarge ? "w-[435px]" : "w-full items-center"}>
                <View
                  className={`w-full max-w-[435px] overflow-hidden rounded-3xl border p-7 ${
                    isDark
                      ? "border-white/10 bg-[#140d12]"
                      : "border-zinc-200 bg-white"
                  }`}
                >
                  {children(isDark)}
                </View>
              </View>

              {!isLarge && (
                <View className="w-full">
                  <LoginHero isDark={isDark} />
                </View>
              )}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
