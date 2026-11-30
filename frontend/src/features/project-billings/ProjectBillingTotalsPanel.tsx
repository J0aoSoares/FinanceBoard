import { Stack } from '@mantine/core';
import { MoneyText } from '../../components/display/MoneyText';
import type { ProjectBillingTotals } from '../../api/types';
import classes from './ProjectBillingTotalsPanel.module.css';

interface ProjectBillingTotalsPanelProps {
  totals: ProjectBillingTotals;
}

function Figure({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={classes.figure}>
      <span className={classes.label}>{label}</span>
      {children}
      {hint && <span className={classes.hint}>{hint}</span>}
    </div>
  );
}

export function ProjectBillingTotalsPanel({
  totals,
}: ProjectBillingTotalsPanelProps) {
  return (
    <Stack gap="sm">
      <div className={classes.figures}>
        <Figure
          label="Total faturado"
          hint={`${totals.billingCount} ${totals.billingCount === 1 ? 'fatura' : 'faturas'}`}
        >
          <MoneyText value={totals.invoiced} strong withSymbol />
        </Figure>
        <Figure label="Caução retida" hint="Devolvida depois pela obra">
          <MoneyText value={totals.retainage} strong withSymbol tone="muted" />
        </Figure>
        <Figure
          label="Total recebido"
          hint={`Líquido de ${totals.paidCount} ${totals.paidCount === 1 ? 'fatura paga' : 'faturas pagas'}`}
        >
          <MoneyText value={totals.received} strong withSymbol tone="inflow" />
        </Figure>
        <Figure
          label="Caução devolvida"
          hint={`${totals.releaseCount} ${totals.releaseCount === 1 ? 'devolução' : 'devoluções'} no período`}
        >
          <MoneyText
            value={totals.retainageReleased}
            strong
            withSymbol
            tone="inflow"
          />
        </Figure>
      </div>
    </Stack>
  );
}
