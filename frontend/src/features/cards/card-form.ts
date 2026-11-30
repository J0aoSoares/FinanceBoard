import type { Card, CardBrand, CardInput, CardType } from '../../api/types.ts';

export interface CardFormValues {
  nickname: string;
  brand: CardBrand | null;
  lastFourDigits: string;
  type: CardType | null;
  issuerBankId: string | null;
  companyId: string | null;
  isActive: boolean;
}

export const emptyCardForm = (companyId?: string): CardFormValues => ({
  nickname: '',
  brand: null,
  lastFourDigits: '',
  type: null,
  issuerBankId: null,
  companyId: companyId ?? null,
  isActive: true,
});

export const cardToFormValues = (card: Card): CardFormValues => ({
  nickname: card.nickname,
  brand: card.brand,
  lastFourDigits: card.lastFourDigits,
  type: card.type,
  issuerBankId: card.issuerBankId,
  companyId: card.companyId,
  isActive: card.isActive,
});

export const onlyDigits = (value: string) =>
  value.replace(/\D/g, '').slice(0, 4);

const required = (message: string) => (value: string | null) =>
  value && value.trim() !== '' ? null : message;

export const cardFormValidation = {
  nickname: required('Apelido é obrigatório'),
  brand: required('Bandeira é obrigatória'),
  type: required('Tipo é obrigatório'),
  issuerBankId: required('Banco emissor é obrigatório'),
  companyId: required('Empresa titular é obrigatória'),
  lastFourDigits: (value: string) =>
    /^\d{4}$/.test(value)
      ? null
      : 'Informe exatamente os 4 últimos dígitos do cartão',
};

export const buildCardPayload = (values: CardFormValues): CardInput => ({
  nickname: values.nickname.trim(),
  brand: values.brand!,
  lastFourDigits: values.lastFourDigits,
  type: values.type!,
  issuerBankId: values.issuerBankId!,
  companyId: values.companyId!,
  isActive: values.isActive,
});
