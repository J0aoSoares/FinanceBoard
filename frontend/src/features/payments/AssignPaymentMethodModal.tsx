import { Alert, Button, Group, Modal, Stack, Text } from '@mantine/core';
import { IconInfoCircle } from '@tabler/icons-react';
import type { PaymentEntity } from '../../api/types';
import { useAssignPaymentMethod } from '../../hooks/use-payment-methods';
import { PaymentDetailsFields } from './PaymentDetailsFields';
import { usePaymentDetails } from './use-payment-details';

interface AssignPaymentMethodModalProps {
  entity: PaymentEntity;
  ids: string[];
  companyId: string | null;
  onClose: () => void;
}

export function AssignPaymentMethodModal({
  entity,
  ids,
  companyId,
  onClose,
}: AssignPaymentMethodModalProps) {
  const details = usePaymentDetails();
  const assign = useAssignPaymentMethod();
  const direction = entity === 'bill' ? 'outflow' : 'inflow';

  const submit = () => {
    if (!details.attempt() || ids.length === 0) {
      return;
    }
    assign.mutate(
      { entity, ids, ...details.build() },
      { onSuccess: () => onClose() },
    );
  };

  return (
    <Modal
      opened
      onClose={onClose}
      title="Atribuir forma de pagamento"
      centered
    >
      <Stack gap="md">
        <Alert color="blue" variant="light" icon={<IconInfoCircle size={18} />}>
          <Text size="sm">
            {ids.length === 1
              ? '1 lançamento pago sem forma informada, dos listados com os filtros atuais,'
              : `${ids.length} lançamentos pagos sem forma informada, dos listados com os filtros atuais,`}{' '}
            receberá a forma abaixo. A data do pagamento não muda.
          </Text>
        </Alert>
        <PaymentDetailsFields
          direction={direction}
          companyId={companyId}
          value={details.value}
          onChange={details.onChange}
          errors={details.errors}
        />
        <Group justify="flex-end" gap="xs">
          <Button
            variant="default"
            onClick={onClose}
            disabled={assign.isPending}
          >
            Cancelar
          </Button>
          <Button
            onClick={submit}
            loading={assign.isPending}
            disabled={ids.length === 0}
          >
            Atribuir
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
