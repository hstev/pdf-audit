import { KeyRound } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui';
import styles from './PasswordDialog.module.css';

interface PasswordDialogProps {
  open: boolean;
  retry: boolean;
  onSubmit: (password: string | null) => void;
}

/** Diálogo modal nativo (<dialog>) para documentos protegidos con contraseña. */
export function PasswordDialog({ open, retry, onSubmit }: PasswordDialogProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [password, setPassword] = useState('');

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setPassword('');
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit(password);
  };

  return (
    <dialog ref={ref} className={styles.dialog} aria-labelledby={titleId} onCancel={(e) => { e.preventDefault(); onSubmit(null); }}>
      <form onSubmit={submit} className={styles.form}>
        <div className={styles.icon} aria-hidden="true">
          <KeyRound />
        </div>
        <h2 id={titleId} className={styles.title}>
          {t('password.title')}
        </h2>
        <p className={styles.text}>{t('password.text')}</p>
        <label className={styles.field}>
          <span>{t('password.label')}</span>
          <input
            type="password"
            autoComplete="off"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={retry || undefined}
            aria-describedby={retry ? `${titleId}-error` : undefined}
          />
        </label>
        {retry && (
          <p id={`${titleId}-error`} className={styles.error} role="alert">
            {t('password.wrong')}
          </p>
        )}
        <div className={styles.actions}>
          <Button onClick={() => onSubmit(null)}>{t('password.skip')}</Button>
          <Button type="submit" variant="primary">
            {t('password.unlock')}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
