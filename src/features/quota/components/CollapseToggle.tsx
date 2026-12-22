import { useTranslation } from 'react-i18next';
import { IconChevronDown } from '@/components/ui/icons';
import styles from './CollapseToggle.module.scss';

export interface CollapseToggleProps {
  open: boolean;
  onToggle: () => void;
  /** Id of the region the button shows and hides. */
  controls: string;
  /** Name of the card, so the button reads "Collapse <name>". */
  label: string;
}

/** Chevron button in a quota card header that shows or hides the card's graph. */
export function CollapseToggle({ open, onToggle, controls, label }: CollapseToggleProps) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className={`${styles.toggle} ${open ? '' : styles.collapsed}`}
      aria-expanded={open}
      aria-controls={controls}
      aria-label={`${t(open ? 'common.collapse' : 'common.expand')} ${label}`}
      onClick={onToggle}
    >
      <IconChevronDown size={16} aria-hidden="true" />
    </button>
  );
}
