import { Group, Stack, Text } from '@mantine/core';
import { MoneyText } from '../../components/display/MoneyText';
import { PaymentMethodIcon } from '../../components/display/PaymentMethodLabel';
import tableClasses from '../../components/display/DataTable.module.css';
import type { CashflowMethodRow, CashflowTotals } from '../../api/types';

interface CashflowMethodTableProps {
  rows: CashflowMethodRow[];
  totals: CashflowTotals;
}

export function CashflowMethodTable({
  rows,
  totals,
}: CashflowMethodTableProps) {
  return (
    <Stack gap={4}>
      <Text fw={600} size="sm">
        Entradas e saídas por forma de pagamento no período
      </Text>
      <div className={tableClasses.wrapper}>
        <table className={tableClasses.table}>
          <thead>
            <tr>
              <th>Forma</th>
              <th className={tableClasses.numeric}>Entradas</th>
              <th className={tableClasses.numeric}>Saídas</th>
              <th className={tableClasses.numeric}>Saldo</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <td>
                  <Group gap={6} wrap="nowrap">
                    {row.type && <PaymentMethodIcon type={row.type} />}
                    <Text size="sm" c={row.type ? undefined : 'dimmed'}>
                      {row.label}
                    </Text>
                  </Group>
                </td>
                <td className={tableClasses.numeric}>
                  <MoneyText value={row.inflow} tone="inflow" />
                </td>
                <td className={tableClasses.numeric}>
                  <MoneyText value={row.outflow} tone="outflow" />
                </td>
                <td className={tableClasses.numeric}>
                  <MoneyText value={row.balance} strong />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className={tableClasses.footer}>
              <td>Total</td>
              <td className={tableClasses.numeric}>
                <MoneyText value={totals.inflow} tone="inflow" strong />
              </td>
              <td className={tableClasses.numeric}>
                <MoneyText value={totals.outflow} tone="outflow" strong />
              </td>
              <td className={tableClasses.numeric}>
                <MoneyText value={totals.balance} strong />
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Stack>
  );
}
