import {
  Alert,
  Button,
  Center,
  Group,
  Loader,
  Stack,
  Text,
} from '@mantine/core';
import { modals } from '@mantine/modals';
import {
  IconAlertTriangle,
  IconFileImport,
  IconPlus,
} from '@tabler/icons-react';
import { useState } from 'react';
import { BillsFilters } from './BillsFilters';
import { BillsTable } from './BillsTable';
import { BillFormModal } from './BillFormModal';
import { NfeImportModal } from './NfeImportModal';
import { PaymentModal } from './PaymentModal';
import { AssignPaymentMethodModal } from '../payments/AssignPaymentMethodModal';
import { PaymentMethodTotalsPanel } from '../payments/PaymentMethodTotalsPanel';
import { billLabel, nfLabel } from './bill-form';
import {
  useBillPaymentMethodTotals,
  useBills,
  useDeleteBill,
  useDeleteBillGroup,
  useReversePayment,
} from '../../hooks/use-bills';
import { useGlobalFilters } from '../../hooks/use-global-filters';
import { useAuth } from '../../auth/use-auth';
import { ApiError } from '../../lib/http';
import { formatMonth } from '../../lib/date';
import type { Bill, BillFilters, BillGroupSummary } from '../../api/types';

type FormState = { open: false } | { open: true; bill: Bill | null };

export function BillsPage() {
  const { global, screen } = useGlobalFilters();
  const { canWrite, isAdmin } = useAuth();
  const [assigning, setAssigning] = useState(false);
  const [importingNfe, setImportingNfe] = useState(false);
  const [formState, setFormState] = useState<FormState>({ open: false });
  const [payingBill, setPayingBill] = useState<Bill | null>(null);

  const filters: BillFilters = {
    companyId: global.companyId,
    month: global.month,
    dateBasis: 'due',
    categoryId: screen.categoryId,
    supplierId: screen.supplierId,
    status: screen.status,
    paymentMethodId: screen.paymentMethodId,
    cardId: screen.cardId,
  };
  const { data, isLoading, isError, error, isFetching } = useBills(filters);
  const totals = useBillPaymentMethodTotals(filters);
  const withoutMethod = (data ?? [])
    .filter((bill) => bill.status === 'PAID' && !bill.paymentMethodId)
    .map((bill) => bill.id);

  const reversePayment = useReversePayment();
  const deleteBill = useDeleteBill();
  const deleteBillGroup = useDeleteBillGroup();

  const confirmReverse = (bill: Bill) =>
    modals.openConfirmModal({
      title: 'Estornar pagamento',
      centered: true,
      children: (
        <Text size="sm">
          O pagamento de <strong>{billLabel(bill)}</strong> será desfeito e o
          boleto voltará para pendente.
        </Text>
      ),
      labels: { confirm: 'Estornar', cancel: 'Cancelar' },
      confirmProps: { color: 'red' },
      onConfirm: () => reversePayment.mutate(bill.id),
    });

  const confirmDelete = (bill: Bill) =>
    modals.openConfirmModal({
      title: 'Excluir boleto',
      centered: true,
      children: (
        <Text size="sm">
          O boleto <strong>{billLabel(bill)}</strong> será removido
          definitivamente.
          {bill.group &&
            bill.group.billCount > 1 &&
            ` A NF tem ${bill.group.billCount} boletos; os demais continuam cadastrados.`}
        </Text>
      ),
      labels: { confirm: 'Excluir', cancel: 'Cancelar' },
      confirmProps: { color: 'red' },
      onConfirm: () => deleteBill.mutate(bill.id),
    });

  const confirmDeleteGroup = (group: BillGroupSummary, members: Bill[]) =>
    modals.openConfirmModal({
      title: 'Excluir NF',
      centered: true,
      children: (
        <Text size="sm">
          Os <strong>{group.billCount} boletos</strong> da{' '}
          <strong>{nfLabel(members[0].documentNumber)}</strong> serão removidos
          definitivamente, inclusive os que vencem em outros meses. NF com
          boleto pago não pode ser excluída.
        </Text>
      ),
      labels: { confirm: 'Excluir NF', cancel: 'Cancelar' },
      confirmProps: { color: 'red' },
      onConfirm: () => deleteBillGroup.mutate(group.id),
    });

  return (
    <Stack gap="lg" p="lg">
      <Group justify="space-between" align="flex-end">
        <Text size="sm" c="dimmed">
          {formatMonth(global.month)} · por vencimento
          {global.companyId ? '' : ' · consolidado'}
        </Text>
        {canWrite && (
          <Group gap="xs">
            <Button
              variant="default"
              leftSection={<IconFileImport size={16} />}
              onClick={() => setImportingNfe(true)}
            >
              Importar NF-e
            </Button>
            <Button
              leftSection={<IconPlus size={16} />}
              onClick={() => setFormState({ open: true, bill: null })}
            >
              Nova NF de boletos
            </Button>
          </Group>
        )}
      </Group>

      <BillsFilters />

      {isLoading ? (
        <Center h={200}>
          <Loader />
        </Center>
      ) : isError ? (
        <Alert
          color="red"
          variant="light"
          icon={<IconAlertTriangle size={18} />}
          title="Não foi possível carregar os boletos"
        >
          {error instanceof ApiError
            ? error.messages.join(' ')
            : 'Erro inesperado'}
        </Alert>
      ) : (
        <Stack gap="xs">
          <BillsTable
            bills={data ?? []}
            onPay={setPayingBill}
            onReverse={confirmReverse}
            onEdit={(bill) => setFormState({ open: true, bill })}
            onDelete={confirmDelete}
            onDeleteGroup={confirmDeleteGroup}
          />
          <PaymentMethodTotalsPanel
            title="Por forma de pagamento"
            tone="outflow"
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
      )}

      {formState.open && (
        <BillFormModal
          key={formState.bill?.id ?? 'new'}
          bill={formState.bill}
          defaultCompanyId={global.companyId}
          onClose={() => setFormState({ open: false })}
        />
      )}

      {importingNfe && (
        <NfeImportModal onClose={() => setImportingNfe(false)} />
      )}

      {assigning && (
        <AssignPaymentMethodModal
          entity="bill"
          ids={withoutMethod}
          companyId={global.companyId ?? null}
          onClose={() => setAssigning(false)}
        />
      )}

      {payingBill && (
        <PaymentModal
          key={payingBill.id}
          bill={payingBill}
          onClose={() => setPayingBill(null)}
        />
      )}
    </Stack>
  );
}
