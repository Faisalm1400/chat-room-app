import * as React from "react";
import { Text, type TextProps } from "react-native";

import { cn } from "@/lib/utils";

export interface LabelProps extends TextProps {
  className?: string;
}

function Label({ className, ...props }: LabelProps) {
  return (
    <Text
      className={cn("text-sm font-medium leading-none text-foreground", className)}
      {...props}
    />
  );
}

export { Label };
