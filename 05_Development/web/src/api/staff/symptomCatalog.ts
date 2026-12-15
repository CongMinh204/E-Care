import { apiRequest } from '../client'

export interface SymptomCatalogItem {
  id: number
  code: string
  name: string
  isDangerous: boolean
  isActive: boolean
}

export interface SymptomCatalogInput {
  name: string
  isDangerous: boolean
  isActive: boolean
}

export function listSymptomCatalog(): Promise<SymptomCatalogItem[]> {
  return apiRequest<SymptomCatalogItem[]>('/api/v1/staff/symptoms')
}

export function createSymptom(input: SymptomCatalogInput): Promise<SymptomCatalogItem> {
  return apiRequest<SymptomCatalogItem>('/api/v1/staff/symptoms', { method: 'POST', body: input })
}

export function updateSymptom(id: number, input: SymptomCatalogInput): Promise<SymptomCatalogItem> {
  return apiRequest<SymptomCatalogItem>(`/api/v1/staff/symptoms/${id}`, { method: 'PUT', body: input })
}
