import { View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";

export function ChatAmbientBackdrop() {
  return (
    <View
      pointerEvents="none"
      className="absolute inset-0 overflow-hidden"
    >
      <Svg
        viewBox="0 0 1000 700"
        width="100%"
        height="100%"
        preserveAspectRatio="none"
        fill="none"
      >
        <Defs>
          <LinearGradient
            id="chat-ribbon-1"
            x1="0"
            y1="620"
            x2="920"
            y2="140"
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0%" stopColor="#FF3355" stopOpacity="0.55" />
            <Stop offset="45%" stopColor="#E51937" stopOpacity="0.22" />
            <Stop offset="100%" stopColor="#E51937" stopOpacity="0" />
          </LinearGradient>
          <LinearGradient
            id="chat-ribbon-2"
            x1="120"
            y1="680"
            x2="980"
            y2="340"
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0%" stopColor="#E51937" stopOpacity="0.35" />
            <Stop offset="65%" stopColor="#9e0d24" stopOpacity="0.12" />
            <Stop offset="100%" stopColor="#E51937" stopOpacity="0" />
          </LinearGradient>
        </Defs>

        <Path
          d="M-60 660C180 540 310 420 520 260C670 145 840 90 1040 120"
          stroke="url(#chat-ribbon-1)"
          strokeWidth={2}
        />
        <Path
          d="M-40 590C210 490 360 540 610 430C780 355 900 320 1040 360"
          stroke="url(#chat-ribbon-2)"
          strokeWidth={1.5}
        />
        <Path
          d="M120 -30C290 220 220 490 40 720"
          stroke="#E51937"
          strokeOpacity={0.14}
          strokeWidth={1.2}
        />
      </Svg>
    </View>
  );
}
