import { InputHTMLAttributes, forwardRef } from "react";

const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className = "", ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={`w-full px-3 py-2 bg-surface-3 border border-border-default rounded-lg text-sm text-text-primary placeholder-text-ghost focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent-muted transition-colors duration-150 ${className}`}
        {...props}
      />
    );
  }
);

Input.displayName = "Input";
export default Input;
