// Public surface of establishments (M02). Other modules import only from here.
export { EstablishmentsModule } from './establishments.module';
export {
  EstablishmentService,
  type EstablishmentAdminView,
} from './application/establishment.service';
export {
  ESTABLISHMENT_STATUSES,
  TRANSITIONS as ESTABLISHMENT_TRANSITIONS,
  type Establishment,
  type EstablishmentStatus,
} from './domain/establishment';
