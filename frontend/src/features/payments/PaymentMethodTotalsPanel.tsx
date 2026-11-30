import { Button, Group, Paper, SimpleGrid, Stack, Text } from '@mantine/core';
import { IconListCheck } from '@tabler/icons-react';
import { MoneyText } from '../../components/display/MoneyText';
import { PaymentMethodIcon } from '../../components/display/PaymentMethodLabel';
import type { PaymentMethodTotals } from '../../api/types';
import { NOT_INFORMED_FILTER } from '../../lib/payment-methods';

interface PaymentMethodTotalsPanelProps {
  totals: PaymentMethodTotals | undefined;
  tone: 'inflow' | 'outflow';
  title: string;
  onAssign?: () => void;
}

const countLabel = (count: number) =>
  count === 1 ? '1 lançamento' : `${count} lançamentos`;

export function PaymentMethodTotalsPanel({
  totals,
  tone,
  title,
  onAssign,
}: PaymentMethodTotalsPanelProps) {
  if (!totals || totals.groups.length === 0) {
    return null;
  }
  return (
    <Paper
      px="md"
      py="sm"
      style={{
        borderBottom: 'var(--fb-border-width) solid var(--fb-border)',
      }}
    >
      <Stack gap="xs">
        <Group justify="space-between" align="center">
          <Text size="sm">{title}</Text>
          <Text size="sm">
            Total{' '}
            <MoneyText value={totals.total} tone={tone} strong withSymbol />
          </Text>
        </Group>
        <SimpleGrid cols={{ base: 1, xs: 2, md: 4 }} spacing="xs">
          {totals.groups.map((group) => (
            <Group
              key={group.key}
              gap="xs"
              wrap="nowrap"
              justify="space-between"
              align="flex-start"
            >
              <Group gap={6} wrap="nowrap">
                {group.type && <PaymentMethodIcon type={group.type} />}
                <Stack gap={0}>
                  <Text size="sm" c={group.type ? undefined : 'dimmed'}>
                    {group.label}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {countLabel(group.count)}
                  </Text>
                </Stack>
              </Group>
              <MoneyText value={group.total} />
            </Group>
          ))}
        </SimpleGrid>
        {onAssign &&
          totals.groups.some((group) => group.key === NOT_INFORMED_FILTER) && (
            <Group justify="flex-end">
              <Button
                size="xs"
                variant="light"
                leftSection={<IconListCheck size={15} />}
                onClick={onAssign}
              >
                Atribuir forma aos sem forma informada
              </Button>
            </Group>
          )}
      </Stack>
    </Paper>
  );
}
