import {
  Alert,
  Collapse,
  Group,
  Paper,
  Stack,
  Text,
  UnstyledButton,
} from '@mantine/core';
import {
  IconAlertTriangle,
  IconChevronDown,
  IconChevronRight,
} from '@tabler/icons-react';
import { useMemo, useState } from 'react';
import { MoneyText } from '../../components/display/MoneyText';
import tableClasses from '../../components/display/DataTable.module.css';
import { CardSelect } from '../../components/fields/CardSelect';
import { useCardSpendingReport } from '../../hooks/use-reports';
import { useReportFilters } from '../../hooks/use-report-filters';
import { csvMoney, downloadCsv, reportFileName } from '../../lib/csv';
import { formatDate, formatMonth } from '../../lib/date';
import { ApiError } from '../../lib/http';
import { cardLabel } from '../../lib/payment-methods';
import {
  CARD_BRAND_LABELS,
  type CardSpendingMonth,
  type CardSpendingReport,
} from '../../api/types';
import { nfLabel } from '../bills/bill-form';
import { ReportEmptyState } from './ReportEmptyState';
import { ReportHeader } from './ReportHeader';
import { ReportSkeleton } from './ReportSkeleton';

const countLabel = (count: number) =>
  count === 1 ? '1 lançamento' : `${count} lançamentos`;

const buildCsvRows = (report: CardSpendingReport) => [
  [
    'Cartão',
    'Empresa',
    'Mês',
    'Pagamento',
    'Fornecedor',
    'Descrição',
    'NF',
    'Obra',
    'Parcelas',
    'Observação',
    'Valor',
  ],
  ...report.cards.flatMap((row) =>
    row.months.flatMap((month) =>
      month.entries.map((entry) => [
        cardLabel(row.card),
        row.card.company.legalName,
        formatMonth(month.month),
        formatDate(entry.paymentDate),
        entry.supplierName,
        entry.description,
        nfLabel(entry.documentNumber),
        entry.projectName ?? '',
        entry.cardInstallments ?? '',
        entry.paymentNote ?? '',
        csvMoney(entry.amount),
      ]),
    ),
  ),
  ['Total', '', '', '', '', '', '', '', '', '', csvMoney(report.total)],
];

