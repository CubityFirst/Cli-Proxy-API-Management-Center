/**
 * Host-agnostic quota card extras: Claude banked resets (plan chip, expiry list,
 * redeem dialog) and the Codex credit overage row/dialog. Both the quota page card
 * and the auth-file card render these, so they share one controller.
 */

import { useTranslation } from 'react-i18next';
import type { AuthFileItem, CodexQuotaState } from '@/types';
import type { QuotaCardState } from '../providers';
import type { QuotaProviderType } from '../providers/types';
import type { QuotaClassMap } from '../types';
import { useClaudeResetGrants } from '../providers/claude/ClaudeResetGrants';
import { ClaudeResetGrantDialog } from '../providers/claude/ClaudeResetGrantDialog';
import { ClaudeResetGrantDetails } from '../providers/claude/ClaudeResetGrantDetails';
import { CodexCreditOverageDialog } from '../providers/codex/CodexCreditOverageDialog';
import { CodexCreditOverageRow } from '../providers/codex/CodexCreditOverageRow';
import { useCodexCreditOverage } from '../providers/codex/useCodexCreditOverage';

export type QuotaCardExtrasOptions = {
  file: AuthFileItem;
  type: QuotaProviderType;
  quota?: QuotaCardState;
  classes: QuotaClassMap;
  /** True while the host cannot act (disconnected, loading, resetting, ...). */
  disabled: boolean;
  displayName: string;
  /** Codex only: credentials in the panel sharing this account user's credit setting. */
  creditOverageSharedCount?: number;
  onRefresh: () => void;
};

export function useQuotaCardExtras(options: QuotaCardExtrasOptions) {
  const {
    file,
    type,
    quota,
    classes,
    disabled,
    displayName,
    creditOverageSharedCount = 1,
    onRefresh,
  } = options;
  const { t } = useTranslation();
  const status = quota?.status ?? 'idle';

  const claudeReset = useClaudeResetGrants(
    file,
    type === 'claude' && status !== 'idle',
    disabled,
    quota,
    onRefresh
  );
  const creditOverage = useCodexCreditOverage(
    file,
    type === 'codex' ? (quota as CodexQuotaState | undefined) : undefined,
    disabled
  );

  // Claude banked resets join the plan chip row; their expiry list follows it.
  const showClaudeReset = type === 'claude' && status === 'success';
  const planItems = showClaudeReset ? (
    <span className={classes.codexPlanItem}>
      <span className={classes.codexPlanLabel}>{t('claude_reset.remaining')}</span>
      <span className={classes.codexPlanValue}>{claudeReset.count ?? '--'}</span>
    </span>
  ) : undefined;

  const afterPlan =
    type === 'codex' ? (
      creditOverage.visible ? (
        <CodexCreditOverageRow
          entry={creditOverage.entry}
          classes={classes}
          disabled={creditOverage.blocked}
          name={displayName}
          onManage={creditOverage.openDialog}
        />
      ) : undefined
    ) : showClaudeReset ? (
      <>
        <ClaudeResetGrantDetails grants={claudeReset.grants} classes={classes} />
        {claudeReset.message && (
          <div role="status" className={classes.codexResetCreditsError}>
            {t(`claude_reset.${claudeReset.message}`)}
          </div>
        )}
      </>
    ) : undefined;

  const dialogs = (
    <>
      {type === 'claude' && (
        <ClaudeResetGrantDialog
          open={claudeReset.open}
          grants={claudeReset.grants}
          selected={claudeReset.selected}
          canRedeemGrant={claudeReset.canRedeemGrant}
          onSelect={claudeReset.selectGrant}
          busy={claudeReset.busy}
          loading={claudeReset.loading}
          pendingGrantId={claudeReset.pendingGrantId}
          message={claudeReset.message}
          name={displayName}
          onConfirm={() => void claudeReset.confirm()}
          onClose={claudeReset.closeDialog}
        />
      )}
      {creditOverage.context && (
        <CodexCreditOverageDialog
          open={creditOverage.open}
          context={creditOverage.context}
          entry={creditOverage.entry}
          operation={creditOverage.operation}
          writeDisabled={creditOverage.writeDisabled}
          contextCurrent={creditOverage.contextCurrent}
          sharedCredentialCount={creditOverageSharedCount}
          selection={creditOverage.selection}
          pendingTarget={creditOverage.pendingTarget}
          feedback={creditOverage.feedback}
          onSelect={creditOverage.selectValue}
          onSave={() => void creditOverage.save()}
          onClose={creditOverage.closeDialog}
        />
      )}
    </>
  );

  return { planItems, afterPlan, dialogs, claudeReset };
}
