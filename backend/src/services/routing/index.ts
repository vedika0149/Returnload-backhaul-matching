import { env } from '../../config/env';
import { FakeRoutingProvider } from './fakeRoutingProvider';
import { OsrmRoutingProvider } from './osrmRoutingProvider';
import { RoutingProvider } from './routingProvider';

let activeProvider: RoutingProvider =
  env.nodeEnv === 'test'
    ? new FakeRoutingProvider()
    : new OsrmRoutingProvider();

export function getRoutingProvider(): RoutingProvider {
  return activeProvider;
}

export function setRoutingProvider(provider: RoutingProvider): void {
  activeProvider = provider;
}
