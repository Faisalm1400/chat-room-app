import * as React from "react";
import { TextInput, type TextInputProps } from "react-native";

import { cn } from "@/lib/utils";

export interface TextareaProps extends TextInputProps {
  className?: string;
}

const Textarea = React.forwardRef<React.ComponentRef<typeof TextInput>, TextareaProps>(
  ({ className, placeholderTextColor = "#71717a", ...props }, ref) => {
    return (
      <TextInput
        ref={ref}
        multiline
        textAlignVertical="top"
        placeholderTextColor={placeholderTextColor}
        className={cn(
          "min-h-20 w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm text-foreground",
          className,
        )}
        {...props}
      />
    );
  },
);

Textarea.displayName = "Textarea";

export { Textarea };
