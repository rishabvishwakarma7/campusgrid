import React, { useId } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';

export interface NeuCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'raised' | 'subtle' | 'inset' | 'container';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export function NeuCard({
  variant = 'raised',
  padding = 'md',
  className = '',
  children,
  ...rest
}: NeuCardProps) {
  const variantClass =
    variant === 'container'
      ? 'neu-container'
      : variant === 'subtle'
      ? 'neu-surface-sm'
      : variant === 'inset'
      ? 'neu-inset rounded-[20px]'
      : 'neu-card';

  const padClass =
    padding === 'none'
      ? ''
      : padding === 'sm'
      ? 'p-4'
      : padding === 'lg'
      ? 'p-6 sm:p-8'
      : 'p-5';

  return (
    <div className={`${variantClass} ${padClass} ${className}`} {...rest}>
      {children}
    </div>
  );
}

export interface NeuButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export function NeuButton({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  type = 'button',
  children,
  ...rest
}: NeuButtonProps) {
  const sizeClass =
    size === 'sm'
      ? 'px-3 py-1.5 text-xs rounded-[10px]'
      : size === 'lg'
      ? 'px-5 py-3 text-sm rounded-[14px]'
      : 'px-4 py-2 text-xs rounded-[14px]';

  const variantClass =
    variant === 'primary'
      ? 'neu-btn-primary font-semibold'
      : variant === 'secondary'
      ? 'neu-btn-secondary font-semibold'
      : variant === 'danger'
      ? 'bg-[#E99A96] hover:bg-[#E18782] text-[#242522] font-semibold border border-white/60 shadow-[4px_4px_10px_rgba(154,151,141,0.22),-4px_-4px_10px_rgba(255,255,255,0.85)]'
      : 'bg-transparent hover:bg-[#EAE8E1] text-[#242522] font-medium';

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed ${sizeClass} ${variantClass} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export interface NeuInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
  containerClassName?: string;
}

export function NeuInput({
  leadingIcon,
  trailingIcon,
  containerClassName = '',
  className = '',
  ...rest
}: NeuInputProps) {
  return (
    <div className={`relative flex items-center ${containerClassName}`}>
      {leadingIcon && (
        <span className="absolute left-3.5 text-[#777872] pointer-events-none flex items-center">
          {leadingIcon}
        </span>
      )}
      <input
        className={`w-full neu-input py-2 text-xs text-[#242522] ${
          leadingIcon ? 'pl-10' : 'pl-3.5'
        } ${trailingIcon ? 'pr-10' : 'pr-3.5'} ${className}`}
        {...rest}
      />
      {trailingIcon && (
        <span className="absolute right-3.5 text-[#777872] flex items-center">
          {trailingIcon}
        </span>
      )}
    </div>
  );
}

export interface NeuSelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
}

export function NeuSelect({ label, className = '', children, ...rest }: NeuSelectProps) {
  return (
    <div className="space-y-1">
      {label && <label className="block text-xs font-semibold text-[#242522]">{label}</label>}
      <select
        className={`neu-input px-3 py-2 text-xs text-[#242522] cursor-pointer ${className}`}
        {...rest}
      >
        {children}
      </select>
    </div>
  );
}

export interface NeuChipProps {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  onClick?: () => void;
  className?: string;
}

