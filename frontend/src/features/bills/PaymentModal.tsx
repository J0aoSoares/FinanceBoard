import { Button, Divider, Group, Modal, Stack, Text } from '@mantine/core';
import { useState } from 'react';
import { DateField } from '../../components/fields/DateField';
import { MoneyText } from '../../components/display/MoneyText';
import { usePayBill } from '../../hooks/use-bills';
import { todayIsoDate } from '../../lib/date';
import type { Bill } from '../../api/types';
import { PaymentDetailsFields } from '../payments/PaymentDetailsFields';
import { usePaymentDetails } from '../payments/use-payment-details';
import { billLabel } from './bill-form';

interface PaymentModalProps {
  bill: Bill;
  onClose: () => void;
}

export function PaymentModal({ bill, onClose }: PaymentModalProps) {
  const [paymentDate, setPaymentDate] = useState<string | null>(todayIsoDate());
  const details = usePaymentDetails(bill.plannedPaymentMethodId);
  const payBill = usePayBill();

  const submit = () => {
    if (!details.attempt() || !paymentDate) {
      return;
    }
    payBill.mutate(
      { id: bill.id, paymentDate, details: details.build() },
      { onSuccess: () => onClose() },
    );
  };

  return (
    <Modal opened onClose={onClose} title="Registrar pagamento" centered>
      <Stack gap="md">
        <Stack gap={2}>
          <Text size="sm" fw={500}>
            {billLabel(bill)} — {bill.supplier.name}
          </Text>
          <Text size="xs" c="dimmed">
            Valor a pagar
          </Text>
          <MoneyText value={bill.amount} strong withSymbol />
        </Stack>

        <DateField
          label="Data do pagamento"
          withAsterisk
          clearable={false}
          value={paymentDate}
          onChange={setPaymentDate}
          error={paymentDate ? null : 'Informe a data do pagamento'}
        />
        <Divider />
        <PaymentDetailsFields
          direction="outflow"
          companyId={bill.companyId}
          value={details.value}
          onChange={details.onChange}
          errors={details.errors}
        />

        <Group justify="flex-end" gap="xs">
          <Button
            variant="default"
            onClick={onClose}
            disabled={payBill.isPending}
          >
            Cancelar
          </Button>
          <Button
            onClick={submit}
            loading={payBill.isPending}
            disabled={!paymentDate}
          >
            Confirmar pagamento
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