function MonthRow({ month }: { month: CardSpendingMonth }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <tr>
        <td>
          <UnstyledButton
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
          >
            <Group gap={6} wrap="nowrap">
              {open ? (
                <IconChevronDown size={15} />
              ) : (
                <IconChevronRight size={15} />
              )}
              <Text size="sm">{formatMonth(month.month)}</Text>
            </Group>
          </UnstyledButton>
        </td>
        <td>{countLabel(month.count)}</td>
        <td className={tableClasses.numeric}>
          <MoneyText value={month.total} tone="outflow" strong />
        </td>
      </tr>
      <tr>
        <td colSpan={3} style={{ padding: 0, borderBottom: 0 }}>
          <Collapse expanded={open}>
            <table className={tableClasses.table}>
              <thead>
                <tr>
                  <th>Pagamento</th>
                  <th>Fornecedor</th>
                  <th>Descrição</th>
                  <th>Parcelas</th>
                  <th>Observação</th>
                  <th className={tableClasses.numeric}>Valor</th>
                </tr>
              </thead>
              <tbody>
                {month.entries.map((entry) => (
                  <tr key={entry.id}>
                    <td>{formatDate(entry.paymentDate)}</td>
                    <td>{entry.supplierName}</td>
                    <td>
                      {entry.description}
                      <span className={tableClasses.secondary}>
                        {nfLabel(entry.documentNumber)}
                        {entry.projectName ? ` · ${entry.projectName}` : ''}
                      </span>
                    </td>
                    <td>
                      {entry.cardInstallments
                        ? `${entry.cardInstallments}x`
                        : '—'}
                    </td>
                    <td>{entry.paymentNote ?? '—'}</td>
                    <td className={tableClasses.numeric}>
                      <MoneyText value={entry.amount} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Collapse>
        </td>
      </tr>
    </>
  );
}

export function CardSpendingReportPage() {
  const { filters, periodError } = useReportFilters();
  const [cardId, setCardId] = useState<string | null>(null);

  const spendingFilters = useMemo(
    () =>
      filters
        ? {
            from: filters.from,
            to: filters.to,
            companyId: filters.companyId,
            cardId: cardId ?? undefined,
          }
        : null,
    [filters, cardId],
  );
  const { data, isLoading, isError, error, isFetching } =
    useCardSpendingReport(spendingFilters);

  const echo = data
    ? {
        regime: 'cash' as const,
        from: data.from,
        to: data.to,
        consolidated: !filters?.companyId,
      }
    : undefined;

  const handleExport = () => {
    if (data) {
      downloadCsv(
        reportFileName('gastos-por-cartao', data.from, data.to, 'cash'),
        buildCsvRows(data),
      );
    }
  };

  return (
    <Stack gap="md">
      <ReportHeader
        title="Gastos por cartão"
        report={echo}
        onExport={handleExport}
        exportDisabled={!data || data.count === 0}
      />

      <Group justify="space-between" align="flex-end" wrap="wrap">
        <Text size="xs" c="dimmed">
          Boletos e despesas pagos com cartão, pelo mês da data de pagamento —
          use para conferir com a fatura do cartão.
        </Text>
        <CardSelect
          size="xs"
          w={260}
          placeholder="Todos os cartões"
          companyId={filters?.companyId}
          value={cardId}
          onChange={setCardId}
        />
      </Group>

      {periodError ? null : isError ? (
        <Alert
          color="red"
          variant="light"
          icon={<IconAlertTriangle size={18} />}
          title="Não foi possível gerar o relatório"
        >
          {error instanceof ApiError
            ? error.messages.join(' ')
            : 'Erro inesperado'}
        </Alert>
      ) : isLoading || !data ? (
        <ReportSkeleton rows={4} />
      ) : data.count === 0 ? (
        <ReportEmptyState
          from={data.from}
          to={data.to}
          regime="cash"
          subject="gasto com cartão"
        />
      ) : (
        <Stack gap="md">
          <Group justify="flex-end">
            <Text size="sm">
              {countLabel(data.count)} · total{' '}
              <MoneyText value={data.total} tone="outflow" strong withSymbol />
            </Text>
          </Group>
          {data.cards.map((row) => (
            <Paper key={row.card.id} withBorder radius="md" p="sm">
              <Stack gap="xs">
                <Group justify="space-between" align="flex-start">
                  <Stack gap={0}>
                    <Text fw={600}>{cardLabel(row.card)}</Text>
                    <Text size="xs" c="dimmed">
                      {CARD_BRAND_LABELS[row.card.brand]} ·{' '}
                      {row.card.issuerBank.name} · {row.card.company.legalName}
                      {row.card.isActive ? '' : ' · inativo'}
                    </Text>
                  </Stack>
                  <Stack gap={0} align="flex-end">
                    <MoneyText
                      value={row.total}
                      tone="outflow"
                      strong
                      withSymbol
                    />
                    <Text size="xs" c="dimmed">
                      {countLabel(row.count)}
                    </Text>
                  </Stack>
                </Group>
                <div className={tableClasses.wrapper}>
                  <table className={tableClasses.table}>
                    <thead>
                      <tr>
                        <th>Mês</th>
                        <th>Lançamentos</th>
                        <th className={tableClasses.numeric}>Total gasto</th>
                      </tr>
                    </thead>
                    <tbody>
                      {row.months.map((month) => (
                        <MonthRow key={month.month} month={month} />
                      ))}
                    </tbody>
                  </table>
                </div>
              </Stack>
            </Paper>
          ))}
          {isFetching && (
            <Text size="xs" c="dimmed">
              Atualizando…
            </Text>
          )}
        </Stack>
      )}
    </Stack>
  );
}