export function NeuChip({
  label,
  selected = false,
  disabled = false,
  icon,
  onClick,
  className = '',
}: NeuChipProps) {
  const styleClass = disabled
    ? 'neu-chip-disabled'
    : selected
    ? 'neu-chip-selected font-semibold'
    : 'neu-chip hover:bg-white font-medium cursor-pointer';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={selected}
      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs whitespace-nowrap shrink-0 ${styleClass} ${className}`}
    >
      {selected ? <Check className="w-3.5 h-3.5 text-[#242522] shrink-0" /> : icon}
      <span>{label}</span>
    </button>
  );
}

export interface NeuTabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
}

export interface NeuTabsProps<T extends string = string> {
  items: Array<NeuTabItem<T>>;
  value: T;
  onChange: (value: T) => void;
  variant?: 'pill' | 'underline';
  className?: string;
}

export function NeuTabs<T extends string = string>({
  items,
  value,
  onChange,
  variant = 'pill',
  className = '',
}: NeuTabsProps<T>) {
  const groupId = useId();

  if (variant === 'underline') {
    return (
      <div
        role="tablist"
        className={`relative flex items-center gap-6 border-b border-[#E2E0D8] ${className}`}
      >
        {items.map((item) => {
          const active = item.id === value;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(item.id)}
              className={`relative pb-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                active ? 'text-[#242522]' : 'text-[#777872] hover:text-[#242522]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
              {active && (
                <motion.div
                  layoutId={`neu-underline-${groupId}`}
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute bottom-[-1px] left-0 right-0 h-[3px] rounded-full bg-[#9BECCE] shadow-[0_0_8px_rgba(160,245,208,0.85)]"
                />
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="tablist"
      className={`inline-flex flex-wrap items-center gap-1 p-1.5 rounded-full neu-inset ${className}`}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`relative px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
              active ? 'text-[#242522]' : 'text-[#777872] hover:text-[#242522]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={`neu-pill-${groupId}`}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-full bg-[#9BECCE] shadow-[3px_3px_7px_rgba(130,168,153,0.32),-2px_-2px_6px_rgba(255,255,255,0.75)]"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {item.icon}
              <span>{item.label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export interface NeuAlertProps {
  tone: 'success' | 'warning' | 'error' | 'info';
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
}

export function NeuAlert({
  tone,
  title,
  children,
  action,
  onDismiss,
  className = '',
}: NeuAlertProps) {
  const toneClass =
    tone === 'success'
      ? 'neu-alert-success'
      : tone === 'warning'
      ? 'neu-alert-warning'
      : tone === 'error'
      ? 'neu-alert-error'
      : 'neu-alert-info';

  const Icon =
    tone === 'success'
      ? CheckCircle2
      : tone === 'warning'
      ? AlertTriangle
      : tone === 'error'
      ? AlertCircle
      : Info;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3 ${toneClass} ${className}`}
    >
      <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
        <Icon className="w-4 h-4 text-[#242522] shrink-0 mt-0.5 sm:mt-0" />
        <div className="min-w-0 font-medium text-[#242522]">
          {title && <span className="font-bold mr-1.5">{title}</span>}
          <span>{children}</span>
        </div>
      </div>
      {(action || onDismiss) && (
        <div className="flex items-center gap-2 shrink-0">
          {action}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss message"
              className="p-1 rounded-lg hover:bg-black/10 text-[#242522] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function NeuProgress({
  value,
  tone = 'mint',
  className = '',
}: {
  value: number;
  tone?: 'mint' | 'warning' | 'error';
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const fill =
    tone === 'error' ? 'bg-[#E99A96]' : tone === 'warning' ? 'bg-[#F3D98B]' : 'bg-[#9BECCE]';

  return (
    <div className={`h-2 w-full rounded-full neu-inset overflow-hidden ${className}`}>
      <div
        className={`h-full rounded-full transition-all duration-300 ${fill}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

export function NeuSkeleton({ className = 'h-24 w-full' }: { className?: string }) {
  return <div className={`neu-card animate-pulse bg-[#EAE8E1]/60 ${className}`} />;
}

export function NeuEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center space-y-3">
      <div className="w-12 h-12 rounded-2xl neu-inset mx-auto flex items-center justify-center text-[#777872]">
        {icon}
      </div>
      <h3 className="text-sm font-bold text-[#242522]">{title}</h3>
      <p className="text-xs text-[#777872] max-w-md mx-auto leading-relaxed">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function NeuPagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-[#E2E0D8] text-xs">
      <span className="text-[#777872] font-mono tabular-nums">
        Page {page} of {totalPages}
      </span>
      <div className="flex items-center gap-1.5">
        <NeuButton
          size="sm"
          variant="secondary"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Prev</span>
        </NeuButton>
        <NeuButton
          size="sm"
          variant="secondary"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Next page"
        >
          <span>Next</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </NeuButton>
      </div>
    </div>
  );
}
