import { Alert, Grid, Stack, Text } from '@mantine/core';
import { IconAlertTriangle } from '@tabler/icons-react';
import type { NfeImportProposal } from '../../api/types';
import { MoneyText } from '../../components/display/MoneyText';
import { formatDate } from '../../lib/date';
import { formatDocument } from '../../lib/document';
import { reviewWarnings } from './nfe-import';

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Stack gap={0}>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text size="sm" component="div">
        {children}
      </Text>
    </Stack>
  );
}

export function NfeImportSummary({
  proposal,
}: {
  proposal: NfeImportProposal;
}) {
  const { supplier } = proposal;
  const warnings = reviewWarnings(proposal);
  return (
    <Stack gap="sm">
      <Grid gap="sm">
        <Grid.Col span={{ base: 6, sm: 2 }}>
          <Field label="NF-e">
            {proposal.number}
            {proposal.series ? ` · série ${proposal.series}` : ''}
          </Field>
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 5 }}>
          <Field label="Emitente">
            {supplier.name}
            <Text size="xs" c="dimmed">
              {formatDocument(supplier.document)}
            </Text>
          </Field>
        </Grid.Col>
        <Grid.Col span={{ base: 6, sm: 2 }}>
          <Field label="Emissão">
            {proposal.issueDate ? formatDate(proposal.issueDate) : '—'}
          </Field>
        </Grid.Col>
        <Grid.Col span={{ base: 6, sm: 3 }}>
          <Field label="Valor total">
            <MoneyText value={proposal.totalAmount} strong withSymbol />
          </Field>
        </Grid.Col>
        <Grid.Col span={12}>
          <Text size="xs" c="dimmed" style={{ wordBreak: 'break-all' }}>
            Chave de acesso {proposal.accessKey}
          </Text>
        </Grid.Col>
      </Grid>
      {warnings.map((warning) => (
        <Alert
          key={warning.code}
          color="yellow"
          variant="light"
          icon={<IconAlertTriangle size={18} />}
        >
          {warning.message}
        </Alert>
      ))}
    </Stack>
  );
}
