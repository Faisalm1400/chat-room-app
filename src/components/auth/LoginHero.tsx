import { Text, View, useWindowDimensions } from "react-native";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  Stop,
} from "react-native-svg";
import { Users } from "lucide-react-native";

interface LoginHeroProps {
  isDark: boolean;
}

const COMMUNITY_AVATARS = [
  { initials: "AK", bg: "bg-rose-600" },
  { initials: "SR", bg: "bg-amber-600" },
  { initials: "MJ", bg: "bg-indigo-600" },
  { initials: "NH", bg: "bg-emerald-600" },
  { initials: "DL", bg: "bg-purple-600" },
];

export function LoginHero({ isDark }: LoginHeroProps) {
  const { width } = useWindowDimensions();
  const isLarge = width >= 1024;

  return (
    <View className="relative flex flex-col justify-between py-4">
      {/* Headline */}
      <View className="gap-3">
        <Text
          className={`text-4xl font-bold tracking-tight ${
            isDark ? "text-white" : "text-zinc-900"
          }`}
        >
          Connect. <Text className="text-[#E51937]">Chat.</Text> Call.
        </Text>

        <Text
          className={`max-w-sm text-base leading-6 ${
            isDark ? "text-zinc-400" : "text-zinc-600"
          }`}
        >
          Stay closer with the people who matter.
        </Text>
      </View>

      {/* Glassmorphic Chat Artwork (large screens) */}
      {isLarge && (
        <View className="relative my-10 h-[300px] w-full max-w-[490px] items-center justify-center">
          <Svg
            viewBox="0 0 480 280"
            width="100%"
            height="100%"
            fill="none"
            style={{ position: "absolute", top: 0, left: 0 }}
          >
            <Defs>
              <LinearGradient
                id="orbit-glow"
                x1="40"
                y1="190"
                x2="440"
                y2="90"
                gradientUnits="userSpaceOnUse"
              >
                <Stop offset="0%" stopColor="#E51937" stopOpacity="0.1" />
                <Stop offset="45%" stopColor="#FF3355" stopOpacity="0.85" />
                <Stop offset="85%" stopColor="#E51937" stopOpacity="0.55" />
                <Stop offset="100%" stopColor="#E51937" stopOpacity="0" />
              </LinearGradient>
            </Defs>
            <Ellipse
              cx="235"
              cy="148"
              rx="195"
              ry="66"
              rotation={-11}
              origin="235, 148"
              stroke="url(#orbit-glow)"
              strokeWidth={1.6}
            />
            <Circle cx="96" cy="112" r="2" fill="#FF4D6D" opacity={0.85} />
            <Circle cx="332" cy="74" r="1.75" fill="#FF4D6D" opacity={0.7} />
            <Circle cx="385" cy="145" r="2" fill="#FF4D6D" opacity={0.8} />
            <Circle cx="192" cy="212" r="1.5" fill="#FF4D6D" opacity={0.65} />
          </Svg>

          {/* Top-left floating message bubble */}
          <View
            className={`absolute left-12 top-5 w-44 rounded-2xl border p-4 ${
              isDark
                ? "border-white/15 bg-[#1f141a]"
                : "border-zinc-200 bg-white"
            }`}
          >
            <View className="gap-2.5">
              <View
                className={`h-2.5 w-28 rounded-full ${
                  isDark ? "bg-white/75" : "bg-zinc-700/70"
                }`}
              />
              <View
                className={`h-2.5 w-20 rounded-full ${
                  isDark ? "bg-white/40" : "bg-zinc-400/70"
                }`}
              />
            </View>
          </View>

          {/* Bottom-left small typing bubble */}
          <View
            className={`absolute bottom-11 left-4 h-12 w-24 flex-row items-center justify-center gap-1.5 rounded-xl border ${
              isDark
                ? "border-[#E51937]/30 bg-[#231218]"
                : "border-rose-200 bg-white"
            }`}
          >
            <View className="h-1.5 w-1.5 rounded-full bg-white/75" />
            <View className="h-1.5 w-1.5 rounded-full bg-white/55" />
            <View className="h-1.5 w-1.5 rounded-full bg-white/40" />
          </View>

          {/* Center primary users card */}
          <View
            className={`relative z-10 h-32 w-36 items-center justify-center rounded-3xl border ${
              isDark
                ? "border-white/20 bg-[#22151c]"
                : "border-rose-200 bg-white"
            }`}
          >
            <Users
              size={52}
              color={isDark ? "#ffffff" : "#E51937"}
              strokeWidth={1.8}
            />
          </View>

          {/* Bottom-right small typing bubble */}
          <View
            className={`absolute bottom-10 right-14 h-14 w-28 flex-row items-center justify-center gap-2 rounded-2xl border ${
              isDark
                ? "border-white/15 bg-[#1e1319]"
                : "border-zinc-200 bg-white"
            }`}
          >
            <View
              className={`h-2 w-2 rounded-full ${
                isDark ? "bg-white/70" : "bg-zinc-600/70"
              }`}
            />
            <View
              className={`h-2 w-2 rounded-full ${
                isDark ? "bg-white/50" : "bg-zinc-500/60"
              }`}
            />
            <View
              className={`h-2 w-2 rounded-full ${
                isDark ? "bg-white/35" : "bg-zinc-400/50"
              }`}
            />
          </View>

          {/* Floating crimson paper plane */}
          <View className="absolute right-4 top-8">
            <Svg width={66} height={66} viewBox="0 0 64 64" fill="none">
              <Defs>
                <LinearGradient
                  id="plane-grad"
                  x1="8"
                  y1="10"
                  x2="56"
                  y2="54"
                  gradientUnits="userSpaceOnUse"
                >
                  <Stop stopColor="#FF4764" />
                  <Stop offset="1" stopColor="#C90E2B" />
                </LinearGradient>
              </Defs>
              <Path d="M56 10L8 29.5L26 36.5L56 10Z" fill="url(#plane-grad)" />
              <Path d="M56 10L34 54L26 36.5L56 10Z" fill="#E51937" />
              <Path d="M26 36.5L24.5 50L32.5 41L26 36.5Z" fill="#9E0B22" />
            </Svg>
          </View>
        </View>
      )}

      {/* Social Proof */}
      <View className="mt-6 flex-row flex-wrap items-center gap-3.5">
        <View className="flex-row items-center">
          {COMMUNITY_AVATARS.map((avatar, index) => (
            <View
              key={avatar.initials}
              className={`h-9 w-9 items-center justify-center rounded-full border-2 ${avatar.bg} ${
                isDark ? "border-[#090609]" : "border-white"
              } ${index > 0 ? "-ml-2.5" : ""}`}
            >
              <Text className="text-[11px] font-semibold text-white">
                {avatar.initials}
              </Text>
            </View>
          ))}
        </View>

        <View
          className={`flex-row items-center gap-2 rounded-full border px-4 py-2 ${
            isDark
              ? "border-white/10 bg-white/5"
              : "border-zinc-200 bg-white"
          }`}
        >
          <View className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <Text
            className={`text-xs font-medium ${
              isDark ? "text-zinc-200" : "text-zinc-700"
            }`}
          >
            Join thousands of users
          </Text>
        </View>
      </View>
    </View>
  );
}
