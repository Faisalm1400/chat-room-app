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
import { X } from "lucide-react-native";

import { cn } from "@/lib/utils";

interface DialogContextValue {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const DialogContext = React.createContext<DialogContextValue>({
  open: false,
  onOpenChange: () => {},
});

interface DialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: React.ReactNode;
}

function Dialog({ open = false, onOpenChange = () => {}, children }: DialogProps) {
  return (
    <DialogContext.Provider value={{ open, onOpenChange }}>
      {children}
    </DialogContext.Provider>
  );
}

function DialogTrigger({ onPress, ...props }: PressableProps) {
  const { onOpenChange } = React.useContext(DialogContext);
  return (
    <Pressable
      onPress={(e) => {
        onOpenChange(true);
        onPress?.(e);
      }}
      {...props}
    />
  );
}

function DialogPortal({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

function DialogClose({ onPress, ...props }: PressableProps) {
  const { onOpenChange } = React.useContext(DialogContext);
  return (
    <Pressable
      onPress={(e) => {
        onOpenChange(false);
        onPress?.(e);
      }}
      {...props}
    />
  );
}

function DialogOverlay({ className, ...props }: ViewProps & { className?: string }) {
  return (
    <View
      className={cn("absolute inset-0 bg-black/75", className)}
      {...props}
    />
  );
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: ViewProps & {
  className?: string;
  showCloseButton?: boolean;
}) {
  const { open, onOpenChange } = React.useContext(DialogContext);

  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={() => onOpenChange(false)}
    >
      <Pressable
        onPress={() => onOpenChange(false)}
        className="flex-1 items-center justify-center bg-black/75 p-4"
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className={cn(
            "relative w-full max-w-sm rounded-2xl border border-white/10 bg-[#140d12] p-5",
            className,
          )}
          {...props}
        >
          {children}
          {showCloseButton && (
            <Pressable
              onPress={() => onOpenChange(false)}
              accessibilityLabel="Close"
              className="absolute right-3 top-3 rounded-lg p-1.5"
            >
              <X size={16} color="#a1a1aa" />
            </Pressable>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function DialogHeader({ className, ...props }: ViewProps & { className?: string }) {
  return <View className={cn("flex flex-col gap-2", className)} {...props} />;
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: ViewProps & {
  className?: string;
  showCloseButton?: boolean;
}) {
  const { onOpenChange } = React.useContext(DialogContext);
  return (
    <View
      className={cn(
        "mt-4 flex-row items-center justify-end gap-2 border-t border-white/10 pt-4",
        className,
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <Pressable
          onPress={() => onOpenChange(false)}
          className="rounded-lg border border-white/15 px-3 py-1.5"
        >
          <Text className="text-sm text-zinc-200">Close</Text>
        </Pressable>
      )}
    </View>
  );
}

function DialogTitle({ className, ...props }: TextProps & { className?: string }) {
  return (
    <Text
      className={cn("text-base font-semibold text-white", className)}
      {...props}
    />
  );
}

function DialogDescription({ className, ...props }: TextProps & { className?: string }) {
  return (
    <Text
      className={cn("text-sm text-zinc-400", className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
