export interface BrazilianBankInfo {
  code: string;
  name: string;
  shortName: string;
}

export const BRAZILIAN_BANKS: BrazilianBankInfo[] = [
  { code: '260', name: 'Nu Pagamentos S.A. (Nubank)', shortName: 'Nubank' },
  { code: '341', name: 'Itaú Unibanco S.A.', shortName: 'Itaú' },
  { code: '001', name: 'Banco do Brasil S.A.', shortName: 'Banco do Brasil' },
  { code: '237', name: 'Banco Bradesco S.A.', shortName: 'Bradesco' },
  { code: '104', name: 'Caixa Econômica Federal', shortName: 'Caixa' },
  { code: '033', name: 'Banco Santander (Brasil) S.A.', shortName: 'Santander' },
  { code: '077', name: 'Banco Inter S.A.', shortName: 'Banco Inter' },
  { code: '336', name: 'Banco C6 S.A.', shortName: 'C6 Bank' },
  { code: '208', name: 'Banco BTG Pactual S.A.', shortName: 'BTG Pactual' },
  { code: '323', name: 'Mercado Pago IP Ltda.', shortName: 'Mercado Pago' },
  { code: '380', name: 'PicPay Bank', shortName: 'PicPay' },
  { code: '290', name: 'PagSeguro Internet (PagBank)', shortName: 'PagBank' },
  { code: '756', name: 'Banco Cooperativo Sicoob', shortName: 'Sicoob' },
  { code: '748', name: 'Banco Cooperativo Sicredi', shortName: 'Sicredi' },
  { code: '000', name: 'Outra Instituição / Carteira', shortName: 'Outro' },
];
