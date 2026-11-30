import { Button, Group, Select } from '@mantine/core';
import { IconFilterOff } from '@tabler/icons-react';
import { ProjectSelect } from '../../components/fields/ProjectSelect';
import { useGlobalFilters } from '../../hooks/use-global-filters';
import { ClientSelect } from '../../components/fields/ClientSelect';
import { PaymentMethodSelect } from '../../components/fields/PaymentMethodSelect';
import { STATUS_LABELS, type EffectiveStatus } from '../../api/types';

const statusOptions = (Object.keys(STATUS_LABELS) as EffectiveStatus[]).map(
  (status) => ({ value: status, label: STATUS_LABELS[status] }),
);

export function ReceivablesFilters() {
  const { screen, setFilter, clearScreenFilters } = useGlobalFilters();
  const hasFilters = Boolean(
    screen.projectId ||
    screen.clientId ||
    screen.paymentMethodId ||
    screen.status,
  );

  return (
    <Group gap="sm" align="flex-end" wrap="wrap">
      <ProjectSelect
        size="xs"
        w={220}
        placeholder="Todas as obras"
        value={screen.projectId ?? null}
        onChange={(value) => setFilter('projectId', value)}
      />
      <ClientSelect
        label="Tomador"
        size="xs"
        w={220}
        placeholder="Todos os tomadores"
        value={screen.clientId ?? null}
        onChange={(value) => setFilter('clientId', value)}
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
      {hasFilters && (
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
