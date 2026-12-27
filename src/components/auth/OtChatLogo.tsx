import { Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";

interface ChatLogoProps {
  size?: "sm" | "lg";
  isDark?: boolean;
}

export function ChatLogo({ size = "sm", isDark = true }: ChatLogoProps) {
  const isLarge = size === "lg";
  const iconSize = isLarge ? 52 : 36;
  const gradientId = `ot-bubble-${size}`;

  return (
    <View className="flex-row items-center gap-2.5">
      <Svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 48 48"
        fill="none"
      >
        <Defs>
          <LinearGradient
            id={gradientId}
            x1="6"
            y1="6"
            x2="42"
            y2="42"
            gradientUnits="userSpaceOnUse"
          >
            <Stop stopColor="#FF3654" />
            <Stop offset="1" stopColor="#C80E2B" />
          </LinearGradient>
        </Defs>
        <Path
          d="M24 6C13.507 6 5 13.387 5 22.5C5 26.854 6.94 30.815 10.115 33.766L8.25 41.5L16.365 37.98C18.742 38.645 21.314 39 24 39C34.493 39 43 31.613 43 22.5C43 13.387 34.493 6 24 6Z"
          stroke={`url(#${gradientId})`}
          strokeWidth={3.2}
          strokeLinejoin="round"
          fill={isDark ? "rgba(229, 25, 55, 0.14)" : "rgba(229, 25, 55, 0.1)"}
        />
        <Path
          d="M26.5 13.5L17.5 24.5H23.75L21.5 32.5L30.5 21.5H24.25L26.5 13.5Z"
          fill={`url(#${gradientId})`}
        />
      </Svg>

      <Text
        className={`font-bold tracking-tight ${
          isLarge ? "text-3xl" : "text-xl"
        } ${isDark ? "text-white" : "text-zinc-900"}`}
      >
        Chat <Text className="text-[#E51937]">Room</Text>
      </Text>
    </View>
  );
}
