import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  assignPaymentMethod,
  createCard,
  deleteCard,
  listCards,
  listPaymentMethods,
  updateCard,
  updatePaymentMethod,
} from '../api/payment-methods';
import type {
  AssignPaymentMethodInput,
  CardFilters,
  CardInput,
  UpdatePaymentMethodInput,
} from '../api/types';
import { notifyApiError, notifySuccess } from '../lib/notify';

const CATALOG_STALE_TIME = 5 * 60 * 1000;

export const usePaymentMethods = () =>
  useQuery({
    queryKey: ['payment-methods'],
    queryFn: listPaymentMethods,
    staleTime: CATALOG_STALE_TIME,
  });

export const useCards = (filters: CardFilters = {}) =>
  useQuery({
    queryKey: ['cards', filters],
    queryFn: () => listCards(filters),
    staleTime: CATALOG_STALE_TIME,
  });

function useCatalogMutation<TVariables, TData>(
  keys: string[],
  mutationFn: (variables: TVariables) => Promise<TData>,
  successMessage: string,
  errorTitle: string,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      for (const key of keys) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
      notifySuccess(successMessage);
    },
    onError: (error) => notifyApiError(error, errorTitle),
  });
}

export const useUpdatePaymentMethod = () =>
  useCatalogMutation(
    ['payment-methods'],
    ({ id, input }: { id: string; input: UpdatePaymentMethodInput }) =>
      updatePaymentMethod(id, input),
    'Forma de pagamento atualizada.',
    'Não foi possível atualizar a forma de pagamento',
  );

export const useCreateCard = () =>
  useCatalogMutation(
    ['cards'],
    (input: CardInput) => createCard(input),
    'Cartão cadastrado.',
    'Não foi possível cadastrar o cartão',
  );

export const useUpdateCard = () =>
  useCatalogMutation(
    ['cards'],
    ({ id, input }: { id: string; input: Partial<CardInput> }) =>
      updateCard(id, input),
    'Cartão atualizado.',
    'Não foi possível atualizar o cartão',
  );

export const useDeleteCard = () =>
  useCatalogMutation(
    ['cards'],
    (id: string) => deleteCard(id),
    'Cartão removido.',
    'Não foi possível remover o cartão',
  );

export const useAssignPaymentMethod = () =>
  useCatalogMutation(
    ['bills', 'receivables', 'project-billings', 'retainage', 'reports'],
    (input: AssignPaymentMethodInput) => assignPaymentMethod(input),
    'Forma de pagamento atribuída.',
    'Não foi possível atribuir a forma de pagamento',
  );
