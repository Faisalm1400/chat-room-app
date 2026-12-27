import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Link, useRouter } from "expo-router";
import Svg, { Path } from "react-native-svg";
import { ArrowRight, Check, Eye, EyeOff, Lock, User } from "lucide-react-native";

import { useAuth } from "@/providers/AuthProvider";
import { AuthShell } from "@/components/auth/AuthShell";
import { ChatLogo } from "@/components/auth/OtChatLogo";

function GoogleIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <Path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <Path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <Path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </Svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const handleSubmit = async () => {
    if (!email.trim() || !password) {
      setError("Please enter your email or username and password");
      return;
    }

    setError("");
    setNotice("");
    setLoading(true);

    try {
      await login({
        email: email.trim(),
        password,
      });

      router.replace("/chat");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Invalid email or password";
      setError(message || "Invalid email or password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      {(isDark) => (
        <View>
          {/* Brand & greeting */}
          <View className="items-center">
            <ChatLogo size="lg" isDark={isDark} />

            <Text
              className={`mt-5 text-2xl font-bold tracking-tight ${
                isDark ? "text-white" : "text-zinc-900"
              }`}
            >
              Welcome Back
            </Text>

            <Text
              className={`mt-1.5 text-sm ${
                isDark ? "text-zinc-400" : "text-zinc-500"
              }`}
            >
              Sign in to continue your journey
            </Text>
          </View>

          {/* Form */}
          <View className="mt-7 gap-4">
            {error ? (
              <View className="rounded-xl border border-[#E51937]/40 bg-[#E51937]/15 px-4 py-3">
                <Text className="text-sm text-[#ff8da0]">{error}</Text>
              </View>
            ) : null}

            {notice ? (
              <View
                className={`rounded-xl border px-4 py-3 ${
                  isDark
                    ? "border-white/15 bg-white/5"
                    : "border-zinc-200 bg-zinc-100"
                }`}
              >
                <Text
                  className={`text-sm ${
                    isDark ? "text-zinc-200" : "text-zinc-700"
                  }`}
                >
                  {notice}
                </Text>
              </View>
            ) : null}

            {/* Email or Username */}
            <View
              className={`h-12 flex-row items-center rounded-xl border px-3.5 ${
                isDark
                  ? "border-white/10 bg-white/5"
                  : "border-zinc-200 bg-zinc-50"
              }`}
            >
              <User size={18} color={isDark ? "#a1a1aa" : "#71717a"} />
              <TextInput
                placeholder="Email or Username"
                placeholderTextColor="#a1a1aa"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                className={`ml-3 flex-1 text-sm ${
                  isDark ? "text-white" : "text-zinc-900"
                }`}
              />
            </View>

            {/* Password */}
            <View
              className={`h-12 flex-row items-center rounded-xl border px-3.5 ${
                isDark
                  ? "border-white/10 bg-white/5"
                  : "border-zinc-200 bg-zinc-50"
              }`}
            >
              <Lock size={18} color={isDark ? "#a1a1aa" : "#71717a"} />
              <TextInput
                placeholder="Password"
                placeholderTextColor="#a1a1aa"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                onSubmitEditing={() => void handleSubmit()}
                className={`ml-3 flex-1 text-sm ${
                  isDark ? "text-white" : "text-zinc-900"
                }`}
              />
              <Pressable
                onPress={() => setShowPassword((prev) => !prev)}
                accessibilityLabel={
                  showPassword ? "Hide password" : "Show password"
                }
                className="p-1"
              >
                {showPassword ? (
                  <EyeOff size={18} color={isDark ? "#a1a1aa" : "#71717a"} />
                ) : (
                  <Eye size={18} color={isDark ? "#a1a1aa" : "#71717a"} />
                )}
              </Pressable>
            </View>

            {/* Remember me & Forgot password */}
            <View className="flex-row items-center justify-between pt-0.5">
              <Pressable
                onPress={() => setRememberMe((prev) => !prev)}
                className="flex-row items-center gap-2.5"
              >
                <View
                  className={`h-4 w-4 items-center justify-center rounded border ${
                    rememberMe
                      ? "border-[#E51937] bg-[#E51937]"
                      : isDark
                        ? "border-white/30 bg-transparent"
                        : "border-zinc-300 bg-white"
                  }`}
                >
                  {rememberMe && (
                    <Check size={12} color="#ffffff" strokeWidth={3} />
                  )}
                </View>
                <Text
                  className={`text-sm ${
                    isDark ? "text-zinc-300" : "text-zinc-600"
                  }`}
                >
                  Remember me
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setError("");
                  setNotice(
                    "Password reset is not available yet. Please contact your administrator.",
                  );
                }}
              >
                <Text className="text-sm font-medium text-[#E51937]">
                  Forgot password?
                </Text>
              </Pressable>
            </View>

            {/* Sign In button */}
            <Pressable
              onPress={() => void handleSubmit()}
              disabled={loading}
              className={`mt-2 h-12 w-full flex-row items-center justify-center gap-2 rounded-xl bg-[#E51937] ${
                loading ? "opacity-60" : ""
              }`}
            >
              <Text className="text-sm font-semibold text-white">
                {loading ? "Signing in..." : "Sign In"}
              </Text>
              {!loading && <ArrowRight size={16} color="#ffffff" />}
            </Pressable>

            {/* Divider */}
            <View className="flex-row items-center gap-3 py-1">
              <View
                className={`h-px flex-1 ${
                  isDark ? "bg-white/10" : "bg-zinc-200"
                }`}
              />
              <Text
                className={`text-xs ${
                  isDark ? "text-zinc-400" : "text-zinc-500"
                }`}
              >
                or
              </Text>
              <View
                className={`h-px flex-1 ${
                  isDark ? "bg-white/10" : "bg-zinc-200"
                }`}
              />
            </View>

            {/* Continue with Google */}
            <Pressable
              onPress={() => {
                setError("");
                setNotice("Google sign-in is not configured yet.");
              }}
              className={`h-12 w-full flex-row items-center justify-center gap-3 rounded-xl border ${
                isDark
                  ? "border-white/10 bg-white/5"
                  : "border-zinc-200 bg-white"
              }`}
            >
              <GoogleIcon />
              <Text
                className={`text-sm font-medium ${
                  isDark ? "text-white" : "text-zinc-800"
                }`}
              >
                Continue with Google
              </Text>
            </Pressable>

            {/* Register link */}
            <View className="flex-row items-center justify-center pt-2">
              <Text
                className={`text-sm ${
                  isDark ? "text-zinc-400" : "text-zinc-500"
                }`}
              >
                Don&apos;t have an account?{" "}
              </Text>
              <Link href="/register" asChild>
                <Pressable>
                  <Text className="text-sm font-medium text-[#E51937]">
                    Register
                  </Text>
                </Pressable>
              </Link>
            </View>
          </View>
        </View>
      )}
    </AuthShell>
  );
}
