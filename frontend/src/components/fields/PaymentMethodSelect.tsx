import { Group, Select, Text, type SelectProps } from '@mantine/core';
import { usePaymentMethods } from '../../hooks/use-payment-methods';
import {
  NOT_INFORMED_FILTER,
  NOT_INFORMED_LABEL,
  selectableMethods,
  type PaymentDirection,
} from '../../lib/payment-methods';
import { PaymentMethodIcon } from '../display/PaymentMethodLabel';
import type { PaymentMethodType } from '../../api/types';

interface PaymentMethodSelectProps extends Omit<
  SelectProps,
  'data' | 'value' | 'onChange'
> {
  value: string | null;
  onChange: (value: string | null) => void;
  direction?: PaymentDirection;
  includeInactive?: boolean;
  withNotInformed?: boolean;
}

export function PaymentMethodSelect({
  value,
  onChange,
  direction,
  includeInactive = false,
  withNotInformed = false,
  ...props
}: PaymentMethodSelectProps) {
  const { data, isLoading } = usePaymentMethods();
  const methods = direction
    ? selectableMethods(data, direction, value)
    : (data ?? []).filter(
        (method) => includeInactive || method.isActive || method.id === value,
      );
  const typeOf = new Map<string, PaymentMethodType>(
    methods.map((method) => [method.id, method.type]),
  );
  const options = [
    ...methods.map((method) => ({
      value: method.id,
      label: method.isActive ? method.name : `${method.name} (inativa)`,
    })),
    ...(withNotInformed
      ? [{ value: NOT_INFORMED_FILTER, label: NOT_INFORMED_LABEL }]
      : []),
  ];

  return (
    <Select
      label="Forma de pagamento"
      placeholder="Selecione a forma"
      data={options}
      disabled={isLoading || props.disabled}
      value={value}
      onChange={onChange}
      renderOption={({ option }) => {
        const type = typeOf.get(option.value);
        return (
          <Group gap="xs" wrap="nowrap">
            {type ? <PaymentMethodIcon type={type} /> : null}
            <Text size="sm">{option.label}</Text>
          </Group>
        );
      }}
      {...props}
    />
  );
}
