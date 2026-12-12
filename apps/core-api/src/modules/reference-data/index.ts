// Public surface of reference data (M05). Other modules import only from here.
export { ReferenceDataModule } from './reference-data.module';
export {
  ReferenceService,
  type LocalizationGuidance,
  type OccupationDetail,
  type ReferenceItem,
  type ReferenceKind,
  type TaxonomyVersionView,
} from './application/reference.service';
export { InvalidDatasetError, ReferenceImporter, type ImportResult } from './application/importer';
export { type TaxonomyDataset, validateDataset } from './domain/taxonomy';
