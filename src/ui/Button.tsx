import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from '@/lib/cx';
import styles from './Button.module.css';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md';
  icon?: ReactNode;
  /** Botón solo con icono: `children` se usa como nombre accesible. */
  iconOnly?: boolean;
}

export function Button({ variant = 'secondary', size = 'md', icon, iconOnly, className, children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      className={cx(styles.button, styles[variant], styles[size], iconOnly && styles.iconOnly, className)}
      title={iconOnly && typeof children === 'string' ? children : rest.title}
      {...rest}
    >
      {icon && <span className={styles.icon} aria-hidden="true">{icon}</span>}
      {iconOnly ? <span className="visually-hidden">{children}</span> : children}
    </button>
  );
}
