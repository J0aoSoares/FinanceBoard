import { Button, Group, Select } from '@mantine/core';
import { IconFilterOff } from '@tabler/icons-react';
import { CardSelect } from '../../components/fields/CardSelect';
import { CategorySelect } from '../../components/fields/CategorySelect';
import { PaymentMethodSelect } from '../../components/fields/PaymentMethodSelect';
import { SupplierSelect } from '../../components/fields/SupplierSelect';
import { useGlobalFilters } from '../../hooks/use-global-filters';
import { STATUS_LABELS, type EffectiveStatus } from '../../api/types';

const statusOptions = (Object.keys(STATUS_LABELS) as EffectiveStatus[]).map(
  (status) => ({ value: status, label: STATUS_LABELS[status] }),
);

export function BillsFilters() {
  const { global, screen, setFilter, clearScreenFilters, hasScreenFilters } =
    useGlobalFilters();

  return (
    <Group gap="sm" align="flex-end" wrap="wrap">
      <CategorySelect
        size="xs"
        w={190}
        value={screen.categoryId ?? null}
        onChange={(value) => setFilter('categoryId', value)}
      />
      <SupplierSelect
        size="xs"
        w={210}
        value={screen.supplierId ?? null}
        onChange={(value) => setFilter('supplierId', value)}
      />
      <Select
        label="Situação"
        size="xs"
        w={150}
        clearable
        placeholder="Todas"
        data={statusOptions}
        value={screen.status ?? null}
        onChange={(value) => setFilter('status', value)}
      />
      <PaymentMethodSelect
        label="Forma"
        size="xs"
        w={190}
        clearable
        includeInactive
        withNotInformed
        placeholder="Todas"
        value={screen.paymentMethodId ?? null}
        onChange={(value) => setFilter('paymentMethodId', value)}
      />
      <CardSelect
        size="xs"
        w={210}
        placeholder="Todos os cartões"
        companyId={global.companyId}
        value={screen.cardId ?? null}
        onChange={(value) => setFilter('cardId', value)}
      />
      {hasScreenFilters && (
        <Button
          size="xs"
          variant="subtle"
          color="gray"
          leftSection={<IconFilterOff size={15} />}
          onClick={clearScreenFilters}
        >
          Limpar
        </Button>
      )}
    </Group>
  );
}
