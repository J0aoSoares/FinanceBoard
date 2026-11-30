import { Group, Stack, Text } from '@mantine/core';
import { MoneyText } from '../../components/display/MoneyText';
import { QueryBoundary } from '../../components/display/QueryBoundary';
import tableClasses from '../../components/display/DataTable.module.css';
import { useBankTotalsReport } from '../../hooks/use-reports';
import { formatMonth } from '../../lib/date';

interface BankTotalsSectionProps {
  month: string;
  companyId?: string;
  projectId?: string;
}

export function BankTotalsSection({
  month,
  companyId,
  projectId,
}: BankTotalsSectionProps) {
  const report = useBankTotalsReport({
    from: month,
    to: month,
    companyId,
    projectId,
  });

  return (
    <Stack gap={4}>
      <Group justify="space-between" align="baseline">
        <Text fw={600} size="sm">
          Movimento por banco
        </Text>
        <Text size="xs" c="dimmed">
          Pagos e recebidos em {formatMonth(month)}, em todas as formas com
          banco — confira com o extrato
        </Text>
      </Group>
      <QueryBoundary
        isLoading={report.isLoading}
        isError={report.isError}
        error={report.error}
        errorTitle="Não foi possível carregar o movimento por banco"
      >
        <div className={tableClasses.wrapper}>
          {!report.data || report.data.banks.length === 0 ? (
            <p className={tableClasses.empty}>
              Nenhum pagamento ou recebimento com banco no período.
            </p>
          ) : (
            <table className={tableClasses.table}>
              <thead>
                <tr>
                  <th>Banco</th>
                  <th className={tableClasses.numeric}>NFs de serviço</th>
                  <th className={tableClasses.numeric}>Faturas</th>
                  <th className={tableClasses.numeric}>Caução devolvida</th>
                  <th className={tableClasses.numeric}>Entradas</th>
                  <th className={tableClasses.numeric}>Saídas (boletos)</th>
                  <th className={tableClasses.numeric}>Saldo</th>
                </tr>
              </thead>
              <tbody>
                {report.data.banks.map((bank) => (
                  <tr key={bank.bankId}>
                    <td>
                      {bank.bankName}
                      <span className={tableClasses.secondary}>
                        {bank.bankCode}
                      </span>
                    </td>
                    <td className={tableClasses.numeric}>
                      <MoneyText value={bank.receivables} />
                    </td>
                    <td className={tableClasses.numeric}>
                      <MoneyText value={bank.projectBillings} />
                    </td>
                    <td className={tableClasses.numeric}>
                      <MoneyText value={bank.retainageReleases} />
                    </td>
                    <td className={tableClasses.numeric}>
                      <MoneyText value={bank.inflow} tone="inflow" strong />
                    </td>
                    <td className={tableClasses.numeric}>
                      <MoneyText value={bank.outflow} tone="outflow" strong />
                    </td>
                    <td className={tableClasses.numeric}>
                      <MoneyText value={bank.balance} strong />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className={tableClasses.footer}>
                  <td colSpan={4}>Total</td>
                  <td className={tableClasses.numeric}>
                    <MoneyText
                      value={report.data.totals.inflow}
                      tone="inflow"
                      strong
                    />
                  </td>
                  <td className={tableClasses.numeric}>
                    <MoneyText
                      value={report.data.totals.outflow}
                      tone="outflow"
                      strong
                    />
                  </td>
                  <td className={tableClasses.numeric}>
                    <MoneyText value={report.data.totals.balance} strong />
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </QueryBoundary>
    </Stack>
  );
}
