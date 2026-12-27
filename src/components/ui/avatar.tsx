import * as React from "react";
import { Image, Text, View, type ImageProps, type TextProps, type ViewProps } from "react-native";

import { cn } from "@/lib/utils";

interface AvatarProps extends ViewProps {
  className?: string;
  size?: "default" | "sm" | "lg";
}

function Avatar({ className, size = "default", ...props }: AvatarProps) {
  const sizeClass =
    size === "lg" ? "h-10 w-10" : size === "sm" ? "h-6 w-6" : "h-8 w-8";

  return (
    <View
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/10",
        sizeClass,
        className,
      )}
      {...props}
    />
  );
}

interface AvatarImageProps extends ImageProps {
  className?: string;
}

function AvatarImage({ className, ...props }: AvatarImageProps) {
  return (
    <Image
      resizeMode="cover"
      className={cn("h-full w-full rounded-full", className)}
      {...props}
    />
  );
}

interface AvatarFallbackProps extends ViewProps {
  className?: string;
  children?: React.ReactNode;
}

function AvatarFallback({ className, children, ...props }: AvatarFallbackProps) {
  return (
    <View
      className={cn(
        "flex h-full w-full items-center justify-center rounded-full bg-muted",
        className,
      )}
      {...props}
    >
      {typeof children === "string" ? (
        <Text className="text-sm font-medium text-muted-foreground">{children}</Text>
      ) : (
        children
      )}
    </View>
  );
}

function AvatarBadge({ className, ...props }: ViewProps & { className?: string }) {
  return (
    <View
      className={cn(
        "absolute right-0 bottom-0 z-10 h-2.5 w-2.5 items-center justify-center rounded-full border-2 border-background bg-primary",
        className,
      )}
      {...props}
    />
  );
}

function AvatarGroup({ className, ...props }: ViewProps & { className?: string }) {
  return (
    <View
      className={cn("flex-row items-center", className)}
      {...props}
    />
  );
}

function AvatarGroupCount({
  className,
  children,
  ...props
}: TextProps & { className?: string }) {
  return (
    <View
      className={cn(
        "relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted",
        className,
      )}
    >
      <Text className="text-sm text-muted-foreground" {...props}>
        {children}
      </Text>
    </View>
  );
}

export {
  Avatar,
  AvatarImage,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarBadge,
};
