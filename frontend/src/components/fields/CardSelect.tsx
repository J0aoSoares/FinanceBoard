import { CARD_TYPE_LABELS, type CardType } from '../../api/types';
import { useCards } from '../../hooks/use-payment-methods';
import { cardLabel } from '../../lib/payment-methods';
import { EntitySelect, type EntitySelectProps } from './EntitySelect';

interface CardSelectProps extends EntitySelectProps {
  companyId?: string | null;
  type?: CardType;
  activeOnly?: boolean;
}

export function CardSelect({
  companyId,
  type,
  activeOnly = false,
  value,
  ...props
}: CardSelectProps) {
  const { data, isLoading } = useCards({
    companyId: companyId ?? undefined,
    type,
  });
  const cards = (data ?? []).filter(
    (card) => !activeOnly || card.isActive || card.id === value,
  );

  return (
    <EntitySelect
      label="Cartão"
      placeholder={
        type ? `Cartão de ${CARD_TYPE_LABELS[type].toLowerCase()}` : 'Cartão'
      }
      nothingFoundMessage={
        companyId ? 'Nenhum cartão desta empresa' : 'Nenhum cartão'
      }
      options={cards.map((card) => ({
        value: card.id,
        label: card.isActive ? cardLabel(card) : `${cardLabel(card)} (inativo)`,
      }))}
      loading={isLoading}
      value={value}
      {...props}
    />
  );
}
