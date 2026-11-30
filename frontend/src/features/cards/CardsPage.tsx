import { Badge, Button, Group, Stack, Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import { IconPlus } from '@tabler/icons-react';
import { useState } from 'react';
import {
  DataTable,
  type DataTableColumn,
} from '../../components/display/DataTable';
import { QueryBoundary } from '../../components/display/QueryBoundary';
import { RowActions } from '../../components/RowActions';
import { useAuth } from '../../auth/use-auth';
import { useGlobalFilters } from '../../hooks/use-global-filters';
import { useCards, useDeleteCard } from '../../hooks/use-payment-methods';
import { cardLabel } from '../../lib/payment-methods';
import {
  CARD_BRAND_LABELS,
  CARD_TYPE_LABELS,
  type Card,
} from '../../api/types';
import { CardFormModal } from './CardFormModal';

type FormState = { open: false } | { open: true; card: Card | null };

export function CardsPage() {
  const [formState, setFormState] = useState<FormState>({ open: false });
  const { canWrite } = useAuth();
  const { global } = useGlobalFilters();
  const { data, isLoading, isError, error } = useCards();
  const deleteCard = useDeleteCard();
  const cards = data ?? [];

  const confirmDelete = (card: Card) =>
    modals.openConfirmModal({
      title: 'Excluir cartão',
      centered: true,
      children: (
        <Text size="sm">
          O cartão <strong>{cardLabel(card)}</strong> será removido. Cartão já
          usado em pagamentos não pode ser excluído; desative-o.
        </Text>
      ),
      labels: { confirm: 'Excluir', cancel: 'Cancelar' },
      confirmProps: { color: 'red' },
      onConfirm: () => deleteCard.mutate(card.id),
    });

  const columns: DataTableColumn<Card>[] = [
    {
      key: 'nickname',
      header: 'Cartão',
      render: (card) => cardLabel(card),
    },
    {
      key: 'type',
      header: 'Tipo',
      render: (card) =>
        `${CARD_TYPE_LABELS[card.type]} · ${CARD_BRAND_LABELS[card.brand]}`,
    },
    {
      key: 'bank',
      header: 'Banco emissor',
      render: (card) => card.issuerBank.name,
    },
    {
      key: 'company',
      header: 'Empresa titular',
      render: (card) => card.company.legalName,
    },
    {
      key: 'status',
      header: 'Situação',
      render: (card) =>
        card.isActive ? (
          <Badge variant="light" color="green">
            Ativo
          </Badge>
        ) : (
          <Badge variant="light" color="gray">
            Inativo
          </Badge>
        ),
    },
  ];

  return (
    <Stack gap="lg" p="lg">
      <Group justify="space-between" align="flex-end">
        <Text size="sm" c="dimmed">
          Cartões da empresa usados para pagar despesas. Só os 4 últimos dígitos
          ficam guardados.
        </Text>
        {canWrite && (
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={() => setFormState({ open: true, card: null })}
          >
            Novo cartão
          </Button>
        )}
      </Group>

      <QueryBoundary
        isLoading={isLoading}
        isError={isError}
        error={error}
        errorTitle="Não foi possível carregar os cartões"
      >
        <DataTable
          columns={columns}
          items={cards}
          rowKey={(card) => card.id}
          emptyMessage="Nenhum cartão cadastrado."
          renderActions={
            canWrite
              ? (card) => (
                  <RowActions
                    label={`Ações de ${cardLabel(card)}`}
                    onEdit={() => setFormState({ open: true, card })}
                    onDelete={() => confirmDelete(card)}
                    deleteDisabled={(card.paymentCount ?? 0) > 0}
                  />
                )
              : undefined
          }
          footer={`${cards.length} ${cards.length === 1 ? 'cartão' : 'cartões'}`}
        />
      </QueryBoundary>

      {formState.open && (
        <CardFormModal
          key={formState.card?.id ?? 'new'}
          card={formState.card}
          defaultCompanyId={global.companyId}
          onClose={() => setFormState({ open: false })}
        />
      )}
    </Stack>
  );
}
