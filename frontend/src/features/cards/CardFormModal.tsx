import {
  Alert,
  Button,
  Grid,
  Group,
  Modal,
  Select,
  Stack,
  Switch,
  TextInput,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { IconShieldLock } from '@tabler/icons-react';
import { BankSelect } from '../../components/fields/BankSelect';
import { CompanySelect } from '../../components/fields/CompanySelect';
import { useCreateCard, useUpdateCard } from '../../hooks/use-payment-methods';
import {
  CARD_BRAND_LABELS,
  CARD_TYPE_LABELS,
  type Card,
  type CardBrand,
  type CardType,
} from '../../api/types';
import {
  buildCardPayload,
  cardFormValidation,
  cardToFormValues,
  emptyCardForm,
  onlyDigits,
  type CardFormValues,
} from './card-form';

interface CardFormModalProps {
  card: Card | null;
  defaultCompanyId?: string;
  onClose: () => void;
}

const brandOptions = (Object.keys(CARD_BRAND_LABELS) as CardBrand[]).map(
  (brand) => ({ value: brand, label: CARD_BRAND_LABELS[brand] }),
);

const typeOptions = (Object.keys(CARD_TYPE_LABELS) as CardType[]).map(
  (type) => ({ value: type, label: CARD_TYPE_LABELS[type] }),
);

export function CardFormModal({
  card,
  defaultCompanyId,
  onClose,
}: CardFormModalProps) {
  const createCard = useCreateCard();
  const updateCard = useUpdateCard();
  const isEditing = card !== null;
  const used = (card?.paymentCount ?? 0) > 0;
  const pending = createCard.isPending || updateCard.isPending;

  const form = useForm<CardFormValues>({
    mode: 'controlled',
    initialValues: card
      ? cardToFormValues(card)
      : emptyCardForm(defaultCompanyId),
    validate: cardFormValidation,
    validateInputOnBlur: true,
  });

  const handleSubmit = (submitted: CardFormValues) => {
    const input = buildCardPayload(submitted);
    const onSuccess = () => onClose();
    if (isEditing) {
      updateCard.mutate({ id: card.id, input }, { onSuccess });
    } else {
      createCard.mutate(input, { onSuccess });
    }
  };

  const digitsProps = form.getInputProps('lastFourDigits');

  return (
    <Modal
      opened
      onClose={onClose}
      title={isEditing ? 'Editar cartão' : 'Novo cartão'}
      centered
      size="lg"
    >
      <form onSubmit={form.onSubmit(handleSubmit)}>
        <Stack gap="md">
          <Alert
            color="gray"
            variant="light"
            icon={<IconShieldLock size={18} />}
          >
            Guardamos só os 4 últimos dígitos para identificar o cartão. Nunca
            informe o número completo, a validade ou o código de segurança.
          </Alert>
          <Grid gap="sm">
            <Grid.Col span={{ base: 12, sm: 8 }}>
              <TextInput
                label="Apelido"
                placeholder="Ex.: Corporativo Itaú"
                withAsterisk
                data-autofocus
                maxLength={60}
                {...form.getInputProps('nickname')}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 4 }}>
              <TextInput
                label="Últimos 4 dígitos"
                placeholder="1234"
                withAsterisk
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                classNames={{ input: 'fb-numeric' }}
                {...digitsProps}
                onChange={(event) =>
                  digitsProps.onChange(onlyDigits(event.currentTarget.value))
                }
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 6 }}>
              <Select
                label="Tipo"
                withAsterisk
                disabled={used}
                description={used ? 'Cartão já usado em pagamentos' : undefined}
                data={typeOptions}
                {...form.getInputProps('type')}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 6 }}>
              <Select
                label="Bandeira"
                withAsterisk
                data={brandOptions}
                {...form.getInputProps('brand')}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 6 }}>
              <BankSelect
                label="Banco emissor"
                withAsterisk
                clearable={false}
                {...form.getInputProps('issuerBankId')}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 6 }}>
              <CompanySelect
                label="Empresa titular"
                withAsterisk
                clearable={false}
                disabled={used}
                {...form.getInputProps('companyId')}
              />
            </Grid.Col>
            <Grid.Col span={12}>
              <Switch
                label="Ativo"
                description="Cartão inativo some dos seletores, mas continua nos lançamentos antigos"
                {...form.getInputProps('isActive', { type: 'checkbox' })}
              />
            </Grid.Col>
          </Grid>

          <Group justify="flex-end" gap="xs">
            <Button variant="default" onClick={onClose} disabled={pending}>
              Cancelar
            </Button>
            <Button type="submit" loading={pending}>
              {isEditing ? 'Salvar alterações' : 'Cadastrar cartão'}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
