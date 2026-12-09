import type { AccompanyingDocument } from '@/shared/types'

const validAccompanyingDocuments: AccompanyingDocument[] = [
  'cartilla_sanitaria',
  'microchip',
  'pasaporte',
  'tatuaje',
  'anillo',
  'cites',
  'otro',
]

export function hasValidAccompanyingDocument(documents: AccompanyingDocument[]) {
  return documents.some((document) => validAccompanyingDocuments.includes(document))
}
