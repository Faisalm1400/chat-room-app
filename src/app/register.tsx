import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Link, useRouter } from "expo-router";
import axios from "axios";
import { ArrowRight, Eye, EyeOff, Lock, Mail, User } from "lucide-react-native";

import { useAuth } from "@/providers/AuthProvider";
import { AuthShell } from "@/components/auth/AuthShell";

function deriveUsername(displayName: string, email: string): string {
  const fromName = displayName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");

  const fromEmail = email
    .trim()
    .split("@")[0]
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");

  const base = (fromName || fromEmail || "user").slice(0, 15);
  const suffix = Math.random().toString(36).slice(2, 6);

  return `${base}_${suffix}`;
}

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async () => {
    setError("");

    const trimmedName = displayName.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (!trimmedName) {
      setError("Display name is required");
      return;
    }

    if (!normalizedEmail) {
      setError("Email address is required");
      return;
    }

    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }

    try {
      setLoading(true);

      await register({
        username: deriveUsername(trimmedName, normalizedEmail),
        displayName: trimmedName,
        email: normalizedEmail,
        password,
      });

      // Registration does not create a session.
      // Redirect to login after successful registration.
      router.push("/login");
    } catch (err) {
      const apiMessage = axios.isAxiosError<{ message?: string }>(err)
        ? err.response?.data?.message
        : undefined;

      setError(
        apiMessage ||
          (err instanceof Error ? err.message : "Registration failed"),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      {(isDark) => (
        <View>
          {/* Header */}
          <View>
            <Text
              className={`text-2xl font-bold tracking-tight ${
                isDark ? "text-white" : "text-zinc-900"
              }`}
            >
              Create Account
            </Text>

            <Text
              className={`mt-1.5 text-sm ${
                isDark ? "text-zinc-400" : "text-zinc-500"
              }`}
            >
              Get started for free
            </Text>
          </View>

          {/* Form */}
          <View className="mt-7 gap-4">
            {error ? (
              <View className="rounded-xl border border-[#E51937]/40 bg-[#E51937]/15 px-4 py-3">
                <Text className="text-sm text-[#ff8da0]">{error}</Text>
              </View>
            ) : null}

            {/* Display Name */}
            <View
              className={`h-12 flex-row items-center rounded-xl border px-3.5 ${
                isDark
                  ? "border-white/10 bg-white/5"
                  : "border-zinc-200 bg-zinc-50"
              }`}
            >
              <User size={18} color={isDark ? "#a1a1aa" : "#71717a"} />
              <TextInput
                placeholder="Display Name"
                placeholderTextColor="#a1a1aa"
                value={displayName}
                onChangeText={setDisplayName}
                className={`ml-3 flex-1 text-sm ${
                  isDark ? "text-white" : "text-zinc-900"
                }`}
              />
            </View>

            {/* Email Address */}
            <View
              className={`h-12 flex-row items-center rounded-xl border px-3.5 ${
                isDark
                  ? "border-white/10 bg-white/5"
                  : "border-zinc-200 bg-zinc-50"
              }`}
            >
              <Mail size={18} color={isDark ? "#a1a1aa" : "#71717a"} />
              <TextInput
                placeholder="Email Address"
                placeholderTextColor="#a1a1aa"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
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

            {/* Submit */}
            <Pressable
              onPress={() => void handleSubmit()}
              disabled={loading}
              className={`mt-2 h-12 w-full flex-row items-center justify-center gap-2 rounded-xl bg-[#E51937] ${
                loading ? "opacity-60" : ""
              }`}
            >
              <Text className="text-sm font-semibold text-white">
                {loading ? "Creating account..." : "Create Account"}
              </Text>
              {!loading && <ArrowRight size={16} color="#ffffff" />}
            </Pressable>

            {/* Login link */}
            <View className="flex-row items-center justify-center pt-2">
              <Text
                className={`text-sm ${
                  isDark ? "text-zinc-400" : "text-zinc-500"
                }`}
              >
                Already have an account?{" "}
              </Text>
              <Link href="/login" asChild>
                <Pressable>
                  <Text className="text-sm font-medium text-[#E51937]">
                    Sign In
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
