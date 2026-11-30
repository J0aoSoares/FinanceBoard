import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PaymentMethod, PaymentMethodType } from '../api/types.ts';
import {
  buildPaymentDetails,
  emptyPaymentDetails,
  paymentDetailsErrors,
  selectableMethods,
  withMethod,
} from './payment-methods.ts';
import { cardFormValidation, onlyDigits } from '../features/cards/card-form.ts';

const method = (
  type: PaymentMethodType,
  name: string,
  isActive = true,
): PaymentMethod => ({
  id: type.toLowerCase(),
  name,
  type,
  isActive,
  sortOrder: 1,
});

const methods: PaymentMethod[] = [
  method('BANK_SLIP', 'Boleto'),
  method('PIX', 'PIX'),
  method('CREDIT_CARD', 'Cartão de crédito'),
  method('DEBIT_CARD', 'Cartão de débito'),
  method('CASH', 'Dinheiro'),
  method('AUTO_DEBIT', 'Débito automático'),
  method('CHECK', 'Cheque', false),
];

describe('formas de pagamento', () => {
  it('recebimentos não oferecem cartão nem débito automático e somem as inativas', () => {
    const inflow = selectableMethods(methods, 'inflow').map((m) => m.type);
    assert.deepEqual(inflow, ['BANK_SLIP', 'PIX', 'CASH']);
    const outflow = selectableMethods(methods, 'outflow').map((m) => m.type);
    assert.equal(outflow.includes('CHECK'), false);
    assert.equal(
      selectableMethods(methods, 'outflow', 'check').some(
        (m) => m.type === 'CHECK',
      ),
      true,
    );
  });

  it('exige os campos obrigatórios de cada forma', () => {
    assert.deepEqual(paymentDetailsErrors(emptyPaymentDetails(), methods), {
      paymentMethodId: 'Informe a forma de pagamento',
    });
    assert.deepEqual(
      paymentDetailsErrors(emptyPaymentDetails('pix'), methods),
      {
        bankId: 'Banco é obrigatório para PIX',
      },
    );
    assert.deepEqual(
      paymentDetailsErrors(emptyPaymentDetails('credit_card'), methods),
      { cardId: 'Cartão é obrigatório para Cartão de crédito' },
    );
    assert.deepEqual(
      paymentDetailsErrors(emptyPaymentDetails('debit_card'), methods),
      {
        bankId: 'Banco é obrigatório para Cartão de débito',
        cardId: 'Cartão é obrigatório para Cartão de débito',
      },
    );
    assert.deepEqual(
      paymentDetailsErrors(emptyPaymentDetails('cash'), methods),
      {},
    );
    assert.deepEqual(
      paymentDetailsErrors(
        {
          ...emptyPaymentDetails('credit_card'),
          cardId: 'c',
          cardInstallments: 25,
        },
        methods,
      ),
      { cardInstallments: 'Parcelas entre 1 e 24' },
    );
  });

  it('envia só os campos que se aplicam à forma', () => {
    const filled = {
      paymentMethodId: 'cash',
      bankId: 'bank',
      cardId: 'card',
      cardInstallments: 3,
      checkNumber: '123',
      paymentNote: '  troco  ',
    };
    assert.deepEqual(buildPaymentDetails(filled, methods), {
      paymentMethodId: 'cash',
      paymentNote: 'troco',
    });
    assert.deepEqual(
      buildPaymentDetails(
        { ...filled, paymentMethodId: 'credit_card' },
        methods,
      ),
      {
        paymentMethodId: 'credit_card',
        cardId: 'card',
        cardInstallments: 3,
        paymentNote: 'troco',
      },
    );
    assert.deepEqual(
      buildPaymentDetails({ ...filled, paymentMethodId: 'check' }, methods),
      {
        paymentMethodId: 'check',
        bankId: 'bank',
        checkNumber: '123',
        paymentNote: 'troco',
      },
    );
  });

  it('ao trocar a forma limpa o que deixou de valer', () => {
    const byCredit = {
      ...emptyPaymentDetails('credit_card'),
      cardId: 'credit',
      cardInstallments: 6,
      paymentNote: 'nota',
    };
    const toDebit = withMethod(
      byCredit,
      methods.find((m) => m.type === 'DEBIT_CARD'),
      methods.find((m) => m.type === 'CREDIT_CARD'),
    );
    assert.equal(toDebit.cardId, null);
    assert.equal(toDebit.cardInstallments, 1);
    assert.equal(toDebit.paymentNote, 'nota');

    const toCash = withMethod(
      { ...emptyPaymentDetails('pix'), bankId: 'bank' },
      methods.find((m) => m.type === 'CASH'),
      methods.find((m) => m.type === 'PIX'),
    );
    assert.equal(toCash.bankId, null);
  });
});

describe('cadastro de cartão', () => {
  it('aceita exatamente 4 dígitos', () => {
    assert.equal(onlyDigits('4111 1111 1111 4321'), '4111');
    assert.equal(cardFormValidation.lastFourDigits('4321'), null);
    for (const value of ['123', '12a4', '']) {
      assert.equal(
        cardFormValidation.lastFourDigits(value),
        'Informe exatamente os 4 últimos dígitos do cartão',
      );
    }
  });
});
