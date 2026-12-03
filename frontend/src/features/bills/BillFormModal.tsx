import {
  Alert,
  Button,
  Divider,
  Grid,
  Group,
  List,
  Modal,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { useDebouncedValue } from '@mantine/hooks';
import { modals } from '@mantine/modals';
import { IconAlertTriangle, IconInfoCircle } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { CategorySelect } from '../../components/fields/CategorySelect';
import { CompanySelect } from '../../components/fields/CompanySelect';
import { DateField } from '../../components/fields/DateField';
import { MoneyInput } from '../../components/fields/MoneyInput';
import { PaymentMethodSelect } from '../../components/fields/PaymentMethodSelect';
import { SupplierSelect } from '../../components/fields/SupplierSelect';
import { usePaymentMethods } from '../../hooks/use-payment-methods';
import { emptyPaymentDetails, findMethod } from '../../lib/payment-methods';
import { PaymentDetailsFields } from '../payments/PaymentDetailsFields';
import { usePaymentDetails } from '../payments/use-payment-details';
import {
  billDuplicatesQuery,
  useBillDuplicates,
  useCreateInstallments,
  useUpdateBill,
} from '../../hooks/use-bills';
import type { Bill, BillDuplicate, NfeImportProposal } from '../../api/types';
import { formatDocument } from '../../lib/document';
import {
  billFormValidation,
  billLabel,
  billToFormValues,
  buildInstallmentsPayload,
  buildNfUpdatePayload,
  buildUpdatePayload,
  duplicateDescription,
  duplicateQueryFor,
  emptyBillForm,
  hasPaidInstallment,
  hidesDigitableLine,
  nfIdentityChanged,
  missingDueDateErrors,
  proposalToFormValues,
  type BillFormValues,
} from './bill-form';
import { InstallmentsEditor } from './InstallmentsEditor';
import { NfeImportSummary } from './NfeImportSummary';

function DuplicateList({ duplicates }: { duplicates: BillDuplicate[] }) {
  return (
    <List size="sm" spacing={2}>
      {duplicates.map((duplicate) => (
        <List.Item key={duplicate.groupId ?? duplicate.createdAt}>
          {duplicateDescription(duplicate)}
        </List.Item>
      ))}
    </List>
  );
}

export interface NfeReview {
  proposal: NfeImportProposal;
  position: string;
  onSkip: () => void;
  onDiscard: () => void;
  onImported: () => void;
}

interface BillFormModalProps {
  bill: Bill | null;
  defaultCompanyId?: string;
  review?: NfeReview;
  onClose: () => void;
}

export function BillFormModal({
  bill,
  defaultCompanyId,
  review,
  onClose,
}: BillFormModalProps) {
  const createInstallments = useCreateInstallments();
  const updateBill = useUpdateBill();
  const queryClient = useQueryClient();

  const form = useForm<BillFormValues>({
    mode: 'controlled',
    initialValues: review
      ? proposalToFormValues(review.proposal)
      : bill
        ? billToFormValues(bill)
        : emptyBillForm(defaultCompanyId),
    initialErrors: review ? missingDueDateErrors(review.proposal) : {},
    validate: billFormValidation,
    validateInputOnBlur: true,
  });

  const { data: methods } = usePaymentMethods();
  const paymentDetails = usePaymentDetails();
  const values = form.getValues();
  const isEditing = bill !== null;
  const importing = review !== undefined;
  const newSupplier =
    review?.proposal.supplier.status === 'new' ? values.newSupplier : null;

  const paidAtCreation = !isEditing && hasPaidInstallment(values);

  const changePlannedMethod = (id: string | null) => {
    form.setFieldValue('plannedPaymentMethodId', id);
    form.setFieldValue(
      'hideDigitableLine',
      hidesDigitableLine(findMethod(methods, id)?.type),
    );
    if (!paymentDetails.value.paymentMethodId) {
      paymentDetails.onChange(emptyPaymentDetails(id));
    }
  };
  const nfOnly = isEditing && bill.status === 'PAID';
  const grouped = isEditing && (bill.group?.billCount ?? 1) > 1;
  const pending = createInstallments.isPending || updateBill.isPending;
  const count = values.installments.length;
  const [debouncedNumber] = useDebouncedValue(values.documentNumber, 400);
  const duplicates = useBillDuplicates(
    duplicateQueryFor(
      { supplierId: values.supplierId, documentNumber: debouncedNumber },
      bill?.id,
    ),
  );
  const knownDuplicates =
    duplicateQueryFor(values, bill?.id) && duplicates.data
      ? duplicates.data
      : [];

  const save = (submitted: BillFormValues) => {
    const onSuccess = () => (review ? review.onImported() : onClose());

    if (isEditing) {
      updateBill.mutate(
        {
          id: bill.id,
          input: nfOnly
            ? buildNfUpdatePayload(submitted)
            : buildUpdatePayload(submitted),
        },
        { onSuccess },
      );
    } else {
      createInstallments.mutate(
        buildInstallmentsPayload(
          submitted,
          hasPaidInstallment(submitted) ? paymentDetails.build() : null,
        ),
        { onSuccess },
      );
    }
  };

  const handleSubmit = async (submitted: BillFormValues) => {
    if (paidAtCreation && !paymentDetails.attempt()) {
      return;
    }
    const query = duplicateQueryFor(submitted, bill?.id);
    if (!query || !nfIdentityChanged(bill, submitted)) {
      save(submitted);
      return;
    }
    const found = await queryClient
      .fetchQuery(billDuplicatesQuery(query))
      .catch(() => [] as BillDuplicate[]);
    if (found.length === 0) {
      save(submitted);
      return;
    }
    modals.openConfirmModal({
      title: 'NF já cadastrada para este fornecedor',
      centered: true,
      children: (
        <Stack gap="xs">
          <Text size="sm">
            Já existe um lançamento com este número de NF para o mesmo
            fornecedor:
          </Text>
          <DuplicateList duplicates={found} />
          <Text size="sm">
            Se for uma NF complementar ou um lançamento refeito, pode salvar
            mesmo assim.
          </Text>
        </Stack>
      ),
      labels: {
        confirm: isEditing ? 'Salvar mesmo assim' : 'Cadastrar mesmo assim',
        cancel: 'Voltar e revisar',
      },
      confirmProps: { color: 'yellow' },
      onConfirm: () => save(submitted),
    });
  };

  return (
    <Modal
      opened
      onClose={onClose}
      title={
        review
          ? `Conferir NF-e ${review.proposal.number} · ${review.position}`
          : isEditing
            ? `Editar ${billLabel(bill)}`
            : 'Nova NF de boletos'
      }
      size="xl"
      centered
    >
      <form onSubmit={form.onSubmit(handleSubmit)}>
        <Stack gap="md">
          {review && <NfeImportSummary proposal={review.proposal} />}
          {grouped && (
            <Alert
              color="blue"
              variant="light"
              icon={<IconInfoCircle size={18} />}
            >
              Este boleto faz parte de uma NF com {bill.group?.billCount}{' '}
              boletos. Número e emissão da NF valem para todos eles; as demais
              alterações valem só para este boleto.
            </Alert>
          )}
          {knownDuplicates.length > 0 && (
            <Alert
              color="yellow"
              variant="light"
              icon={<IconAlertTriangle size={18} />}
              title="Esta NF já está cadastrada para este fornecedor"
            >
              <DuplicateList duplicates={knownDuplicates} />
            </Alert>
          )}
          {nfOnly && (
            <Alert
              color="blue"
              variant="light"
              icon={<IconInfoCircle size={18} />}
            >
              Boleto já pago: só os dados da NF podem ser completados. Para
              mudar o restante, estorne o pagamento antes.
            </Alert>
          )}

          <Grid gap="sm">
            <Grid.Col span={{ base: 12, sm: 6 }}>
              {newSupplier ? (
                <TextInput
                  label="Fornecedor"
                  description="Novo: será cadastrado ao confirmar"
                  readOnly
                  value={`${newSupplier.name} · ${formatDocument(newSupplier.document)}`}
                />
              ) : (
                <SupplierSelect
                  disabled={nfOnly || importing}
                  creatable
                  placeholder="Digite ou selecione o fornecedor"
                  withAsterisk
                  clearable={false}
                  {...form.getInputProps('supplierId')}
                />
              )}
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 6 }}>
              <CompanySelect
                disabled={nfOnly || importing}
                placeholder="Selecione a empresa"
                withAsterisk
                clearable={false}
                {...form.getInputProps('companyId')}
              />
            </Grid.Col>

            <Grid.Col span={{ base: 12, sm: 4 }}>
              <TextInput
                label="Número da NF"
                description="Opcional — preencha quando a nota chegar"
                placeholder="NF-1088"
                {...form.getInputProps('documentNumber')}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 4 }}>
              <DateField
                label="Emissão da NF"
                description="Opcional"
                {...form.getInputProps('issueDate')}
              />
            </Grid.Col>
            {!isEditing && (
              <Grid.Col span={{ base: 12, sm: 4 }}>
                <MoneyInput
                  label="Valor total da NF"
                  description="Opcional"
                  {...form.getInputProps('totalAmount')}
                />
              </Grid.Col>
            )}

            <Grid.Col span={12}>
              <TextInput
                disabled={nfOnly}
                label="Descrição"
                placeholder="Ex.: Diesel S10 - frota"
                withAsterisk
                {...form.getInputProps('description')}
              />
            </Grid.Col>

            <Grid.Col span={{ base: 12, sm: 7 }}>
              <CategorySelect
                disabled={nfOnly}
                creatable
                placeholder="Digite ou selecione a categoria"
                withAsterisk
                clearable={false}
                {...form.getInputProps('categoryId')}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 5 }}>
              <PaymentMethodSelect
                label="Forma de pagamento prevista"
                description="Opcional — pré-preenche o pagamento"
                placeholder="Não definida"
                clearable
                direction="outflow"
                disabled={nfOnly}
                value={values.plannedPaymentMethodId}
                onChange={changePlannedMethod}
              />
            </Grid.Col>
          </Grid>

          {!nfOnly && (
            <>
              <Divider />

              <InstallmentsEditor
                form={form}
                editing={isEditing}
                showDigitableLine={!values.hideDigitableLine}
              />
            </>
          )}

          {paidAtCreation && (
            <Stack gap="xs">
              <Text size="sm">
                Como os boletos marcados como pagos foram pagos
              </Text>
              <PaymentDetailsFields
                direction="outflow"
                companyId={values.companyId}
                value={paymentDetails.value}
                onChange={paymentDetails.onChange}
                errors={paymentDetails.errors}
              />
            </Stack>
          )}

          <Group justify="flex-end" gap="xs">
            {review ? (
              <>
                <Button
                  variant="subtle"
                  color="red"
                  onClick={review.onDiscard}
                  disabled={pending}
                >
                  Descartar
                </Button>
                <Button
                  variant="default"
                  onClick={review.onSkip}
                  disabled={pending}
                >
                  Pular
                </Button>
              </>
            ) : (
              <Button variant="default" onClick={onClose} disabled={pending}>
                Cancelar
              </Button>
            )}
            <Button type="submit" loading={pending}>
              {review
                ? count === 1
                  ? 'Confirmar com 1 boleto'
                  : `Confirmar com ${count} boletos`
                : isEditing
                  ? 'Salvar alterações'
                  : count === 1
                    ? 'Cadastrar NF com 1 boleto'
                    : `Cadastrar NF com ${count} boletos`}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
