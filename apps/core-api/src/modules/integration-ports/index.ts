// Public surface of integration-ports (M14). Other modules import only from here.
export { IntegrationPortsModule } from './integration-ports.module';
export * from './application/ports';
export {
  MemoryEmailAdapter,
  MemorySmsAdapter,
  isSyntheticEmail,
  isSyntheticPhone,
} from './infrastructure/dev-adapters';
export { DevFilesystemStorage } from './infrastructure/dev-storage';
