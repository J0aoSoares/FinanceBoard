import { Grid, NumberInput, TextInput, Textarea } from '@mantine/core';
import { BankSelect } from '../../components/fields/BankSelect';
import { CardSelect } from '../../components/fields/CardSelect';
import { PaymentMethodSelect } from '../../components/fields/PaymentMethodSelect';
import { useCards, usePaymentMethods } from '../../hooks/use-payment-methods';
import {
  MAX_CARD_INSTALLMENTS,
  MIN_CARD_INSTALLMENTS,
  findMethod,
  ruleOf,
  withMethod,
  type PaymentDetailsValues,
  type PaymentDirection,
} from '../../lib/payment-methods';

interface PaymentDetailsFieldsProps {
  value: PaymentDetailsValues;
  onChange: (value: PaymentDetailsValues) => void;
  errors?: Partial<Record<keyof PaymentDetailsValues, string>>;
  direction: PaymentDirection;
  companyId: string | null;
}

export function PaymentDetailsFields({
  value,
  onChange,
  errors = {},
  direction,
  companyId,
}: PaymentDetailsFieldsProps) {
  const { data: methods } = usePaymentMethods();
  const { data: cards } = useCards({ companyId: companyId ?? undefined });
  const method = findMethod(methods, value.paymentMethodId);
  const rule = ruleOf(method);
  const set = (patch: Partial<PaymentDetailsValues>) =>
    onChange({ ...value, ...patch });

  const changeMethod = (id: string | null) =>
    onChange(withMethod(value, findMethod(methods, id), method));

  const changeCard = (cardId: string | null) => {
    const card = cards?.find((item) => item.id === cardId);
    set({
      cardId,
      ...(rule?.bank === 'required' && !value.bankId && card
        ? { bankId: card.issuerBankId }
        : {}),
    });
  };

  return (
    <Grid gap="sm">
      <Grid.Col span={12}>
        <PaymentMethodSelect
          withAsterisk
          direction={direction}
          value={value.paymentMethodId}
          onChange={changeMethod}
          error={errors.paymentMethodId}
        />
      </Grid.Col>

      {rule?.cardType && (
        <Grid.Col span={{ base: 12, sm: rule.installments ? 8 : 12 }}>
          <CardSelect
            withAsterisk
            activeOnly
            companyId={companyId}
            type={rule.cardType}
            value={value.cardId}
            onChange={changeCard}
            error={errors.cardId}
            description={
              companyId ? undefined : 'Escolha a empresa para ver os cartões'
            }
          />
        </Grid.Col>
      )}
      {rule?.installments && (
        <Grid.Col span={{ base: 12, sm: 4 }}>
          <NumberInput
            label="Parcelas"
            description="Só informativo"
            min={MIN_CARD_INSTALLMENTS}
            max={MAX_CARD_INSTALLMENTS}
            allowDecimal={false}
            allowNegative={false}
            clampBehavior="strict"
            value={value.cardInstallments}
            onChange={(next) =>
              set({ cardInstallments: typeof next === 'number' ? next : 1 })
            }
            error={errors.cardInstallments}
          />
        </Grid.Col>
      )}

      {rule && rule.bank !== 'forbidden' && (
        <Grid.Col span={{ base: 12, sm: rule.checkNumber ? 7 : 12 }}>
          <BankSelect
            withAsterisk={rule.bank === 'required'}
            description={
              rule.bank === 'optional'
                ? 'Opcional'
                : direction === 'inflow'
                  ? 'Banco em que o valor entrou'
                  : 'Banco de onde o valor saiu'
            }
            value={value.bankId}
            onChange={(bankId) => set({ bankId })}
            error={errors.bankId}
          />
        </Grid.Col>
      )}
      {rule?.checkNumber && (
        <Grid.Col span={{ base: 12, sm: 5 }}>
          <TextInput
            label="Número do cheque"
            description="Opcional"
            maxLength={30}
            value={value.checkNumber}
            onChange={(event) =>
              set({ checkNumber: event.currentTarget.value })
            }
          />
        </Grid.Col>
      )}

      {rule && (
        <Grid.Col span={12}>
          <Textarea
            label="Observação"
            description="Opcional — ex.: código da transação PIX"
            autosize
            minRows={1}
            maxRows={4}
            maxLength={500}
            value={value.paymentNote}
            onChange={(event) =>
              set({ paymentNote: event.currentTarget.value })
            }
          />
        </Grid.Col>
      )}
    </Grid>
  );
}
