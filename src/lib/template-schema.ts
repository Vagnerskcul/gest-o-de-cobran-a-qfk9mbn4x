export interface TableColumn {
  name: string
  label: string
}

export interface TableSchema {
  name: string
  label: string
  columns: TableColumn[]
}

export const DATABASE_SCHEMA: TableSchema[] = [
  {
    name: 'Contribuintes',
    label: 'Contribuintes',
    columns: [
      { name: 'CRC', label: 'CRC' },
      { name: 'Nome', label: 'Nome' },
      { name: 'TpPessoa', label: 'Tipo de Pessoa' },
      { name: 'CgcCpf', label: 'CPF / CNPJ' },
      { name: 'Email', label: 'E-mail' },
      { name: 'Telefones', label: 'Telefones' },
    ],
  },
  {
    name: 'Debitos',
    label: 'Débitos',
    columns: [
      { name: 'IdGuia', label: 'ID da Guia' },
      { name: 'SetorOrigem', label: 'Setor de Origem' },
      { name: 'ExercicioLancto', label: 'Exercício' },
      { name: 'SetorDevedor', label: 'Setor Devedor' },
      { name: 'VlrParcela', label: 'Valor Total Consolidado (vlr_total)' },
      { name: 'VlrOriginal', label: 'Valor Original' },
      { name: 'VlrJuros', label: 'Valor Juros' },
      { name: 'VlrMulta', label: 'Valor Multa' },
      { name: 'VlrCorrecao', label: 'Valor Correção' },
      { name: 'VlrHonorarios', label: 'Valor Honorários' },
      { name: 'VlrTotalGuia', label: 'Valor Total da Guia' },
      { name: 'Desconto', label: 'Desconto' },
      { name: 'Vencto', label: 'Vencimento' },
      { name: 'status', label: 'Status' },
    ],
  },
  {
    name: 'Fisicos',
    label: 'Imóveis (Físicos)',
    columns: [
      { name: 'IdFisico', label: 'ID do Imóvel' },
      { name: 'Inscricao', label: 'Inscrição' },
      { name: 'ImovelEndereco', label: 'Endereço' },
      { name: 'ImovelCep', label: 'CEP' },
      { name: 'ImovelBairro', label: 'Bairro' },
      { name: 'ImovelQuadra', label: 'Quadra' },
      { name: 'ImovelLotes', label: 'Lotes' },
      { name: 'AreaTerreno', label: 'Área do Terreno' },
      { name: 'AreaEdificada', label: 'Área Edificada' },
      { name: 'Matricula', label: 'Matrícula' },
      { name: 'CodZona', label: 'Código de Zona' },
    ],
  },
  {
    name: 'Tributos',
    label: 'Tributos',
    columns: [
      { name: 'IdTributo', label: 'ID do Tributo' },
      { name: 'Abreviacao', label: 'Abreviação' },
      { name: 'Descricao', label: 'Descrição' },
    ],
  },
  {
    name: 'Consolidado',
    label: 'Dados Consolidados (por Cadastro)',
    columns: [
      { name: 'vlr_total', label: 'Valor Total por Cadastro' },
      { name: 'vlr_original', label: 'Valor Original Consolidado' },
      { name: 'vlr_juros', label: 'Valor Juros Consolidado' },
      { name: 'vlr_multa', label: 'Valor Multa Consolidado' },
      { name: 'vlr_correcao', label: 'Valor Correção Consolidado' },
      { name: 'vlr_honorarios', label: 'Valor Honorários Consolidado' },
    ],
  },
]

export type VariableMapping = Record<string, { table: string; column: string } | undefined>
