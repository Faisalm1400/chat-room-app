import { Text, View } from "react-native";

import { useSocket } from "@/providers/SocketProvider";

export function SocketStatus() {
  const { socket, connected } = useSocket();

  return (
    <View>
      <Text className="text-xs text-zinc-300">
        Status: {connected ? "Connected" : "Disconnected"}
      </Text>

      <Text className="text-xs text-zinc-400">
        Socket ID: {socket?.id ?? "None"}
      </Text>
    </View>
  );
}
