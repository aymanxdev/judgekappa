'use client';

import type { ReactNode } from 'react';
import {
  Button as AriaButton,
  type ButtonProps,
  Link,
  type LinkProps,
} from 'react-aria-components';
import styles from './ui.module.css';

type Variant = 'primary' | 'secondary' | 'dark' | 'ghost' | 'onDark';
type Size = 'default' | 'small' | 'tiny';

const CSS_CLASS_FOR_BUTTON_SIZE: Record<Size, string> = {
  default: '',
  small: styles.small ?? '',
  tiny: styles.tiny ?? '',
};

const cls = (variant: Variant, size: Size, extra?: string) =>
  [styles.button, styles[variant], CSS_CLASS_FOR_BUTTON_SIZE[size], extra ?? '']
    .filter(Boolean)
    .join(' ');

export function Button({
  variant = 'primary',
  size = 'default',
  className,
  children,
  ...props
}: ButtonProps & { variant?: Variant; size?: Size; className?: string; children: ReactNode }) {
  return (
    <AriaButton {...props} className={cls(variant, size, className)}>
      {children}
    </AriaButton>
  );
}

export function LinkButton({
  variant = 'primary',
  size = 'default',
  className,
  children,
  ...props
}: LinkProps & { variant?: Variant; size?: Size; className?: string; children: ReactNode }) {
  return (
    <Link {...props} className={cls(variant, size, className)}>
      {children}
    </Link>
  );
}
