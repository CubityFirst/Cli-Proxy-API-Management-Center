import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { IconAlertTriangle } from '@/components/ui/icons';
import {
  AUTH_FILES_FOCUS_STATE_KEY,
  type AuthFilesFocusState,
} from '@/features/authFiles/authFilesEvents';
import styles from './ExpiredAccountsBanner.module.scss';

export type ExpiredAccountsBannerProps = {
  /** Enabled credentials the backend says need a fresh sign-in. */
  names: readonly string[];
};

/** App-wide warning that jumps to the auth file cards needing sign-in. */
export function ExpiredAccountsBanner({ names }: ExpiredAccountsBannerProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  if (names.length === 0) return null;

  const focus: AuthFilesFocusState = { signIn: [...names] };
  return (
    <button
      type="button"
      className={styles.banner}
      role="alert"
      onClick={() => navigate('/auth-files', { state: { [AUTH_FILES_FOCUS_STATE_KEY]: focus } })}
    >
      <IconAlertTriangle size={20} className={styles.icon} aria-hidden="true" />
      <span className={styles.text}>
        <strong className={styles.title}>
          {t('recovery.banner_title', { count: names.length })}
        </strong>
        <span className={styles.detail}>
          {names.length === 1 ? names[0] : t('recovery.banner_detail', { count: names.length })}
        </span>
      </span>
      <span className={styles.action}>{t('recovery.banner_action', { count: names.length })}</span>
    </button>
  );
}
