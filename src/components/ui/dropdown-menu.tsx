import * as React from "react";
import {
  Modal,
  Pressable,
  Text,
  View,
  type PressableProps,
  type TextProps,
  type ViewProps,
} from "react-native";
import { Check, ChevronRight } from "lucide-react-native";

import { cn } from "@/lib/utils";

interface DropdownContextValue {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

const DropdownContext = React.createContext<DropdownContextValue>({
  open: false,
  setOpen: () => {},
});

function DropdownMenu({ children }: { children?: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  return (
    <DropdownContext.Provider value={{ open, setOpen }}>
      <View className="relative">{children}</View>
    </DropdownContext.Provider>
  );
}

function DropdownMenuPortal({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

function DropdownMenuTrigger({ onPress, ...props }: PressableProps) {
  const { setOpen } = React.useContext(DropdownContext);
  return (
    <Pressable
      onPress={(e) => {
        setOpen((prev) => !prev);
        onPress?.(e);
      }}
      {...props}
    />
  );
}

function DropdownMenuContent({
  className,
  children,
  ...props
}: ViewProps & { className?: string }) {
  const { open, setOpen } = React.useContext(DropdownContext);
  if (!open) return null;

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={() => setOpen(false)}
    >
      <Pressable
        onPress={() => setOpen(false)}
        className="flex-1 items-center justify-center bg-black/50 p-4"
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className={cn(
            "min-w-44 rounded-xl border border-white/10 bg-[#161015] p-1.5",
            className,
          )}
          {...props}
        >
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function DropdownMenuGroup({ ...props }: ViewProps) {
  return <View {...props} />;
}

function DropdownMenuLabel({
  className,
  inset,
  ...props
}: TextProps & { className?: string; inset?: boolean }) {
  return (
    <Text
      className={cn(
        "px-2 py-1 text-xs font-medium text-zinc-400",
        inset && "pl-7",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  onPress,
  children,
  ...props
}: PressableProps & {
  className?: string;
  inset?: boolean;
  variant?: "default" | "destructive";
  children?: React.ReactNode;
}) {
  const { setOpen } = React.useContext(DropdownContext);

  return (
    <Pressable
      onPress={(e) => {
        setOpen(false);
        onPress?.(e);
      }}
      className={cn(
        "flex-row items-center gap-2 rounded-lg px-2.5 py-2",
        inset && "pl-7",
        className,
      )}
      {...props}
    >
      {typeof children === "string" ? (
        <Text
          className={cn(
            "text-sm",
            variant === "destructive" ? "text-[#ff6b81]" : "text-zinc-200",
          )}
        >
          {children}
        </Text>
      ) : (
        children
      )}
    </Pressable>
  );
}

function DropdownMenuSub({ children }: { children?: React.ReactNode }) {
  return <View>{children}</View>;
}

function DropdownMenuSubTrigger({
  className,
  inset,
  children,
  ...props
}: PressableProps & {
  className?: string;
  inset?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <Pressable
      className={cn(
        "flex-row items-center justify-between gap-2 rounded-lg px-2.5 py-2",
        inset && "pl-7",
        className,
      )}
      {...props}
    >
      <View className="flex-row items-center gap-2">
        {typeof children === "string" ? (
          <Text className="text-sm text-zinc-200">{children}</Text>
        ) : (
          children
        )}
      </View>
      <ChevronRight size={14} color="#a1a1aa" />
    </Pressable>
  );
}

function DropdownMenuSubContent({
  className,
  ...props
}: ViewProps & { className?: string }) {
  return (
    <View
      className={cn(
        "rounded-lg border border-white/10 bg-[#161015] p-1",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuCheckboxItem({
  className,
  children,
  checked,
  inset,
  ...props
}: PressableProps & {
  className?: string;
  checked?: boolean;
  inset?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <Pressable
      className={cn(
        "flex-row items-center justify-between gap-2 rounded-lg px-2.5 py-2",
        inset && "pl-7",
        className,
      )}
      {...props}
    >
      <View className="flex-row items-center gap-2">
        {typeof children === "string" ? (
          <Text className="text-sm text-zinc-200">{children}</Text>
        ) : (
          children
        )}
      </View>
      {checked && <Check size={14} color="#E51937" />}
    </Pressable>
  );
}

function DropdownMenuRadioGroup({ ...props }: ViewProps) {
  return <View {...props} />;
}

function DropdownMenuRadioItem({
  className,
  children,
  inset,
  ...props
}: PressableProps & {
  className?: string;
  inset?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <Pressable
      className={cn(
        "flex-row items-center justify-between gap-2 rounded-lg px-2.5 py-2",
        inset && "pl-7",
        className,
      )}
      {...props}
    >
      {typeof children === "string" ? (
        <Text className="text-sm text-zinc-200">{children}</Text>
      ) : (
        children
      )}
    </Pressable>
  );
}

function DropdownMenuSeparator({
  className,
  ...props
}: ViewProps & { className?: string }) {
  return (
    <View
      className={cn("my-1 h-px bg-white/10", className)}
      {...props}
    />
  );
}

function DropdownMenuShortcut({
  className,
  ...props
}: TextProps & { className?: string }) {
  return (
    <Text
      className={cn("ml-auto text-xs tracking-widest text-zinc-400", className)}
      {...props}
    />
  );
}

export {
  DropdownMenu,
  DropdownMenuPortal,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
};
