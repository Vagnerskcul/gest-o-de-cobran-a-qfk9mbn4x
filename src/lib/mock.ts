export interface Debtor {
  id: string
  name: string
  document: string
  totalOpen: number
  totalOverdue: number
  originalAmount: number
  installments: number
  maxOverdueDays: number
  tags: string[]
  isIdealProfile: boolean
}

export const mockDebtors: Debtor[] = [
  {
    id: '1',
    name: 'KATIA REGINA DE SOUZA FRANCA',
    document: '282.988.948-71',
    totalOpen: 815.49,
    totalOverdue: 815.49,
    originalAmount: 735.17,
    installments: 13,
    maxOverdueDays: 420,
    tags: ['IPTU'],
    isIdealProfile: true,
  },
  {
    id: '2',
    name: 'DINALBERTO DA SILVA',
    document: '110.545.448-75',
    totalOpen: 288.59,
    totalOverdue: 288.59,
    originalAmount: 264.22,
    installments: 7,
    maxOverdueDays: 420,
    tags: ['IPTU'],
    isIdealProfile: true,
  },
  {
    id: '3',
    name: 'MARIA APARECIDA DOS SANTOS',
    document: '333.444.555-66',
    totalOpen: 1540.0,
    totalOverdue: 540.0,
    originalAmount: 1400.0,
    installments: 10,
    maxOverdueDays: 60,
    tags: ['ISS'],
    isIdealProfile: false,
  },
  {
    id: '4',
    name: 'EMPRESA DE LOGISTICA SA',
    document: '12.345.678/0001-90',
    totalOpen: 15430.2,
    totalOverdue: 15430.2,
    originalAmount: 12000.0,
    installments: 24,
    maxOverdueDays: 800,
    tags: ['ICMS', 'Multa'],
    isIdealProfile: false,
  },
]

export const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value)
}
