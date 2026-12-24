/**
 * scripts/test_amazon_parse_number.js
 * Teste de regressão da conversão de valores numéricos nos parsers Amazon.
 * Garante que valores com ponto decimal ("89.90") e vírgula decimal ("89,90")
 * sejam lidos corretamente pelos parsers de Settlement, Transaction Report e
 * pelo agregador do índice.
 *
 * Uso: node scripts/test_amazon_parse_number.js
 */
global.window = global;
require('../js/services/amazon/amazonSettlementParsers.js');
require('../js/services/amazon/amazonTransactionParsers.js');
const AmazonIndexService = require('../js/services/amazon/amazonIndexService.js');

// [texto no arquivo, valor esperado]
const CASES = [
  ['89.90', 89.9],
  ['-10.79', -10.79],
  ['89,90', 89.9],
  ['-10,79', -10.79],
  ['1.234,56', 1234.56],
  ['1,234.56', 1234.56],
  ['1.234.567,89', 1234567.89],
  ['1,234,567.89', 1234567.89],
  ['1.234.567', 1234567],
  ['R$ 1.234,56', 1234.56],
  ['  42  ', 42],
  ['0', 0],
  ['', 0],
  ['abc', 0],
];

let failures = 0;
function check(label, got, expected) {
  const ok = Math.abs(got - expected) < 1e-9;
  if (!ok) failures++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}: obtido=${got} esperado=${expected}`);
}

// ── Settlement (TSV) ───────────────────────────
const H = ['settlement-id', 'settlement-start-date', 'settlement-end-date', 'deposit-date', 'total-amount', 'currency',
  'transaction-type', 'order-id', 'amount-type', 'amount-description', 'amount', 'posted-date', 'sku', 'quantity-purchased'];
const settLines = [H.join('\t'), ['123456789', '2026-11-01', '2026-11-15', '2026-11-17', '1234.56', 'BRL'].join('\t')];
CASES.forEach(([txt]) => {
  settLines.push(['123456789', '', '', '', '', '', 'Order', '701-1234567-1234567', 'ItemPrice', 'Principal', txt, '2026-11-02', 'SKU1', '1'].join('\t'));
});
const sett = window.parseAmazonSettlement(settLines.join('\n'), { fileName: 'teste.txt' });
check('Settlement total-amount "1234.56"', sett.summary.totalAmount, 1234.56);
CASES.forEach(([txt, exp], i) => check(`Settlement amount "${txt}"`, sett.rows[i].amount, exp));

// ── Transaction Report (CSV com ;) ─────────────
const txHeader = ['data/hora', 'id de liquidação', 'tipo', 'id do pedido', 'sku', 'descrição', 'total', 'status da transação'];
const txLines = [txHeader.join(';')];
CASES.forEach(([txt]) => {
  txLines.push(['01/11/2026', '123456789', 'Pedido', '701-1234567-1234567', 'SKU1', 'Venda', `"${txt}"`, 'Liberado'].join(';'));
});
const tx = window.parseAmazonTransactionReport(txLines.join('\n'), { fileName: 'tx.csv' });
CASES.forEach(([txt, exp], i) => check(`Transaction total "${txt}"`, tx.events[i].total, exp));

// ── Agregador do índice (toNumber) ─────────────
CASES.forEach(([txt, exp]) => {
  const orderIndex = { A: { transactionEvents: [{ total: txt }] } };
  AmazonIndexService.enrichOrderIndexWithTx({}, orderIndex);
  check(`Index toNumber "${txt}"`, orderIndex.A.txSummary.amounts.total, exp);
});

console.log(failures ? `\n${failures} falha(s).` : '\nTodos os testes passaram.');
process.exit(failures ? 1 : 0);
