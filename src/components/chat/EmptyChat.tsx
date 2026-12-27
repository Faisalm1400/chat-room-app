import { Text, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";

import { ChatAmbientBackdrop } from "./ChatAmbientBackdrop";

export function EmptyChat() {
  return (
    <View className="relative flex-1 items-center justify-center overflow-hidden bg-[#080508] px-6">
      <ChatAmbientBackdrop />

      <View className="z-10 max-w-md items-center">
        <View className="mb-6">
          <Svg width={172} height={136} viewBox="0 0 172 136" fill="none">
            <Defs>
              <LinearGradient
                id="empty-dark-bubble"
                x1="14"
                y1="14"
                x2="112"
                y2="92"
                gradientUnits="userSpaceOnUse"
              >
                <Stop offset="0%" stopColor="#352D38" />
                <Stop offset="100%" stopColor="#1D1720" />
              </LinearGradient>
              <LinearGradient
                id="empty-red-bubble"
                x1="68"
                y1="44"
                x2="152"
                y2="118"
                gradientUnits="userSpaceOnUse"
              >
                <Stop offset="0%" stopColor="#FF3654" />
                <Stop offset="100%" stopColor="#C80E2B" />
              </LinearGradient>
            </Defs>

            {/* Back dark bubble */}
            <Path
              d="M24 14H106C112.627 14 118 19.3726 118 26V72C118 78.6274 112.627 84 106 84H42L24 98V84C17.3726 84 12 78.6274 12 72V26C12 19.3726 17.3726 14 24 14Z"
              fill="url(#empty-dark-bubble)"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth={1.5}
            />
            <Rect
              x={30}
              y={34}
              width={52}
              height={7}
              rx={3.5}
              fill="#9B93A3"
              fillOpacity={0.7}
            />
            <Rect
              x={30}
              y={50}
              width={36}
              height={7}
              rx={3.5}
              fill="#9B93A3"
              fillOpacity={0.45}
            />

            {/* Front red bubble */}
            <Path
              d="M80 44H142C148.627 44 154 49.3726 154 56V94C154 100.627 148.627 106 142 106H134V120L116 106H80C73.3726 106 68 100.627 68 94V56C68 49.3726 73.3726 44 80 44Z"
              fill="url(#empty-red-bubble)"
            />
            <Circle cx={94} cy={75} r={4.2} fill="white" fillOpacity={0.92} />
            <Circle cx={111} cy={75} r={4.2} fill="white" fillOpacity={0.92} />
            <Circle cx={128} cy={75} r={4.2} fill="white" fillOpacity={0.92} />

            {/* Accent burst rays */}
            <Path
              d="M148 25L154 17"
              stroke="#FF3355"
              strokeWidth={3.2}
              strokeLinecap="round"
            />
            <Path
              d="M158 34L167 30"
              stroke="#FF3355"
              strokeWidth={3.2}
              strokeLinecap="round"
            />
            <Path
              d="M137 22L138 13"
              stroke="#FF3355"
              strokeWidth={3.2}
              strokeLinecap="round"
            />
          </Svg>
        </View>

        <Text className="text-center text-2xl font-bold tracking-tight text-white">
          Welcome to <Text className="text-[#E51937]">Chat Room!</Text>
        </Text>

        <Text className="mt-2.5 max-w-xs text-center text-sm leading-6 text-zinc-400">
          Select a conversation from the left to start chatting.
        </Text>
      </View>
    </View>
  );
}
