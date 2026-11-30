import { Button, Group, Stack, Text } from '@mantine/core';
import { useState } from 'react';
import { IconPlus } from '@tabler/icons-react';
import { QueryBoundary } from '../../components/display/QueryBoundary';
import { ReceivablesFilters } from './ReceivablesFilters';
import { ReceivablesTable } from './ReceivablesTable';
import { useReceivableDialogs } from './use-receivable-dialogs';
import { AssignPaymentMethodModal } from '../payments/AssignPaymentMethodModal';
import { PaymentMethodTotalsPanel } from '../payments/PaymentMethodTotalsPanel';
import {
  useReceivablePaymentMethodTotals,
  useReceivables,
} from '../../hooks/use-receivables';
import { useGlobalFilters } from '../../hooks/use-global-filters';
import { useAuth } from '../../auth/use-auth';
import { formatMonth } from '../../lib/date';
import type { ReceivableFilters } from '../../api/types';

export function ReceivablesPage() {
  const { global, screen } = useGlobalFilters();
  const { canWrite, isAdmin } = useAuth();
  const [assigning, setAssigning] = useState(false);
  const { openNew, tableHandlers, dialogs } = useReceivableDialogs({
    defaultCompanyId: global.companyId,
  });

  const filters: ReceivableFilters = {
    companyId: global.companyId,
    month: global.month,
    dateBasis: 'competence',
    projectId: screen.projectId,
    clientId: screen.clientId,
    status: screen.status,
    paymentMethodId: screen.paymentMethodId,
  };
  const { data, isLoading, isError, error, isFetching } =
    useReceivables(filters);
  const totals = useReceivablePaymentMethodTotals(filters);
  const withoutMethod = (data ?? [])
    .filter(
      (receivable) =>
        receivable.status === 'PAID' && !receivable.paymentMethodId,
    )
    .map((receivable) => receivable.id);

  return (
    <Stack gap="lg" p="lg">
      <Group justify="space-between" align="flex-end">
        <Text size="sm" c="dimmed">
          Contas a Receber · competência {formatMonth(global.month)}
          {global.companyId ? '' : ' · consolidado'}
        </Text>
        {canWrite && (
          <Button leftSection={<IconPlus size={16} />} onClick={openNew}>
            Nova NF de serviço
          </Button>
        )}
      </Group>

      <ReceivablesFilters />

      <QueryBoundary
        isLoading={isLoading}
        isError={isError}
        error={error}
        errorTitle="Não foi possível carregar as contas a receber"
      >
        <Stack gap="xs">
          <ReceivablesTable receivables={data ?? []} {...tableHandlers} />
          <PaymentMethodTotalsPanel
            title="Líquido por forma de recebimento"
            tone="inflow"
            totals={totals.data}
            onAssign={
              isAdmin && withoutMethod.length > 0
                ? () => setAssigning(true)
                : undefined
            }
          />
          {isFetching && (
            <Text size="xs" c="dimmed">
              Atualizando…
            </Text>
          )}
        </Stack>
      </QueryBoundary>

      {dialogs}
      {assigning && (
        <AssignPaymentMethodModal
          entity="receivable"
          ids={withoutMethod}
          companyId={global.companyId ?? null}
          onClose={() => setAssigning(false)}
        />
      )}
    </Stack>
  );
}
