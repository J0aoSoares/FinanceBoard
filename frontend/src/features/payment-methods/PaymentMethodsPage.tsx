import { Badge, Stack, Switch, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
import {
  DataTable,
  type DataTableColumn,
} from '../../components/display/DataTable';
import { QueryBoundary } from '../../components/display/QueryBoundary';
import { PaymentMethodIcon } from '../../components/display/PaymentMethodLabel';
import {
  usePaymentMethods,
  useUpdatePaymentMethod,
} from '../../hooks/use-payment-methods';
import { PAYMENT_METHOD_RULES } from '../../lib/payment-methods';
import type { PaymentMethod } from '../../api/types';

function describeRule(method: PaymentMethod) {
  const rule = PAYMENT_METHOD_RULES[method.type];
  const parts = [
    rule.bank === 'required'
      ? 'banco obrigatório'
      : rule.bank === 'optional'
        ? 'banco opcional'
        : 'sem banco',
  ];
  if (rule.cardType) {
    parts.push(
      rule.cardType === 'CREDIT' ? 'cartão de crédito' : 'cartão de débito',
    );
  }
  if (rule.installments) {
    parts.push('parcelas');
  }
  if (rule.checkNumber) {
    parts.push('nº do cheque');
  }
  if (!rule.directions.includes('inflow')) {
    parts.push('só pagamentos');
  }
  return parts.join(' · ');
}

function NameCell({ method }: { method: PaymentMethod }) {
  const update = useUpdatePaymentMethod();
  const [name, setName] = useState(method.name);
  const save = () => {
    const trimmed = name.trim();
    if (trimmed === '' || trimmed === method.name) {
      setName(method.name);
      return;
    }
    update.mutate({ id: method.id, input: { name: trimmed } });
  };
  return (
    <TextInput
      size="xs"
      aria-label={`Nome de ${method.name}`}
      leftSection={<PaymentMethodIcon type={method.type} />}
      value={name}
      maxLength={60}
      disabled={update.isPending}
      onChange={(event) => setName(event.currentTarget.value)}
      onBlur={save}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur();
        }
      }}
    />
  );
}

function ActiveCell({ method }: { method: PaymentMethod }) {
  const update = useUpdatePaymentMethod();
  return (
    <Switch
      size="sm"
      aria-label={`Ativar ${method.name}`}
      checked={method.isActive}
      disabled={update.isPending}
      onChange={(event) =>
        update.mutate({
          id: method.id,
          input: { isActive: event.currentTarget.checked },
        })
      }
    />
  );
}

export function PaymentMethodsPage() {
  const { data, isLoading, isError, error } = usePaymentMethods();
  const methods = data ?? [];

  const columns: DataTableColumn<PaymentMethod>[] = [
    {
      key: 'name',
      header: 'Nome',
      render: (method) => <NameCell key={method.name} method={method} />,
    },
    {
      key: 'rule',
      header: 'Campos pedidos no pagamento',
      render: (method) => (
        <Text size="sm" c="dimmed">
          {describeRule(method)}
        </Text>
      ),
    },
    {
      key: 'status',
      header: 'Situação',
      render: (method) =>
        method.isActive ? (
          <Badge variant="light" color="green">
            Ativa
          </Badge>
        ) : (
          <Badge variant="light" color="gray">
            Inativa
          </Badge>
        ),
    },
    {
      key: 'active',
      header: 'Ativa',
      render: (method) => <ActiveCell method={method} />,
    },
  ];

  return (
    <Stack gap="lg" p="lg">
      <Text size="sm" c="dimmed">
        Forma inativa some dos seletores de pagamento, mas continua aparecendo
        nos lançamentos já registrados com ela. O tipo de cada forma define os
        campos pedidos e não pode ser alterado.
      </Text>

      <QueryBoundary
        isLoading={isLoading}
        isError={isError}
        error={error}
        errorTitle="Não foi possível carregar as formas de pagamento"
      >
        <DataTable
          columns={columns}
          items={methods}
          rowKey={(method) => method.id}
          emptyMessage="Nenhuma forma de pagamento cadastrada."
          footer={`${methods.filter((method) => method.isActive).length} de ${methods.length} formas ativas`}
        />
      </QueryBoundary>
    </Stack>
  );
}
