// Public surface of privacy (M09). Other modules import only from here.
export { PrivacyModule } from './privacy.module';
export { ConsentService, type WithdrawalListener } from './application/consent.service';
export { WITHDRAWAL_SLA_HOURS, type ConsentAction } from './domain/consent';
