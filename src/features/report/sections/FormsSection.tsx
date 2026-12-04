import { TextCursorInput } from 'lucide-react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { Message } from '@/core/model/message';
import type { FormFieldNode } from '@/core/model/report';
import { useMessage } from '@/i18n/useMessage';
import { formatNumber } from '@/lib/format';
import { Badge, Card, EmptyState, KeyValueList, SectionHeader, TreeView, layout, type TreeNode } from '@/ui';
import { iso } from '@/lib/standards';
import { useReport } from '../ReportContext';
import { Unavailable } from './Unavailable';

type Translate = TFunction<['report', 'common']>;

export function FormsSection() {
  const { t } = useTranslation(['report', 'common']);
  const tm = useMessage();
  const { report } = useReport();
  const forms = report.forms;
  if (!forms) return <Unavailable stepId="forms" what={t('forms.what')} />;
  const toNode = (field: FormFieldNode) => fieldNode(field, t, tm);

  return (
    <div className={layout.stack}>
      <SectionHeader title={t('forms.title')} reference={iso('§12.7')} description={t('forms.description')} />
      <Card title={t('forms.form')}>
        <KeyValueList
          columns={2}
          items={[
            { label: t('forms.type'), value: t(`forms.types.${forms.type}`) },
            { label: t('forms.fields'), value: formatNumber(forms.fieldCount) },
            { label: t('forms.needAppearances'), value: forms.needAppearances ? t('common:values.yes') : t('common:values.no') },
            { label: t('forms.sigFlags'), value: forms.signatureFlags.join(', ') || t('common:values.none') },
            { label: t('forms.calculationOrder'), value: forms.calculationOrder.join(', ') },
          ]}
        />
      </Card>
      <Card title={t('forms.fields')} description={t('forms.fieldsDescription')}>
        {forms.fields.length ? (
          <TreeView label={t('forms.tree')} nodes={forms.fields.map(toNode)} defaultExpandedDepth={1} />
        ) : (
          <EmptyState icon={<TextCursorInput />} title={t('forms.empty')} />
        )}
      </Card>
    </div>
  );
}

function fieldNode(field: FormFieldNode, t: Translate, tm: (m: Message | null) => string): TreeNode {
  const toNode = (child: FormFieldNode) => fieldNode(child, t, tm);
  return {
    id: field.id,
    label: (
      <span>
        <strong>{field.partialName || <span className="muted">{t('common:values.unnamed')}</span>}</strong>
        {field.value !== null && field.value !== '' && (
          <>
            {' '}
            <span className="muted">=</span> <span className="mono">{field.value}</span>
          </>
        )}
      </span>
    ),
    meta: (
      <>
        {field.type && <Badge tone="accent">{tm(field.type)}</Badge>}
        {field.flags.map((f) => (
          <Badge key={f}>{f}</Badge>
        ))}
        {field.hasActions && <Badge tone="warning">{t('forms.actions')}</Badge>}
        {field.pages.length > 0 && <span>{t('forms.pagesShort', { pages: field.pages.join(', ') })}</span>}
        {field.objectRef && <code>{field.objectRef} R</code>}
      </>
    ),
    children: field.children.length ? field.children.map(toNode) : undefined,
  };
}
